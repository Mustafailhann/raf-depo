import { env } from "cloudflare:workers";
import { productImageKey, jpegBytes } from "@/db/photos";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { movements as log } from "@/db/schema";
import { batchLimit, tidy, validCode, modelKey } from "@/lib/stock";
import { and, eq, gt, asc, inArray, max } from "drizzle-orm";
import { z } from "zod";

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
  const user = await getChatGPTUser();
  if (!user) return needLogin();
  const after = Number(new URL(req.url).searchParams.get("after") || 0);
  if (!Number.isSafeInteger(after) || after < 0)
    return failure("Geçersiz kayıt numarası.");
  const rows = await getDb()
    .select()
    .from(log)
    .where(and(eq(log.owner, user.userId), gt(log.id, after)))
    .orderBy(asc(log.id))
    .limit(1000);
  return reply({
    events: rows.map(({ owner, ...item }) => item),
    more: rows.length === 1000,
  });
}

const label = (n: number) =>
  z.string().transform(tidy).pipe(z.string().min(1).max(n));
const requestSchema = z.object({
  items: z
    .array(
      z.object({
        code: z.string().trim().refine(validCode),
        version: z.number().int().min(0),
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
});
export async function POST(req: Request) {
  const user = await getChatGPTUser();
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
  const { items, kind, brand, model, shelf } = result.data;
  const codes = items.map((i) => i.code);
  if (new Set(codes).size !== codes.length)
    return failure("Aynı barkod iki kez eklenemez.");
  if (kind !== "in" && items.length > 1)
    return failure("Tek bir barkod seçin.");
  const db = getDb(),
    owner = user.userId;
  // SQLite's single max aggregate selects all bare fields from that same row.
  const latest = await db
    .select({
      code: log.code,
      version: max(log.version),
      brand: log.brand,
      model: log.model,
      kind: log.kind,
      shelf: log.shelf,
    })
    .from(log)
    .where(and(eq(log.owner, owner), inArray(log.code, codes)))
    .groupBy(log.code);
  const previous = new Map(latest.map((x) => [x.code, x]));
  const conflict = () =>
    failure(
      "Stok başka bir işlemle değişti. Güncel kaydı kontrol edip yeniden deneyin.",
      409,
    );
  for (const item of items) {
    const last = previous.get(item.code);
    if ((last?.version ?? 0) !== item.version) return conflict();
    if (kind === "in") {
      if (last && last.kind !== "out")
        return failure("Bu barkod zaten stokta.", 409);
      if (last && modelKey(last) !== modelKey({ brand, model }))
        return failure("Bu barkod başka bir modele kayıtlı.", 409);
    } else if (!last || last.kind === "out")
      return failure("Barkod stokta bulunamadı.", 409);
  }
  const { photo, productName } = result.data;
  if (kind === "out" && (photo !== undefined || productName !== undefined))
    return failure("Çıkışta ürün bilgisi değiştirilemez.");
  let photoId: string | null = null;
  if (photo) {
    const bytes = jpegBytes(photo);
    if (!bytes)
      return failure("Ürün görseli geçersiz. Fotoğrafı tekrar seçin.");
    if (!env.BUCKET) return failure("Görsel deposuna erişilemedi.", 503);
    photoId = crypto.randomUUID();
    try {
      await env.BUCKET.put(productImageKey(owner, photoId), bytes, {
        httpMetadata: { contentType: "image/jpeg" },
      });
    } catch {
      return failure("Görsel kaydedilemedi. Tekrar deneyin.", 503);
    }
  }
  const time = Date.now();
  const statements = items.map(({ code, version }, i) => {
    const old = previous.get(code);
    return db.insert(log).values({
      owner,
      code,
      kind,
      time,
      version: version + 1,
      ...(i === 0 ? { productName: productName ?? null, photoId } : {}),
      brand: old && kind !== "edit" ? old.brand : brand,
      model: old && kind !== "edit" ? old.model : model,
      shelf: old && kind === "out" ? old.shelf : shelf,
    });
  });
  try {
    // D1 batches are transactional. A stale version rolls back the entire batch.
    await db.batch([statements[0], ...statements.slice(1)]);
    return reply({ ok: true });
  } catch (e) {
    if (
      /unique constraint/i.test(String(e) + " " + String((e as Error).cause))
    ) {
      if (photoId && env.BUCKET)
        await env.BUCKET.delete(productImageKey(owner, photoId)).catch(
          () => {},
        );
      return conflict();
    }
    throw e;
  }
}
