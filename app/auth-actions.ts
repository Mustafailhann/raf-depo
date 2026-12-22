"use server";

import { redirect } from "next/navigation";
import { createWarehouseClient } from "@/db";
import { publicWarehouseEnabled } from "./auth";

export async function signIn(form: FormData) {
  if (publicWarehouseEnabled()) redirect("/");
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || !password) redirect("/giris?hata=1");
  const client = await createWarehouseClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || data.user?.app_metadata.raf_access !== true) {
    if (data.session) await client.auth.signOut();
    redirect("/giris?hata=1");
  }
  redirect("/");
}

export async function activateAccount(form: FormData) {
  if (publicWarehouseEnabled()) redirect("/");
  const tokenHash = String(form.get("activation_code") || "").trim();
  const password = String(form.get("password") || "");
  if (!/^[a-f0-9]{32,128}$/i.test(tokenHash) ||
      password.length < 12 || new TextEncoder().encode(password).length > 72)
    redirect("/ilk-giris?hata=1");
  const client = await createWarehouseClient();
  const { data, error } = await client.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });
  if (error || data.user?.app_metadata.raf_access !== true) {
    if (data.session) await client.auth.signOut();
    redirect("/ilk-giris?hata=1");
  }
  const { error: updateError } = await client.auth.updateUser({ password });
  if (updateError) {
    await client.auth.signOut();
    redirect("/ilk-giris?hata=1");
  }
  redirect("/");
}

export async function signOut() {
  if (publicWarehouseEnabled()) redirect("/");
  const client = await createWarehouseClient();
  await client.auth.signOut();
  redirect("/giris");
}
