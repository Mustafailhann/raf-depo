import type { Movement } from "@/db/schema";
import { defaultCompany, type Company } from "./companies";
export type { Movement } from "@/db/schema";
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
export const labels = {
  in: "Stok girişi",
  out: "Stok çıkışı",
  edit: "Düzeltme",
};
export const fmt = (t: number) =>
  new Date(t).toLocaleString("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  });

export function rowNumbers<T, K extends string | number>(
  rows: T[],
  key: (row: T) => K,
) {
  return new Map(rows.map((row, index) => [key(row), index + 1]));
}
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

export function isRetailBarcode(code: string) {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length))
    return false;
  let sum = 0;
  for (let i = code.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight)
    sum += Number(code[i]) * weight;
  return (10 - (sum % 10)) % 10 === Number(code.at(-1));
}

export function isSharedBarcode(m: Pick<Movement, "code" | "sharedBarcode">) {
  return m.sharedBarcode ?? isRetailBarcode(m.code);
}

export function stockQuantity(m?: Pick<Movement, "kind" | "quantity">) {
  if (!m) return 0;
  return m.quantity ?? (m.kind === "out" ? 0 : 1);
}

export function countBarcodes(codes: string[]) {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return counts;
}

export function companyMovements(log: Movement[], company: Company) {
  return log.filter((m) => (m.company ?? defaultCompany) === company);
}

export function shelfKey(shelf: string) {
  return fold(shelf);
}

export function shelfCategories(units: Iterable<Movement>) {
  const categories = new Map<string, { key: string; label: string; quantity: number }>();
  for (const item of units) {
    const key = shelfKey(item.shelf);
    const current = categories.get(key);
    if (current) {
      current.quantity += stockQuantity(item);
    } else {
      categories.set(key, {
        key,
        label: tidy(item.shelf) || "Kategori belirtilmedi",
        quantity: stockQuantity(item),
      });
    }
  }
  return [...categories.values()].sort((a, b) => {
    if (!a.key) return 1;
    if (!b.key) return -1;
    return a.label.localeCompare(b.label, "tr");
  });
}

export function groupsForShelf(groups: StockGroup[], shelf: string | null) {
  if (shelf === null) return groups;
  return groups.flatMap((group) => {
    const devices = group.devices.filter((m) => shelfKey(m.shelf) === shelf);
    if (!devices.length) return [];
    const active = devices.filter((m) => stockQuantity(m) > 0);
    return [{
      ...group,
      devices,
      count: active.reduce((sum, m) => sum + stockQuantity(m), 0),
      updated: devices[0].id,
      shelves: [...new Set(active.map((m) => tidy(m.shelf)).filter(Boolean))],
    }];
  });
}

export function currentStock(log: Movement[]) {
  const units = new Map<string, Movement>();
  const products = new Map<string, StockGroup>();
  const suppliers = new Map<string, string>();
  const labels = new Map<string, { productName: string; photoId: string }>();
  for (const m of log) {
    units.set(m.code, m);
    if (m.kind === "in" && m.supplier) {
      const name = tidy(m.supplier);
      const key = fold(name);
      if (key && !suppliers.has(key)) suppliers.set(key, name);
    }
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
    const quantity = stockQuantity(m);
    if (quantity > 0) {
      g.count += quantity;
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
    suppliers: [...suppliers].sort((a, b) => a[1].localeCompare(b[1], "tr")),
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
