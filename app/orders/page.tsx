"use client";

import Link from "next/link";
import { useStore } from "@/app/providers";

export default function OrdersPage() {
  const { orders, isSignedIn, ordersReady } = useStore();
  return <div className="inner-page"><header className="page-header compact"><p className="eyebrow">Your account</p><h1>Recent <em>orders.</em></h1></header>{!ordersReady ? <p role="status">Loading your orders...</p> : orders.length === 0 ? <div className="saved-empty"><h2>No orders yet</h2><p>{isSignedIn ? "Your demo orders saved to your account will appear here." : "Sign in before placing a demo order to keep it in your account history."}</p><Link href={isSignedIn ? "/shop" : "/account"} className="button primary">{isSignedIn ? "Browse inventory" : "Sign in"}</Link></div> : <div className="orders-list">{orders.map((order) => <Link href={`/orders/${order.id}`} className="order-row" key={order.id}><div><p className="eyebrow">Order {order.orderNumber}</p><strong>{new Date(order.createdAt).toLocaleDateString()}</strong></div><span>{order.items.reduce((count, item) => count + item.quantity, 0)} items</span><strong>${order.total.toFixed(2)}</strong><b>View →</b></Link>)}</div>}</div>;
}
