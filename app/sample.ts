import type { Catalog, Detail, Variant } from "./shop";

const usd = (amount: number) => ({ amount, currency: "USD" });
function print(id: string, name: string, description: string, price: number): Detail {
  const variants: Variant[] = [8, 12].map((size, i) => ({
    variant_id: `var_${id}${size}`, name: i ? "12 × 18 in" : "8 × 12 in",
    unit_price_money: usd(price + i * 1600), is_sold_out: id === "dune" && i === 1,
  }));
  return {
    type: "product", shop_listing_id: `shl_${id}`, name, description, is_sold_out: false,
    image: { url: `/${id}.svg`, alt: description }, available_variants: variants,
    price_range: { min_unit_price_money: usd(price), max_unit_price_money: usd(price + 1600) },
  };
}

export const prints = [
  print("bay", "Half Moon Bay", "A small sailboat catches the last light on the bay.", 2800),
  print("dune", "Dune path", "A winding trail through sand and beach grass.", 3200),
  print("peak", "First snow", "The first dusting of snow above a still mountain lake.", 2800),
];

export const sample: Catalog = {
  shop: { shop_id: "", version: 1, status: "active", url: "", name: "Stillwater Press", description: "Three landscapes on paper. Choose a print and a size." },
  listings: prints, resolution_context: "",
};
