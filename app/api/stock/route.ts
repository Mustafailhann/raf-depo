import { productImageKey, jpegBytes } from "@/db/photos";
import { getWarehouseSession } from "@/app/auth";
import { readMovement, type MovementRow } from "@/db/schema";
import {
  batchLimit,
  isRetailBarcode,
  isSharedBarcode,
  modelKey,
  stockQuantity,
  tidy,
  validCode,
} from "@/lib/stock";
import { z } from "zod";
import { defaultCompany } from "@/lib/companies";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const failure = (error: string, status = 400) => reply({ error }, status);
const needLogin = () =>
  failure("Oturumunuzu yenilemek için sayfayı yeniden açın.", 401);

export async function GET(req: Request) {
  const user = await getWarehouseSession();
  if (!user) return needLogin();
  const params = new URL(req.url).searchParams;
  const after = Number(params.get("after") || 0);
  if (!Number.isSafeInteger(after) || after < 0)
    return failure("Geçersiz kayıt numarası.");
  let query = user.client.from("movements").select("*")
    .eq("owner", user.userId).gt("id", after)
    .order("id", { ascending: true }).limit(1000);
  if (params.get("scope") !== "companies") query = query.eq("company", defaultCompany);
  const { data, error } = await query;
  if (error || !data) return failure("Stok listesi okunamadı.", 503);
  const rows = data as MovementRow[];
  return reply({
    events: rows.map(readMovement),
    more: rows.length === 1000,
  });
}

const label = (n: number) =>
  z.string().transform(tidy).pipe(z.string().min(1).max(n));
const requestSchema = z.object({
  company: z.enum(["sekizde-sekiz", "logos"]).default(defaultCompany),
  items: z
    .array(
      z.object({
        code: z.string().trim().refine(validCode),
        version: z.number().int().min(0),
        count: z.number().int().min(1).max(batchLimit).default(1),
        sharedBarcode: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(batchLimit),
  kind: z.enum(["in", "out", "edit"]),
  productName: z.string().transform(tidy).pipe(z.string().max(160)).optional(),
  photo: z.string().max(500000).optional(),
  brand: label(80),
  model: label(120),
  shelf: z.string().transform(tidy).pipe(z.string().max(60)),
  supplier: z.string().transform(tidy).pipe(z.string().max(120)).optional(),
});
export async function POST(req: Request) {
  const user = await getWarehouseSession();
  if (!user) return needLogin();
  if (
    !req.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json") ||
    req.headers.get("x-raf") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return failure("Bu işleme izin verilmiyor.", 403);
  const result = requestSchema.safeParse(await req.json().catch(() => null));
  if (!result.success)
    return failure("Barkod, marka ve model alanlarını kontrol edin.");
  const { items, kind, brand, model, shelf, company } = result.data;
  const codes = items.map((i) => i.code);
  if (new Set(codes).size !== codes.length)
    return failure("Aynı barkod iki kez eklenemez.");
  if (kind !== "in" && (items.length > 1 || items[0].count !== 1))
    return failure("Tek bir barkod seçin.");
  if (items.reduce((sum, item) => sum + item.count, 0) > batchLimit)
    return failure("Bir girişte en fazla " + batchLimit + " cihaz kaydedebilirsiniz.");
  const { client, userId: owner } = user;
  let lastRows: MovementRow[];
  if (user.publicAccess) {
    // The signed-in RPC uses auth.uid(). Public requests are instead scoped to
    // the single server-configured owner, and each code needs its latest version.
    const results = await Promise.all(codes.map((code) =>
      client.from("movements").select("*").eq("owner", owner)
        .eq("company", company).eq("code", code)
        .order("version", { ascending: false }).limit(1),
    ));
    if (results.some(({ error }) => error)) return failure("Stok durumu okunamadı.", 503);
    lastRows = results.flatMap(({ data }) => (data || []) as MovementRow[]);
  } else {
    const { data, error } = await client.rpc("raf_latest_movements", {
      selected_company: company,
      selected_codes: codes,
    });
    if (error || !data) return failure("Stok durumu okunamadı.", 503);
    lastRows = data as MovementRow[];
  }
  const latest = lastRows.map(readMovement);
  const previous = new Map(latest.map((x) => [x.code, x]));
  const conflict = () =>
    failure(
      "Stok başka bir işlemle değişti. Güncel kaydı kontrol edip yeniden deneyin.",
      409,
    );
  const quantities = new Map<string, { quantity: number; sharedBarcode: boolean }>();
  for (const item of items) {
    const last = previous.get(item.code);
    if ((last?.version ?? 0) !== item.version) return conflict();
    const quantity = stockQuantity(last);
    const sharedBarcode = last
      ? isSharedBarcode(last)
      : (item.sharedBarcode ?? isRetailBarcode(item.code));
    if (kind === "in") {
      if (last && modelKey(last) !== modelKey({ brand, model }))
        return failure("Bu barkod başka bir modele kayıtlı.", 409);
      if (!sharedBarcode && (quantity > 0 || item.count > 1))
        return failure("Bu seri numarası stokta yalnızca bir kez kullanılabilir.", 409);
      if (sharedBarcode && quantity > 0 && last?.shelf && shelf && last.shelf !== shelf)
        return failure("Bu ortak barkod " + last.shelf + " kategorisinde kayıtlı.", 409);
    } else if (!last || quantity === 0)
      return failure("Barkod stokta bulunamadı.", 409);
    const next = kind === "in" ? quantity + item.count : kind === "out" ? quantity - 1 : quantity;
    if (!Number.isSafeInteger(next)) return failure("Stok adedi sınırı aşıldı.");
    quantities.set(item.code, { quantity: next, sharedBarcode });
  }
  const { photo, productName } = result.data;
  if (kind === "out" && (photo !== undefined || productName !== undefined))
    return failure("Çıkışta ürün bilgisi değiştirilemez.");
  let photoId: string | null = null;
  if (photo) {
    const bytes = jpegBytes(photo);
    if (!bytes)
      return failure("Ürün görseli geçersiz. Fotoğrafı tekrar seçin.");
    photoId = crypto.randomUUID();
    const { error } = await client.storage.from("raf-products")
      .upload(productImageKey(owner, photoId), bytes, {
        contentType: "image/jpeg", upsert: false,
      });
    if (error) {
      return failure("Görsel kaydedilemedi. Tekrar deneyin.", 503);
    }
  }
  const time = Date.now();
  const records = items.map(({ code, version }, i) => {
    const old = previous.get(code);
    const next = quantities.get(code)!;
    return {
      owner,
      company,
      code,
      kind,
      time,
      version: version + 1,
      quantity: next.quantity,
      shared_barcode: next.sharedBarcode,
      supplier: kind === "in" ? result.data.supplier || null : null,
      product_name: i === 0 ? productName ?? null : null,
      photo_id: i === 0 ? photoId : null,
      brand: old && kind !== "edit" ? old.brand : brand,
      model: old && kind !== "edit" ? old.model : model,
      shelf:
        old && (kind === "out" || (kind === "in" && stockQuantity(old) > 0 && old.shelf))
          ? old.shelf
          : shelf,
    };
  });
  // A single multi-row INSERT is transactional, and the unique index rejects stale versions.
  const { error } = await client.from("movements").insert(records);
  if (error) {
    if (photoId && error.code === "23505")
      await client.storage.from("raf-products").remove([productImageKey(owner, photoId)]);
    return error.code === "23505" ? conflict() : failure("Kayıt tamamlanamadı. Tekrar deneyin.", 503);
  }
  return reply({ ok: true });
}
