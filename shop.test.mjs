import assert from "node:assert/strict";
import test from "node:test";
import { checkout, lineTotal, money, readShop, restore } from "./app/shop.ts";

const config = { id: "shop_" + "0".repeat(26), mode: "test" };
const origin = "https://checkout.withflintpay.com";
const catalog = {
  shop: { shop_id: config.id, status: "active", url: `${origin}/shop/${config.id}` },
  listings: [{ shop_listing_id: "shl_poster" }],
  resolution_context: "sample-context",
};
const item = { shop_listing_id: "shl_poster", variant_id: "var_large", quantity: 3 };
const usd = amount => ({ amount, currency: "USD" });
const choice = {
  variant_id: item.variant_id, unit_price_money: usd(2600),
  quantity_price_breaks: [5, 3, 2].map(n => ({ minimum_quantity: n, unit_price_money: usd(2600 - n * 100) })),
};
const line = { ...item, title: "Poster", choice };
const key = crypto.randomUUID();
const launch = {
  shop_id: config.id, checkout_session_id: "cs_sample", type: "shop", status: "open",
  url: `${origin}/checkout/cs_sample#checkout_token=sample%2Bfragment`,
};
const reply = (data, mode = "test") => Response.json({ data }, { headers: { "Flint-Mode": mode } });

test("uses the highest applicable quantity break and the currency’s minor units", () => {
  assert.deepEqual(lineTotal(line), usd(6900));
  assert.equal(money(lineTotal({ ...line, quantity: 1 })), "$26.00");
  assert.equal(money({ amount: 125, currency: "JPY" }), "¥125");
});

test("rechecks each listing once and drops unavailable choices", async () => {
  const detail = { name: line.title, available_variants: [choice, { variant_id: "var_small", is_sold_out: true }] };
  const cart = [item, { ...item, variant_id: "var_small" }, { ...item, shop_listing_id: "shl_removed" }];
  let reads = 0;
  assert.deepEqual(await restore(cart, catalog, async () => { reads++; return detail; }), [line]);
  assert.equal(reads, 1);
});

test("checks the shop’s mode before accepting a catalog", async t => {
  t.mock.method(globalThis, "fetch", async () => reply(catalog, "live"));
  await assert.rejects(readShop(config), /payment mode/);
});

test("resolves only IDs and quantities with the same private key on retry", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, `https://api.withflintpay.com/v1/shops/${config.id}/resolve`);
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "omit");
    assert.deepEqual(init.headers, { "Content-Type": "application/json" });
    requests.push(JSON.parse(init.body));
    if (requests.length === 1) throw new Error("Connection lost");
    return reply(launch);
  });
  await assert.rejects(checkout(config, catalog, key, [line]), /Connection lost/);
  assert.equal(await checkout(config, catalog, key, [line]), launch.url);
  const body = { cart_key: key, resolution_context: catalog.resolution_context, line_items: [item] };
  assert.deepEqual(requests, [body, body]);
});

test("rejects an unexpected destination, session, shop or missing launch fragment", async t => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const change of [{ url: launch.url.replace(origin, "https://example.org") }, { checkout_session_id: "cs_other" },
    { status: "paid" }, { shop_id: "shop_other" }, { url: launch.url.split("#")[0] }]) {
    fetch.mock.mockImplementation(async () => reply({ ...launch, ...change }));
    await assert.rejects(checkout(config, catalog, key, [line]), /verify/);
  }
});

test("only a confirmed order consumes the cart, including a partial payment", async t => {
  for (const current_status of ["paid", "placed", "partially_paid", "open"]) {
    const error = { code: "ACTION_NOT_ALLOWED", details: [{ resource_type: "checkout_session", current_status }] };
    const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ error }, { status: 409 }));
    await assert.rejects(checkout(config, catalog, key, [line]), failure => {
      if (current_status === "open") return failure.status === undefined && /progress/.test(failure.message);
      return failure.status === current_status && failure.message.includes(current_status.replace("_", " "));
    });
    mock.mock.restore();
  }
});
