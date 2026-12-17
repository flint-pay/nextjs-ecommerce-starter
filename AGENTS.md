# Working on this storefront

Use Node.js 24 or later and npm. Run `npm ci`, then `npm run dev` without credentials. Leave the local sample available so a new seller can try the cart before creating a shop.

- Change the catalog and artwork in `app/sample.ts` and `public/`. Change the cart UI in `app/store.tsx` and `app/shop.css`.
- Keep prices and availability authoritative in Flint. Pass only listing IDs, variant IDs and quantities as line items. Keep the mode check and the private cart key across retries.
- Never put an API key in this project or log a checkout URL. Use test mode for a connected preview. Ask the shop owner before creating orders, changing live settings or deploying.
- Run `npm test`, `npm run typecheck` and `npm run build` after edits. Check both sizes of Dune path, add a print, change the quantity and refresh the tab. The unavailable size must stay disabled and the cart must survive the refresh.

Read the [Shops API guide](https://developers.withflintpay.com/docs/guides/shops#build-your-own-cart) before changing checkout.
