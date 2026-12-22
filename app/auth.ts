import { redirect } from "next/navigation";
import { createPublicWarehouseClient, createWarehouseClient } from "@/db";

export function publicWarehouseEnabled() {
  return process.env.RAF_PUBLIC_WAREHOUSE_ENABLED === "true";
}

export async function getWarehouseSession() {
  if (publicWarehouseEnabled()) {
    const userId = process.env.RAF_PUBLIC_WAREHOUSE_OWNER_ID?.trim();
    if (!userId || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(userId))
      throw new Error("Girişsiz depo hesabı yapılandırılmadı.");
    return { client: createPublicWarehouseClient(), userId, publicAccess: true };
  }

  const client = await createWarehouseClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user || user.app_metadata.raf_access !== true) return null;
  return { client, userId: user.id, publicAccess: false };
}

export async function requireWarehouseSession() {
  const session = await getWarehouseSession();
  if (!session) redirect("/giris");
  return session;
}
