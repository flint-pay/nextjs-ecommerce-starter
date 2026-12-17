import Store from "./store";

export default function Page() {
  const id = process.env.FLINT_SHOP_ID?.trim() ?? "";
  const mode = process.env.FLINT_MODE ?? "test";
  if ((id && !/^shop_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)) || (mode !== "test" && mode !== "live")) {
    throw new Error("Set FLINT_SHOP_ID to a public shop ID and FLINT_MODE to test or live.");
  }
  if (mode === "live" && (!id || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production"))) {
    throw new Error("Live mode requires a shop ID and is disabled on Vercel previews.");
  }
  return <Store config={{ id, mode }} />;
}
