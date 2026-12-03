# Supabase setup

This project uses Supabase Auth and Postgres for accounts, wishlists, and demo order history. Product listings and the shopping cart are still prototype data; this setup does not add payment processing, live inventory, or real fulfillment.

## 1. Create a Supabase project

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Save the database password somewhere secure.
3. In **Project Settings → API**, copy the **Project URL** and a **publishable key**. A legacy `anon` key also works; never use a `service_role` or secret key in this browser app.

## 2. Create the database tables

1. Open **SQL Editor → New query** in the Supabase dashboard.
2. Copy the full contents of [`supabase/migrations/20261203000000_storefront.sql`](../supabase/migrations/20261203000000_storefront.sql) into the editor.
3. Run the query and confirm it completes without errors.

The migration creates a profile row for each new Auth user, private wishlist and order tables, row-level security policies, and a transaction that stores demo orders and their line items together.

If you already ran the original migration before this fix, also run [`supabase/migrations/20261203000001_fix_existing_accounts_and_orders.sql`](../supabase/migrations/20261203000001_fix_existing_accounts_and_orders.sql) once in SQL Editor. It creates missing profile rows for existing Auth users and updates the demo-order function.

## 3. Connect the local app

1. In the repository root, copy `.env.example` to `.env.local`.
2. Replace the example values:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   ```

3. Restart the Next.js dev server after changing environment variables.

These are public browser credentials; database access is restricted by the migration's row-level security policies. Do not put database passwords or secret/service-role keys in `NEXT_PUBLIC_*` variables.

## 4. Configure email authentication

In **Authentication → URL Configuration**, set the local site URL to `http://localhost:3000`. Add the production site URL when deploying. Review **Authentication → Providers → Email** to choose whether new accounts must confirm their email; with confirmation enabled, a new user must confirm the email before signing in.

## 5. Verify the setup

1. Start the app with `npm run dev`.
2. Create an account on `/account`, then sign in.
3. Save a card; it should remain saved after a reload and sign-in on another browser.
4. Add an item to the cart and submit a demo order while signed in. It should appear on `/orders` after a reload.
5. In Supabase **Table Editor**, verify the records appear under `profiles`, `wishlist_items`, `orders`, and `order_items`.

Guest demo orders are kept only in the current browser session. The checkout's payment fields are simulation-only: their values are cleared on submit and are never sent to Supabase or saved. The demo order stores contact/shipping details and product snapshots, but does not charge a customer, reserve stock, or create a shipment. Product names and prices still come from the local prototype catalog, so connect authoritative inventory and a payment provider before accepting real orders.
