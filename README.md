# Next.js ecommerce starter with a shopping cart and hosted checkout

Sell products in different sizes or colors from your own Next.js storefront. Buyers choose a variant, change quantities and check out on a page hosted by Flint Pay. The sample print shop runs without an account, a database or API keys.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflint-pay%2Fnextjs-ecommerce-starter)

[See the cart walkthrough](docs/cart.gif) · [Set up a Flint shop](https://app.withflintpay.com/sign-up?ref=github-nextjs-ecommerce-starter) · [Browse all examples](https://github.com/flint-pay/examples)

![Stillwater Press sample shop with three prints, size options and a cart](docs/preview.png)

## Run the sample

Use Node.js 24 or later and npm. If you already have the project open, start with `npm ci`.

```sh
git clone https://github.com/flint-pay/nextjs-ecommerce-starter.git
cd nextjs-ecommerce-starter
npm ci
npm run dev
```

Open http://localhost:3000. Pick a print and size, add it to your cart, change the quantity and expand **Preview checkout items**. The sample uses local artwork and data. It makes no Flint requests and cannot create orders.

## Connect a sandbox

1. [Create a shop](https://developers.withflintpay.com/docs/guides/shops?ref=github-nextjs-ecommerce-starter#create-a-shop-in-the-dashboard) in a Flint sandbox. Add a product, configure any required delivery and stock settings, and copy the `shop_…` ID from its public URL.
2. Copy `.env.example` to `.env.local`. Set `FLINT_SHOP_ID` to that ID and keep `FLINT_MODE=test`. Restart the dev server. Both settings are public. Never enter a secret or API key.
3. Check that the store shows **Test shop**, add an item and choose **Open test checkout**. This creates a sandbox order. Use [test payment details](https://developers.withflintpay.com/reference/test-cards?ref=github-nextjs-ecommerce-starter) and an email address you control. Check the order in the same sandbox.

## Deploy on Vercel

Run `npm test`, `npm run typecheck` and `npm run build`. Use the deploy button above to copy the sample into your own Git repository, or push your changes and import your copy. [Import the repository on Vercel](https://vercel.com/new), select Next.js and keep the default build settings. Leave the variables unset for the sample or set `FLINT_SHOP_ID` to your sandbox shop ID (`shop_…`) and `FLINT_MODE` to `test` for Preview and Production. Deploy and repeat the sandbox check. Redeploy after changing either value.

For real sales, use an active live shop, complete payment setup and set its ID and `FLINT_MODE=live` for Production only. Keep previews in test mode. Live checkout can charge real money. The starter checks the API’s `Flint-Mode` response header and rejects mismatches.

## Customize

- Edit `app/store.tsx` and `app/shop.css` for the UI, `app/sample.ts` and `public/` for the sample.
- `app/shop.ts` uses the [public Shops API](https://developers.withflintpay.com/docs/guides/shops?ref=github-nextjs-ecommerce-starter#build-your-own-cart). Products with variants and simple bundles share a cart. Options with modifiers open the hosted shop with a separate cart. Subtotals include quantity breaks. Checkout confirms the final price, promotions, delivery and tax.
- The tab keeps item IDs, quantities and a private cart key in session storage. Empty the cart to start a new one. With storage blocked, the cart lasts until navigation. Keep the key, resolution context and checkout URL out of logs and analytics.
- [Set the shop’s return URLs](https://developers.withflintpay.com/docs/guides/shops?ref=github-nextjs-ecommerce-starter#send-buyers-back-to-your-page) to return buyers to your domain. Use the storefront root for cancellation. A return to your site does not confirm payment. Verify paid orders in the Dashboard or handle signed [webhooks](https://developers.withflintpay.com/docs/guides/webhooks?ref=github-nextjs-ecommerce-starter) on a separate backend before fulfilling.

## Already taking payments with Stripe?

If you use a separate payment link for every print, this cart lets a buyer order several prints together. The store reads a Flint catalog. It does not import your Stripe products or payment links. You can [connect an eligible Stripe account](https://developers.withflintpay.com/docs/guides/own-stripe-account?ref=github-nextjs-ecommerce-starter) before your first live Flint payment. [Flint fees](https://withflintpay.com/pricing?ref=github-nextjs-ecommerce-starter) apply in addition to Stripe fees.

Need the payment form inside your app? Use [Next.js embedded checkout](https://github.com/flint-pay/nextjs-headless-checkout). To start fulfillment after payment, see the [Node.js webhook receiver](https://github.com/flint-pay/node-webhook-receiver).

[MIT license](LICENSE)
