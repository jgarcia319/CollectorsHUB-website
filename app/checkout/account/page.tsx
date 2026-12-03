"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useStore } from "@/app/providers";
import { trackGAEvent } from "@/lib/analytics";

export default function CheckoutAccountPage() {
  const router = useRouter();
  const { cart, isSignedIn, signIn, signUp } = useStore();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isSignedIn) router.replace("/checkout");
  }, [isSignedIn, router]);

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim();
    try {
      if (mode === "login") {
        await signIn(email, String(data.get("password") || ""));
        trackGAEvent("login", { method: "email" });
      } else {
        const requiresConfirmation = await signUp(
          String(data.get("name") || "").trim(),
          email,
          String(data.get("password") || "")
        );
        trackGAEvent("sign_up", { method: "email" });
        if (requiresConfirmation) {
          setMessage("Account created. Confirm your email, then sign in to continue checkout.");
        }
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate your account.");
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return <div className="inner-page"><header className="page-header compact"><p className="eyebrow">Checkout</p><h1>Your cart is <em>empty.</em></h1></header><div className="checkout-empty"><Link href="/shop" className="button primary">Browse inventory</Link></div></div>;
  }

  if (isSignedIn) {
    return null;
  }

  return (
    <div className="inner-page">
      <header className="page-header compact">
        <p className="eyebrow">Checkout</p>
        <h1>How would you like to <em>continue?</em></h1>
      </header>
      <div className="checkout-account-layout">
        <section className="checkout-account-option">
          <p className="eyebrow">Returning collector</p>
          <div className="checkout-mode-tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Sign in</button>
            <button type="button" className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>Create account</button>
          </div>
          <h2>{mode === "login" ? "Sign in" : "Create account"}</h2>
          <p>{mode === "login" ? "Continue with your saved details and view this purchase in your order history." : "Create an account now, finish checkout, and keep this purchase in your order history."}</p>
          <form className="checkout-login-form" onSubmit={submitAuth}>
            {mode === "signup" && <label>Full name<input required name="name" autoComplete="name" minLength={2}/></label>}
            <label>Email address<input required name="email" type="email" autoComplete="email"/></label>
            <label>Password<input required name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"}/></label>
            <button type="submit" className="button primary" disabled={submitting}>{submitting ? "Please wait..." : mode === "login" ? "Sign in and continue" : "Create account and continue"}</button>
            {message && <p className="account-message" role="status">{message}</p>}
            {error && <p className="account-message error-message" role="alert" style={{ background: "#fce8e6", color: "#9a1b12" }}>{error}</p>}
          </form>
        </section>
        <section className="checkout-account-option guest-option">
          <p className="eyebrow">No account needed</p>
          <h2>Continue as guest</h2>
          <p>Checkout quickly without creating an account. This order will not appear in a signed-in order history.</p>
          <Link href="/checkout" className="button outline">Continue as guest</Link>
        </section>
      </div>
    </div>
  );
}
