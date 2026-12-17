// Only public Shops endpoints. The browser gets its own fresh context on each read.
export type Config = { id: string; mode: "test" | "live" };
type Money = { amount: number; currency: string };
type Stock = { is_sold_out: boolean; inventory_availability?: { status: string } };
export type Variant = Stock & {
  variant_id?: string;
  name: string;
  unit_price_money: Money;
  quantity_price_breaks?: { minimum_quantity: number; unit_price_money: Money }[];
  available_modifiers?: unknown[];
};
export type Listing = Stock & {
  shop_listing_id: string;
  name: string;
  image?: { url: string; alt?: string };
  price_range: { min_unit_price_money: Money; max_unit_price_money: Money };
};
export type Detail = Listing & {
  type: "product" | "bundle";
  description?: string;
  available_variants?: Variant[];
  available_modifiers?: unknown[];
};
export type Catalog = {
  shop: { shop_id: string; version: number; name: string; description?: string; url: string; status: string; inactive_message?: string };
  listings: Listing[];
  resolution_context: string;
};
export type Item = { shop_listing_id: string; variant_id?: string; quantity: number };
export type Line = Item & { title: string; choice: Variant };

export function money({ amount, currency }: Money) {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency });
  return format.format(amount / 10 ** format.resolvedOptions().maximumFractionDigits!);
}

export function lineTotal({ choice, quantity }: Line): Money {
  const tier = choice.quantity_price_breaks?.filter(t => t.minimum_quantity <= quantity)
    .sort((a, b) => b.minimum_quantity - a.minimum_quantity)[0];
  const price = tier?.unit_price_money ?? choice.unit_price_money;
  return { ...price, amount: price.amount * quantity };
}

export function choices(detail: Detail): Variant[] {
  if (detail.type === "bundle") return [{
    name: detail.name, is_sold_out: detail.is_sold_out, inventory_availability: detail.inventory_availability,
    unit_price_money: detail.price_range.min_unit_price_money, available_modifiers: detail.available_modifiers,
  }];
  return detail.available_variants ?? [];
}

export function items(lines: Line[]): Item[] {
  return lines.map(({ shop_listing_id, variant_id, quantity }) => ({ shop_listing_id, variant_id, quantity }));
}

export class ShopError extends Error {}
class MissingListing extends ShopError {}
export class OrderedCart extends ShopError {
  status: "paid" | "placed" | "partially_paid";

  constructor(status: OrderedCart["status"]) {
    super({
      paid: "The previous order was paid. Check your receipt before ordering again.",
      placed: "The previous order was placed. Contact the seller with any questions.",
      partially_paid: "The previous order was partially paid. Contact the seller about the remaining balance.",
    }[status]);
    this.status = status;
  }
}

async function request<T>(config: Config, path: string, body?: object, lines: Line[] = []): Promise<T> {
  const response = await fetch(`https://api.withflintpay.com/v1/shops/${config.id}/${path}`, {
    cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000),
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = result.error;
    const detail = error?.details?.[0];
    if (path.startsWith("listings/") && response.status === 404 && error?.code === "RESOURCE_NOT_FOUND") {
      throw new MissingListing("This item is no longer available. Choose another item.");
    }
    if (detail?.resource_type === "checkout_session") {
      const status = detail.current_status;
      if (status === "paid" || status === "placed" || status === "partially_paid") throw new OrderedCart(status);
      if (detail.reason === "in_progress" || detail.current_status === "open") {
        throw new ShopError("Payment may still be in progress. Check your receipt or contact the seller before trying again.");
      }
      throw new ShopError("This checkout ended or may already be paid. Check your receipt before ordering again. Remove all items to start a new cart.");
    }
    const index = /^line_items\[(\d+)\]/.exec(detail?.param ?? error?.param)?.[1];
    const line = index !== undefined && lines[Number(index)];
    if (line && error.code === "INVENTORY_INSUFFICIENT") {
      const item = line.title === line.choice.name ? line.title : `${line.title} (${line.choice.name})`;
      const available = detail?.available_quantity;
      if (available === 0) throw new ShopError(`${item} is sold out. Remove it to continue.`);
      const stock = available == null ? "There isn’t enough stock." : `Only ${available} available.`;
      throw new ShopError(`${item}. ${stock} Reduce the quantity or remove the item.`);
    }
    const messages: Record<string, string> = {
      MERCHANT_NOT_READY: "This shop can’t take payments yet. Contact the seller.",
      INVENTORY_INSUFFICIENT: "There isn’t enough stock. Reduce the quantity or remove the item.",
      RATE_LIMIT_EXCEEDED: "The shop is busy. Wait a minute, then try again.",
      ACTION_NOT_ALLOWED: "The shop or an item is unavailable. Reload to check your cart.",
      VERSION_CONFLICT: "Shop settings changed. Review your cart and try again.",
    };
    throw new ShopError(messages[error?.code] ?? "Couldn’t load the latest shop details. Refresh and try again.");
  }
  if (response.headers.get("Flint-Mode") !== config.mode) {
    throw new ShopError("The shop doesn’t match the configured payment mode. Check FLINT_SHOP_ID and FLINT_MODE.");
  }
  return result.data;
}

export async function readShop(config: Config) {
  const data = await request<Catalog>(config, "public");
  if (data.shop.shop_id !== config.id || new URL(data.shop.url).protocol !== "https:") throw new Error();
  return data;
}

export async function readListing(config: Config, id: string) {
  const detail = await request<Detail>(config, `listings/${encodeURIComponent(id)}/public`);
  if (detail.shop_listing_id !== id) throw new Error();
  return detail;
}

// Reprice from current listings. Drop unavailable selections and let the buyer review any change.
export async function restore(cart: Item[], catalog: Catalog, read: (id: string) => Promise<Detail>) {
  const details = new Map<string, Promise<Detail | undefined>>();
  const lines = await Promise.all(cart.map(async item => {
    const id = item.shop_listing_id;
    if (!catalog.listings.some(l => l.shop_listing_id === id && !l.is_sold_out)) return;
    if (!details.has(id)) details.set(id, read(id).catch(error => {
      if (error instanceof MissingListing) return undefined;
      throw error; // Keep the saved selection on a temporary read failure.
    }));
    const detail = await details.get(id)!;
    if (!detail) return;
    const choice = choices(detail).find(v => v.variant_id === item.variant_id);
    if (detail.is_sold_out || !choice || choice.is_sold_out || choice.available_modifiers?.length) return;
    return { ...item, title: detail.name, choice };
  }));
  return lines.filter(line => line !== undefined);
}

type Session = { shop_id: string; checkout_session_id: string; url: string; type: string; status: string };

export async function checkout(config: Config, catalog: Catalog, key: string, lines: Line[]) {
  if (catalog.shop.status !== "active" || !catalog.resolution_context || !key || !lines.length) throw new Error();
  const session = await request<Session>(config, "resolve", {
    resolution_context: catalog.resolution_context, cart_key: key, line_items: items(lines),
  }, lines);
  const url = new URL(session.url);
  if (session.type !== "shop" || session.status !== "open" || session.shop_id !== config.id ||
      url.protocol !== "https:" || url.origin !== new URL(catalog.shop.url).origin ||
      url.username || url.password || !/^cs_[A-Za-z0-9]+$/.test(session.checkout_session_id) ||
      url.pathname !== `/checkout/${session.checkout_session_id}` || !new URLSearchParams(url.hash.slice(1)).get("checkout_token")) {
    throw new ShopError("Couldn’t verify the checkout link. Try again or contact the seller.");
  }
  return session.url; // Preserve the private launch fragment exactly.
}
