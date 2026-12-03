# Google Analytics 4 setup

The storefront sends manual page views and these events when the matching action succeeds:

| GA4 event | Fired when |
| --- | --- |
| `add_to_cart` | A product is added or its cart quantity is increased |
| `add_to_wishlist` | A product is successfully saved to the wishlist |
| `login` | An account successfully signs in |
| `sign_up` | Supabase successfully creates an account |
| `demo_order_confirmed` | A demo order is successfully saved |
| `page_view` | A page is opened or the App Router navigates to another path |

`demo_order_confirmed` is intentionally not named `purchase`: checkout does not charge a payment method, so it must not be reported as a real purchase. Events include product details and totals where relevant, but never send email, name, address, password, or payment fields to Google Analytics.

## Create the GA4 property and web stream

1. In [Google Analytics](https://analytics.google.com/), create or select the account and GA4 property for CollectorsHUB. See Google's [GA4 web setup guide](https://developers.google.com/analytics/devguides/collection/ga4/web) if you need more detail.
2. Open **Admin → Data streams → Add stream → Web**.
3. Enter the website URL and a stream name, then create the stream.
4. Copy the **Measurement ID**. It starts with `G-`; it is not the stream ID or a Google Tag Manager ID.

## Connect the app

1. Add this variable to the repository-root `.env.local`, using your Measurement ID:

   ```dotenv
   NEXT_PUBLIC_GA_MEASUREMENT_ID=G-ABCDEFGHIJ
   ```

2. Restart `npm run dev`. For a deployed site, add the same variable to the hosting provider's environment settings and redeploy.
3. In the web stream's [**Enhanced measurement**](https://support.google.com/analytics/answer/9216061) settings, disable page views based on browser history changes. The app sends its own page views for App Router navigation; leaving this option on can count navigations twice. Keep **Scrolls** enabled if you want GA4's 90%-page-depth scroll event to help indicate which pages visitors reached the end of.

Google Analytics only loads when the variable contains a Measurement ID. Development events are marked for DebugView; production events are not.

## Verify the events

1. Start the development server and open the site.
2. In GA4, open **Admin → Data display → DebugView** (in some GA4 layouts, DebugView is under **Configure**). See Google's [DebugView guide](https://support.google.com/analytics/answer/7201382) for troubleshooting.
3. Visit a few pages, save a wishlist item, add an item to the cart, sign in or create an account, and place a demo order.
4. Confirm the corresponding event names appear in DebugView. For page navigation, use different paths; query-string-only changes on the same path are not sent as separate page views. GA4's scroll measurement reports reaching 90% depth, not exactly which text a visitor read.
5. Use **Realtime** to check non-debug traffic. Standard reports can take longer to populate.

You can mark `demo_order_confirmed` as a key event if useful for the review, but it represents a demo order—not a paid sale. Before production, configure any legally required analytics consent and privacy notices for your visitors.
