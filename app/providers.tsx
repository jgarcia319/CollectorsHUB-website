"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getProduct, type Product } from "@/lib/products";
import { trackProductEvent } from "@/lib/analytics";
import { getSupabaseClient } from "@/lib/supabase";

type CartItem = { product: Product; quantity: number };
type Account = { id: string; name: string; email: string };
export type Order = {
  id: string;
  orderNumber: string;
  createdAt: string;
  items: CartItem[];
  total: number;
  email: string;
  name: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
};
type NewOrder = Omit<Order, "id" | "orderNumber">;
type StoreContextValue = {
  cart: CartItem[];
  cartCount: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  addedItem: Product | null;
  setAddedItem: (product: Product | null) => void;
  account: Account | null;
  authReady: boolean;
  isSupabaseConfigured: boolean;
  isSignedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  addToCart: (product: Product) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  savedIds: string[];
  toggleSaved: (id: string) => void;
  orders: Order[];
  ordersReady: boolean;
  addOrder: (order: NewOrder) => Promise<Order>;
  storeError: string;
  clearStoreError: () => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);

function accountFromUser(user: { id: string; email?: string; user_metadata?: Record<string, unknown> }): Account {
  const email = user.email ?? "";
  const metadataName = user.user_metadata?.full_name;
  return {
    id: user.id,
    email,
    name: typeof metadataName === "string" && metadataName ? metadataName : email.split("@")[0]
  };
}

function orderProduct(row: {
  product_id: string;
  product_name: string;
  category: string;
  unit_price: number;
}): Product {
  return getProduct(row.product_id) ?? {
    id: row.product_id,
    name: row.product_name,
    category: "Supplies",
    price: Number(row.unit_price),
    description: ""
  };
}

export default function Providers({ children }: { children: ReactNode }) {
  const supabase = getSupabaseClient();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addedItem, setAddedItem] = useState<Product | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersReady, setOrdersReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [storeError, setStoreError] = useState("");

  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("collectorshub-cart");
      if (savedCart) {
        const storedCart: CartItem[] = JSON.parse(savedCart);
        setCart(storedCart.map((item) => ({
          ...item,
          product: getProduct(item.product.id) ?? item.product
        })));
      }
      if (!supabase) {
        const saved = localStorage.getItem("collectorshub-saved");
        if (saved) setSavedIds(JSON.parse(saved));
        setAuthReady(true);
        setOrdersReady(true);
        return;
      }
    } catch (error) {
      setStoreError(error instanceof Error ? `Could not restore saved storefront data: ${error.message}` : "Could not restore saved storefront data.");
    }

    if (!supabase) return;

    let active = true;
    let activeUserId: string | null | undefined;
    let requestVersion = 0;
    const loadAccountData = async (userId: string, version: number) => {
      setOrdersReady(false);
      const [{ data: wishlist, error: wishlistError }, { data: orderRows, error: ordersError }] = await Promise.all([
        supabase.from("wishlist_items").select("product_id").eq("user_id", userId),
        supabase.from("orders")
          .select("id, order_number, created_at, email, full_name, address, city, state, postal_code, total")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
      ]);
      if (wishlistError) throw wishlistError;
      if (ordersError) throw ordersError;
      if (!active || version !== requestVersion) return;

      const remoteIds = (wishlist ?? []).map((item) => item.product_id);
      const localIds: string[] = JSON.parse(localStorage.getItem("collectorshub-saved") ?? "[]");
      const mergedIds = Array.from(new Set([...remoteIds, ...localIds]));
      const idsToSave = mergedIds.filter((id) => !remoteIds.includes(id));
      if (idsToSave.length) {
        const { error } = await supabase.from("wishlist_items").upsert(
          idsToSave.map((product_id) => ({ user_id: userId, product_id })),
          { onConflict: "user_id,product_id", ignoreDuplicates: true }
        );
        if (error) throw error;
      }
      localStorage.removeItem("collectorshub-saved");

      const orderIds = (orderRows ?? []).map((order) => order.id);
      const { data: itemRows, error: itemsError } = orderIds.length
        ? await supabase.from("order_items").select("order_id, product_id, product_name, category, unit_price, quantity").in("order_id", orderIds)
        : { data: [], error: null };
      if (itemsError) throw itemsError;

      const itemsByOrder = new Map<string, CartItem[]>();
      for (const row of itemRows ?? []) {
        const items = itemsByOrder.get(row.order_id) ?? [];
        items.push({
          product: orderProduct(row),
          quantity: row.quantity
        });
        itemsByOrder.set(row.order_id, items);
      }

      if (!active || version !== requestVersion) return;
      setSavedIds(mergedIds);
      setOrders((orderRows ?? []).map((row) => ({
        id: row.id,
        orderNumber: row.order_number,
        createdAt: row.created_at,
        items: itemsByOrder.get(row.id) ?? [],
        total: Number(row.total),
        email: row.email,
        name: row.full_name,
        address: row.address,
        city: row.city,
        state: row.state,
        postalCode: row.postal_code
      })));
      setOrdersReady(true);
    };

    const handleUserChange = (user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) => {
      const userId = user?.id ?? null;
      if (userId === activeUserId) {
        setAuthReady(true);
        if (!user) setOrdersReady(true);
        return;
      }

      activeUserId = userId;
      const version = ++requestVersion;
      if (user === null) {
        setAccount(null);
        setSavedIds([]);
        setOrders([]);
        setOrdersReady(true);
        setAuthReady(true);
        return;
      }

      setAccount(accountFromUser(user));
      setSavedIds([]);
      setOrders([]);
      setOrdersReady(false);
      setAuthReady(true);
      void loadAccountData(user.id, version).catch((error: unknown) => {
        if (active && version === requestVersion) {
          setOrdersReady(true);
          setStoreError(error instanceof Error ? `Could not load your account data: ${error.message}` : "Could not load your account data.");
        }
      });
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      handleUserChange(session?.user ?? null);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setStoreError(`Could not restore your sign-in: ${error.message}`);
        setAuthReady(true);
        setOrdersReady(true);
        return;
      }
      handleUserChange(data.session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    try {
      localStorage.setItem("collectorshub-cart", JSON.stringify(cart));
    } catch (error) {
      setStoreError(error instanceof Error ? `Could not save your cart: ${error.message}` : "Could not save your cart.");
    }
  }, [cart]);

  useEffect(() => {
    if (account) return;
    try {
      localStorage.setItem("collectorshub-saved", JSON.stringify(savedIds));
    } catch (error) {
      setStoreError(error instanceof Error ? `Could not save your wishlist: ${error.message}` : "Could not save your wishlist.");
    }
  }, [account, savedIds]);

  const value = useMemo<StoreContextValue>(() => ({
    cart,
    cartCount: cart.reduce((total, item) => total + item.quantity, 0),
    cartOpen,
    setCartOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
    addedItem,
    setAddedItem,
    account,
    authReady,
    isSupabaseConfigured: supabase !== null,
    isSignedIn: account !== null,
    signIn: async (email, password) => {
      if (!supabase) throw new Error("Supabase is not configured. Add the project settings to .env.local.");
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    signUp: async (name, email, password) => {
      if (!supabase) throw new Error("Supabase is not configured. Add the project settings to .env.local.");
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } }
      });
      if (error) throw error;
      return data.session === null;
    },
    signOut: async () => {
      if (!supabase) return;
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    },
    addToCart: (product) => {
      setCart((current) => {
        const existing = current.find((item) => item.product.id === product.id);
        if (existing) return current.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
        return [...current, { product, quantity: 1 }];
      });
      trackProductEvent("add_to_cart", product);
      setAddedItem(product);
    },
    removeFromCart: (id) => setCart((current) => current.filter((item) => item.product.id !== id)),
    updateQuantity: (id, quantity) => {
      const currentItem = cart.find((item) => item.product.id === id);
      if (currentItem && quantity > currentItem.quantity) {
        trackProductEvent("add_to_cart", currentItem.product, quantity - currentItem.quantity);
      }
      setCart((current) => quantity < 1 ? current.filter((item) => item.product.id !== id) : current.map((item) => item.product.id === id ? { ...item, quantity } : item));
    },
    clearCart: () => setCart([]),
    savedIds,
    toggleSaved: (id) => {
      const wasSaved = savedIds.includes(id);
      const next = wasSaved ? savedIds.filter((savedId) => savedId !== id) : [...savedIds, id];
      setSavedIds(next);
      if (supabase && account) {
        const userId = account.id;
        const request = wasSaved
          ? supabase.from("wishlist_items").delete().eq("user_id", userId).eq("product_id", id)
          : supabase.from("wishlist_items").insert({ user_id: userId, product_id: id });
        void request.then(({ error }) => {
          if (account?.id !== userId) return;
          if (error) {
            setSavedIds((current) => wasSaved
              ? Array.from(new Set([...current, id]))
              : current.filter((savedId) => savedId !== id));
            setStoreError(`Could not update your wishlist: ${error.message}`);
          } else if (!wasSaved) {
            const product = getProduct(id);
            if (product) trackProductEvent("add_to_wishlist", product);
          }
        });
      } else if (!wasSaved) {
        const product = getProduct(id);
        if (product) trackProductEvent("add_to_wishlist", product);
      }
    },
    orders,
    ordersReady,
    addOrder: async (order) => {
      if (!account || !supabase) {
        const id = `CH-${Date.now().toString().slice(-8)}`;
        const localOrder = { ...order, id, orderNumber: id };
        setOrders((current) => [localOrder, ...current]);
        return localOrder;
      }

      const { data: orderId, error } = await supabase.rpc("create_demo_order", {
        p_email: order.email,
        p_full_name: order.name,
        p_address: order.address,
        p_city: order.city,
        p_state: order.state,
        p_postal_code: order.postalCode,
        p_items: order.items.map(({ product, quantity }) => ({
          product_id: product.id,
          product_name: product.name,
          category: product.category,
          unit_price: product.price,
          quantity
        }))
      });
      if (error) throw error;

      const { data: orderRow, error: fetchError } = await supabase.from("orders")
        .select("id, order_number, created_at, email, full_name, address, city, state, postal_code, total")
        .eq("id", orderId)
        .single();
      if (fetchError) throw fetchError;

      const savedOrder: Order = {
        ...order,
        id: orderRow.id,
        orderNumber: orderRow.order_number,
        createdAt: orderRow.created_at,
        total: Number(orderRow.total)
      };
      setOrders((current) => [savedOrder, ...current]);
      return savedOrder;
    },
    storeError,
    clearStoreError: () => setStoreError("")
  }), [cart, cartOpen, mobileMenuOpen, addedItem, account, authReady, supabase, savedIds, orders, ordersReady, storeError]);

  return (
    <StoreContext.Provider value={value}>
      {storeError && <div className="store-alert" role="alert"><span>{storeError}</span><button type="button" onClick={() => setStoreError("")} aria-label="Dismiss error">×</button></div>}
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside Providers");
  return context;
}
