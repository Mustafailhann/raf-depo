import type { movements } from "@/db/schema";
export type Movement = Omit<typeof movements.$inferSelect, "owner">;
export type Kind = Movement["kind"];
export type Product = Pick<Movement, "brand" | "model">;
export type StockGroup = Product & {
  productName: string;
  photoId: string;
  key: string;
  updated: number;
  devices: Movement[];
  count: number;
  shelves: string[];
};
export const batchLimit = 50;
export function tidy(s: string) {
  return s.trim().normalize("NFC").replace(/\s+/gu, " ");
}
export function fold(s: string) {
  return tidy(s).replace(/[İı]/gu, "I").toUpperCase();
}
export function modelKey({ brand, model }: Product) {
  return JSON.stringify([fold(brand), fold(model)]);
}
export function validCode(s: string) {
  return s.length > 0 && s.length <= 180 && !/[\x00-\x1f\x7f]/u.test(s);
}
export function currentStock(log: Movement[]) {
  const units = new Map<string, Movement>();
  const products = new Map<string, StockGroup>();
  const labels = new Map<string, { productName: string; photoId: string }>();
  for (const m of log) {
    units.set(m.code, m);
    if (m.productName != null || m.photoId != null) {
      const key = modelKey(m);
      const profile = labels.get(key);
      labels.set(key, {
        productName: m.productName ?? profile?.productName ?? "",
        photoId: m.photoId ?? profile?.photoId ?? "",
      });
    }
  }
  for (const m of units.values()) {
    const key = modelKey(m);
    let g = products.get(key);
    if (!g) {
      g = {
        key,
        productName: labels.get(key)?.productName || "",
        photoId: labels.get(key)?.photoId || "",
        brand: m.brand,
        model: m.model,
        updated: m.id,
        devices: [],
        count: 0,
        shelves: [],
      };
      products.set(key, g);
    }
    g.updated = Math.max(g.updated, m.id);
    g.devices.push(m);
    if (m.kind !== "out") {
      g.count++;
      if (m.shelf && !g.shelves.includes(m.shelf)) g.shelves.push(m.shelf);
    }
  }
  const list = Array.from(products.values()).sort(
    (a, b) => b.updated - a.updated,
  );
  for (const g of list) g.devices.sort((a, b) => b.id - a.id);
  return {
    units,
    products,
    list,
    total: list.reduce((sum, g) => sum + g.count, 0),
  };
}
export function matches(
  item: Product & { shelf: string; code: string },
  search: string,
) {
  return fold(
    [item.brand, item.model, item.shelf, item.code].join(" "),
  ).includes(fold(search));
}
export function csvField(v: string | number) {
  const s = String(v);
  return (
    '"' + (/^[\s]*[=+@\-\t\r]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"'
  );
}
