"use client";

import { useEffect, useRef, useState } from "react";
import { checkout, choices, items, lineTotal, money, OrderedCart, readListing, readShop, restore, ShopError } from "./shop";
import type { Catalog, Config, Detail, Item, Line, Listing } from "./shop";
import { prints, sample } from "./sample";

const errorMessage = (error: unknown) => error instanceof ShopError ? error.message :
  "Couldn’t reach the shop. Check your connection and try again.";
const backordered = (item: Listing | Line["choice"]) => item.inventory_availability?.status === "backorder";
const summary = (lines: Line[]) => JSON.stringify(lines.map(line => [
  line.title, line.choice.name, backordered(line.choice), lineTotal(line).amount, lineTotal(line).currency,
]));

function Picture({ listing }: { listing: Listing }) {
  return <div className="picture">
    {listing.image ? <img src={listing.image.url} alt={listing.image.alt ?? ""} /> : <span>{listing.name}</span>}
  </div>;
}

export default function Store({ config }: { config: Config }) {
  const demo = !config.id;
  const storage = `flint-cart:${config.mode}:${config.id || "sample"}`;
  const [catalog, setCatalog] = useState<Catalog | null>(demo ? sample : null);
  const [detail, setDetail] = useState<Detail>();
  const [option, setOption] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [notice, setNotice] = useState("");
  const [ordered, setOrdered] = useState<OrderedCart>();
  const [busy, setBusy] = useState(true);
  const key = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!busy && notice && dialog.current?.open) {
      dialog.current.scrollTo(0, 0);
      alert.current?.focus({ preventScroll: true });
    }
  }, [busy, notice]);

  function save(next: Line[]) {
    setLines(next);
    if (!next.length) key.current = "";
    else if (!key.current) key.current = crypto.randomUUID();
    try {
      if (next.length) sessionStorage.setItem(storage, JSON.stringify({ key: key.current, items: items(next) }));
      else sessionStorage.removeItem(storage);
    } catch { /* Blocked storage leaves this cart in memory. */ }
  }

  async function loadDetail(id: string) {
    return demo ? prints.find(p => p.shop_listing_id === id)! : readListing(config, id);
  }

  useEffect(() => {
    let active = true;
    async function start() {
      const current = demo ? sample : await readShop(config);
      if (current.shop.status !== "active") {
        if (active) setCatalog(current);
        return;
      }
      let saved: { key: string; items: Item[] } | undefined;
      try { saved = JSON.parse(sessionStorage.getItem(storage) ?? "null"); } catch { /* No saved cart. */ }
      if (saved && Array.isArray(saved.items) && saved.items.length <= 50 && typeof saved.key === "string") {
        const restored = await restore(saved.items, current, loadDetail);
        if (!active) return;
        key.current = saved.key;
        save(restored);
        if (restored.length !== saved.items.length) setNotice("Some items are no longer available. Review your cart.");
      }
      if (active) setCatalog(current);
    }
    start().catch(error => { if (active) setNotice(errorMessage(error)); })
      .finally(() => { if (active) setBusy(false); });
    const returned = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
    window.addEventListener("pageshow", returned);
    return () => { active = false; window.removeEventListener("pageshow", returned); };
  }, []);

  if (!catalog) return <main><p role="status">{notice || "Loading shop…"}</p>
    {notice && <button onClick={() => location.reload()}>Try again</button>}</main>;

  const { shop, listings } = catalog;
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const variants = detail ? choices(detail) : [];
  const choice = variants[option];
  const selected = lines.find(line => line.shop_listing_id === detail?.shop_listing_id && line.variant_id === choice?.variant_id);

  async function view(listing: Listing) {
    setBusy(true);
    setNotice("");
    setOrdered(undefined);
    try {
      const product = await loadDetail(listing.shop_listing_id);
      setOption(Math.max(0, choices(product).findIndex(v => !v.is_sold_out)));
      setDetail(product);
      dialog.current?.showModal();
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function change(line: Line, quantity: number) {
    save(lines.map(l => l === line ? { ...l, quantity } : l).filter(l => l.quantity > 0));
    setNotice("");
  }

  function add() {
    if (!detail) return;
    const next = {
      shop_listing_id: detail.shop_listing_id, variant_id: choice.variant_id,
      quantity: (selected?.quantity ?? 0) + 1, title: detail.name, choice,
    };
    save(selected ? lines.map(line => line === selected ? next : line) : [...lines, next]);
    setDetail(undefined);
    dialog.current?.scrollTo(0, 0);
  }

  async function begin() {
    setBusy(true);
    setNotice("");
    try {
      const current = await readShop(config);
      if (current.shop.status !== "active") {
        setCatalog(current);
        setBusy(false);
        dialog.current?.close();
        return;
      }
      const updated = await restore(items(lines), current, loadDetail);
      setCatalog(current);
      if (summary(lines) !== summary(updated) || shop.version !== current.shop.version) {
        save(updated);
        setNotice("Prices, availability or shop settings changed. Review your cart before checking out.");
      } else {
        const url = await checkout(config, current, key.current, updated);
        window.location.assign(url);
        return; // Keep checkout disabled until navigation or a back/forward cache restore.
      }
    } catch (error) {
      if (error instanceof OrderedCart) {
        save([]); // This key belongs to an existing order. Never submit it again.
        setOrdered(error);
      }
      setNotice(errorMessage(error));
    }
    setBusy(false);
  }

  return <main>
    <header>
      <span>{demo ? "Sample shop · No payments" : config.mode === "test" ? "Test shop · No real charges" : "Shop"}</span>
      <button disabled={busy || shop.status !== "active"} onClick={() => { setDetail(undefined); dialog.current?.showModal(); }}>
        Cart ({count})
      </button>
    </header>
    <h1>{shop.name}</h1>
    {shop.description && <p>{shop.description}</p>}
    {notice && <p role="status">{notice}</p>}
    {shop.status !== "active" ? <p>{shop.inactive_message || "This shop is closed."}</p> :
      !listings.length ? <p>No items are available. Check back later.</p> :
      <section aria-label="Collection">{listings.map(listing => {
        const range = listing.price_range;
        return <article key={listing.shop_listing_id}>
          <Picture listing={listing} />
          <div className="row">
            <h2>{listing.name}</h2>
            <span>{range.min_unit_price_money.amount !== range.max_unit_price_money.amount && "From "}{money(range.min_unit_price_money)}</span>
          </div>
          <button disabled={busy || listing.is_sold_out} onClick={() => view(listing)}>
            {listing.is_sold_out ? "Sold out" : backordered(listing) ? "View on backorder" : "View details"}
            <span className="sr-only"> for {listing.name}</span>
          </button>
        </article>;
      })}</section>}
    <dialog ref={dialog} aria-labelledby="heading" onCancel={e => { if (busy) e.preventDefault(); }}>
      <div className="row">
        <h2 id="heading">{detail ? detail.name : "Your cart"}</h2>
        <button className="text" disabled={busy} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {detail ? <>
        <Picture listing={detail} />
        {detail.description && <p>{detail.description}</p>}
        {variants.length > 1 && <label>Option
          <select value={option} onChange={event => setOption(Number(event.target.value))}>
            {variants.map((v, index) => <option key={v.variant_id} value={index} disabled={v.is_sold_out}>
              {v.name} · {money(v.unit_price_money)}{v.is_sold_out ? " · Sold out" : ""}
            </option>)}
          </select>
        </label>}
        {!choice || choice.is_sold_out || detail.is_sold_out ? <p>Sold out. Choose another item.</p> :
          choice.available_modifiers?.length ? <p><a href={`${shop.url}/p/${detail.shop_listing_id}`}>Customize in the hosted shop</a> using a separate cart.</p> :
          (!selected && lines.length >= 50) || selected?.quantity === 9999 ? <p>Cart limit reached. Remove an item first.</p> :
          <button className="primary" onClick={add}>{backordered(choice) ? "Backorder" : "Add to cart"} · {money(choice.unit_price_money)}</button>}
      </> : <>
        {notice && <p ref={alert} tabIndex={-1} role="alert">{notice}</p>}
        {ordered ? ordered.status !== "partially_paid" && <button className="primary" onClick={() => {
          setOrdered(undefined);
          setNotice("");
          dialog.current?.close();
        }}>Start a new cart</button> :
        !lines.length ? <p>Your cart is empty. Choose an item to get started.</p> : <>
          {lines.map(line => <div className="line" role="group" aria-label={`${line.title} ${line.choice.name}`} key={line.shop_listing_id + line.variant_id}>
            <div className="row"><strong>{line.title}</strong><strong>{money(lineTotal(line))}</strong></div>
            {line.choice.name !== line.title && line.choice.name}{backordered(line.choice) && " · Backordered"}
            <div className="row">
              <div className="quantity">
                <button disabled={busy || line.quantity === 1} aria-label={`Decrease ${line.title}`} onClick={() => change(line, line.quantity - 1)}>−</button>
                <output>{line.quantity}</output>
                <button disabled={busy || line.quantity >= 9999} aria-label={`Increase ${line.title}`} onClick={() => change(line, line.quantity + 1)}>+</button>
              </div>
              <button className="text" disabled={busy} onClick={() => change(line, 0)}>Remove</button>
            </div>
          </div>)}
          <div className="row"><strong>Subtotal</strong>
            <strong>{money({ currency: lineTotal(lines[0]).currency, amount: lines.reduce((n, l) => n + lineTotal(l).amount, 0) })}</strong>
          </div>
          {demo ? <>
            <p>Sample only. No order or payment will be made.</p>
            <details><summary>Preview checkout items</summary><pre>{JSON.stringify(items(lines), null, 2)}</pre></details>
            <a href="https://github.com/flint-pay/nextjs-ecommerce-starter#connect-a-sandbox">Connect your shop</a>
          </> : <>
            <p>Checkout confirms prices, discounts, delivery and tax.</p>
            <button className="primary" disabled={busy} onClick={begin}>
              {busy ? "Checking cart…" : config.mode === "test" ? "Open test checkout" : "Continue to checkout"}
            </button>
          </>}
        </>}
      </>}
    </dialog>
  </main>;
}
