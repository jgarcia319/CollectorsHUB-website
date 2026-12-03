import type { Product } from "@/lib/products";

export type AnalyticsEvent =
  | "page_view"
  | "add_to_cart"
  | "add_to_wishlist"
  | "login"
  | "sign_up"
  | "demo_order_confirmed";

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function getGoogleAnalyticsId() {
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  return measurementId && /^G-[A-Z0-9]+$/i.test(measurementId) ? measurementId : null;
}

export function trackGAEvent(eventName: AnalyticsEvent, parameters: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !getGoogleAnalyticsId()) return;

  window.dataLayer = window.dataLayer ?? [];
  window.gtag = window.gtag ?? function () {
    window.dataLayer?.push(arguments);
  };
  window.gtag("event", eventName, process.env.NODE_ENV !== "production"
    ? { ...parameters, debug_mode: true }
    : parameters);
}

export function trackProductEvent(eventName: "add_to_cart" | "add_to_wishlist", product: Product, quantity = 1) {
  trackGAEvent(eventName, {
    currency: "USD",
    value: product.price * quantity,
    items: [{
      item_id: product.id,
      item_name: product.name,
      item_category: product.category,
      price: product.price,
      quantity
    }]
  });
}
