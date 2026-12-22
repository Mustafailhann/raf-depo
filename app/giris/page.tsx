import { signIn } from "../auth-actions";
import { getWarehouseSession, publicWarehouseEnabled } from "../auth";
import { redirect } from "next/navigation";
import { brandLogo, brandName } from "@/lib/branding";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ hata?: string }>;
}) {
  if (publicWarehouseEnabled()) redirect("/");
  const session = await getWarehouseSession();
  if (session) redirect("/");
  const params = await searchParams;
  return (
    <main className="loginPage">
      <section className="loginCard">
        <div className="loginBrand"><img src={brandLogo} alt="" /> {brandName}</div>
        <h1>Depo hesabınıza giriş yapın</h1>
        <p>Sekizde Sekiz ve Logos stoklarını yönetin.</p>
        {params.hata && <div className="warning" role="alert">Giriş yapılamadı. E-posta ve şifrenizi kontrol edin.</div>}
        <form action={signIn} className="stack">
          <label className="formlabel">
            E-posta
            <input className="input" name="email" type="email" autoComplete="email" required />
          </label>
          <label className="formlabel">
            Şifre
            <input className="input" name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="btn primary" type="submit">Giriş yap</button>
        </form>
      </section>
    </main>
  );
}
