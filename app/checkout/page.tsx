"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useStore } from "@/app/providers";
import { trackGAEvent } from "@/lib/analytics";
import ProductVisual from "@/components/ProductVisual";

export default function CheckoutPage() {
  const { cart, clearCart, addOrder, account, isSignedIn } = useStore();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const subtotal = cart.reduce((total, item) => total + item.product.price * item.quantity, 0);
  const shipping = subtotal >= 100 ? 0 : 8.95;

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    form.querySelectorAll<HTMLInputElement>("[data-payment-field]").forEach((input) => {
      input.value = "";
    });
    try {
      const order = await addOrder({
      createdAt: new Date().toISOString(),
      items: cart,
      total: subtotal + shipping,
      email: String(data.get("email") || ""),
      name: String(data.get("name") || ""),
      address: String(data.get("address") || ""),
      city: String(data.get("city") || ""),
      state: String(data.get("state") || ""),
      postalCode: String(data.get("postalCode") || "")
      });
      trackGAEvent("demo_order_confirmed", {
        transaction_id: order.orderNumber,
        currency: "USD",
        value: order.total,
        items: cart.map(({ product, quantity }) => ({
          item_id: product.id,
          item_name: product.name,
          item_category: product.category,
          price: product.price,
          quantity
        }))
      });
      clearCart();
      router.push(`/orders/${order.id}?success=1`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save your order.");
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return <div className="inner-page"><header className="page-header"><p className="eyebrow">Checkout</p><h1>Your cart is <em>empty.</em></h1></header><div className="checkout-empty"><p>Add an item before starting checkout.</p><Link href="/shop" className="button primary">Browse inventory</Link></div></div>;
  }

  return (
    <div className="inner-page">
      <header className="page-header compact"><p className="eyebrow">Demo checkout</p><h1>Almost <em>yours.</em></h1></header>
      <p className="demo-note">{isSignedIn ? "This prototype saves a demo order to your Supabase account. No payment is taken." : "Guest demo orders are kept only for this browser session. Sign in to save an order to your account. No payment is taken."}</p>
      <form className="checkout-layout" onSubmit={submitOrder} autoComplete="off">
        <div className="checkout-fields">
          <section><p className="step-number">01</p><div><h2>Contact</h2><label>Email address<input required name="email" type="email" autoComplete="email" defaultValue={account?.email || ""} placeholder="you@example.com"/></label></div></section>
          <section><p className="step-number">02</p><div><h2>Shipping address</h2><div className="field-grid"><label>Full name<input required name="name" autoComplete="name" defaultValue={account?.name || ""}/></label><label>Address<input required name="address" autoComplete="street-address"/></label><label>City<input required name="city" autoComplete="address-level2"/></label><label>State<input required name="state" autoComplete="address-level1"/></label><label>ZIP code<input required name="postalCode" autoComplete="postal-code"/></label></div></div></section>
          <section><p className="step-number">03</p><div><h2>Payment information</h2><p className="demo-note">Simulation only: payment values are cleared on submit and are not sent, saved, or charged. Use dummy values only; never enter a real card.</p><div className="field-grid"><label>Name on card<input data-payment-field required type="text" autoComplete="off" placeholder="Demo Collector"/></label><label>Card number<input data-payment-field required type="text" inputMode="numeric" autoComplete="off" maxLength={23} pattern="[0-9 ]{12,23}" placeholder="4242 4242 4242 4242"/></label><label>Expiration date<input data-payment-field required type="text" autoComplete="off" pattern="(0[1-9]|1[0-2])\s*/?\s*[0-9]{2}" placeholder="MM / YY"/></label><label>Security code<input data-payment-field required type="text" inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{3,4}" placeholder="123"/></label></div></div></section>
        </div>
        <aside className="order-summary"><p className="eyebrow">Order summary</p><h2>{cart.reduce((count, item) => count + item.quantity, 0)} items</h2>{cart.map((item) => <div className="summary-item" key={item.product.id}><ProductVisual product={item.product} size="mini" /><div><strong>{item.product.name}</strong><span>Qty {item.quantity}</span></div><b>${(item.product.price * item.quantity).toFixed(2)}</b></div>)}<div className="summary-total"><p><span>Subtotal</span><strong>${subtotal.toFixed(2)}</strong></p><p><span>Shipping</span><strong>{shipping === 0 ? "Free" : `$${shipping.toFixed(2)}`}</strong></p><p><span>Total</span><strong>${(subtotal + shipping).toFixed(2)}</strong></p></div>{error && <p className="account-message error-message" role="alert" style={{ background: "#fce8e6", color: "#9a1b12" }}>{error}</p>}<button className="button primary" type="submit" disabled={submitting}>{submitting ? "Saving..." : "Place demo order"}</button></aside>
      </form>
    </div>
  );
}
