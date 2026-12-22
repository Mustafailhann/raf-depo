import { ActivationForm } from "./form";
import { brandLogo, brandName } from "@/lib/branding";
import { redirect } from "next/navigation";
import { publicWarehouseEnabled } from "../auth";

export const dynamic = "force-dynamic";

export default async function ActivationPage({
  searchParams,
}: {
  searchParams: Promise<{ hata?: string }>;
}) {
  if (publicWarehouseEnabled()) redirect("/");
  const { hata } = await searchParams;
  return (
    <main className="loginPage">
      <section className="loginCard">
        <div className="loginBrand"><img src={brandLogo} alt="" /> {brandName}</div>
        <h1>Hesap şifrenizi oluşturun</h1>
        <p>Sonraki girişlerde e-posta adresinizi ve bu şifreyi kullanın.</p>
        {hata && (
          <div className="warning" role="alert">
            Şifre kaydedilemedi. Kurulum kodunun güncel olduğunu kontrol edin.
          </div>
        )}
        <ActivationForm />
      </section>
    </main>
  );
}
