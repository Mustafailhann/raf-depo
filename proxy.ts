import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { secureCookieOptions, supabaseConfig } from "./db";
import { publicWarehouseEnabled } from "./app/auth";

export async function proxy(request: NextRequest) {
  if (publicWarehouseEnabled()) return NextResponse.next({ request });
  const { url, key } = supabaseConfig();
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookieOptions: secureCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options);
      },
    },
  });
  await client.auth.getClaims();
  return response;
}

export const config = { matcher: ["/", "/giris", "/api/stock", "/api/photo"] };
