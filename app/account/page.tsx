"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useStore } from "@/app/providers";
import { trackGAEvent } from "@/lib/analytics";
import styles from "./account.module.css";

export default function AccountPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { account, isSignedIn, signIn, signUp, signOut, isSupabaseConfigured, orders, ordersReady } = useStore();

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");

    try {
      if (mode === "login") {
        await signIn(email, password);
        trackGAEvent("login", { method: "email" });
        setMessage("Signed in successfully.");
      } else {
        const name = String(data.get("name") || "").trim();
        const confirmationRequired = await signUp(name, email, password);
        trackGAEvent("sign_up", { method: "email" });
        setMessage(confirmationRequired
          ? "Account created. Check your email to confirm your address before signing in."
          : "Account created and signed in.");
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate your account.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitSignOut = async () => {
    setError("");
    try {
      await signOut();
      setMessage("Signed out.");
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not sign out.");
    }
  };

  return (
    <div className="inner-page">
      <header className={`page-header compact ${styles.pageHeader}`}><p className="eyebrow">CollectorsHUB account</p><h1>Your <em>account.</em></h1></header>
      {isSignedIn ? (
        <div className={styles.dashboard}>
          <section className={styles.profile}>
            <p className="eyebrow">Profile</p>
            <h2>{account?.name}</h2>
            <p className={styles.profileEmail}>{account?.email}</p>
            {message && <p className="account-message" role="status">{message}</p>}
            {error && <p className="account-message error-message" role="alert" style={{ background: "#fce8e6", color: "#9a1b12" }}>{error}</p>}
            <button type="button" className={`button dark ${styles.profileButton}`} onClick={submitSignOut}>Sign out</button>
          </section>
          <section className={styles.ordersPanel}>
            <header className={styles.ordersHeading}>
              <div><p className="eyebrow">Purchase history</p><h2>Orders</h2></div>
              <Link href="/orders" className={`button outline ${styles.allOrders}`}>View all orders</Link>
            </header>
            {!ordersReady ? <p role="status">Loading your orders...</p> : orders.length === 0 ? (
              <div className={styles.emptyOrders}>
                <h3>No orders yet</h3>
                <p>Your demo orders placed while signed in will appear here.</p>
                <Link href="/shop" className="button primary">Browse inventory</Link>
              </div>
            ) : (
              <div className={styles.orderList}>
                {orders.slice(0, 5).map((order) => (
                  <Link href={`/orders/${order.id}`} className={styles.orderRow} key={order.id}>
                    <span className={styles.orderIdentity}>
                      <strong>{order.orderNumber}</strong>
                      <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                    </span>
                    <span className={styles.orderItems}>{order.items.reduce((count, item) => count + item.quantity, 0)} items</span>
                    <strong className={styles.orderTotal}>${order.total.toFixed(2)}</strong>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="account-layout">
          <section className="account-benefits"><p className="eyebrow">Why create an account?</p><h2>Built for collectors.</h2><ul><li><strong>Order history</strong><span>Keep your demo orders available when you sign in.</span></li><li><strong>Saved inventory</strong><span>Keep cards on your watchlist across devices.</span></li><li><strong>Collector account</strong><span>One sign-in for your saved items and order history.</span></li></ul></section>
          <form className="account-form" onSubmit={submitAuth}>
            <div className="account-tabs"><button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Log in</button><button type="button" className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>Create account</button></div>
            {mode === "signup" && <label>Full name<input required name="name" autoComplete="name" minLength={2}/></label>}
            <label>Email address<input required name="email" type="email" autoComplete="email"/></label>
            <label>Password<input required name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"}/></label>
            {!isSupabaseConfigured && <p className="demo-note">Add your Supabase project URL and publishable key to .env.local to enable accounts.</p>}
            <button className="button primary" type="submit" disabled={submitting}>{submitting ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}</button>
            {message && <p className="account-message" role="status">{message}</p>}
            {error && <p className="account-message error-message" role="alert" style={{ background: "#fce8e6", color: "#9a1b12" }}>{error}</p>}
            <a className="guest-link" href="/checkout">Continue as guest →</a>
          </form>
        </div>
      )}
    </div>
  );
}
