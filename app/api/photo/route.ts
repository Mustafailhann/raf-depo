import { getWarehouseSession } from "@/app/auth";
import { productImageKey } from "@/db/photos";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getWarehouseSession();
  if (!user) return new Response(null, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
    return new Response(null, { status: 404 });
  const { data: object, error } = await user.client.storage.from("raf-products")
    .download(productImageKey(user.userId, id));
  if (error || !object) return new Response(null, { status: 404 });
  return new Response(object, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
