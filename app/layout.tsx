import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import { brandLogo, brandName } from "@/lib/branding";
import "./globals.css";

export const metadata: Metadata = {
  title: brandName + " | Depo Takibi",
  description: "Barkodla cihaz girişi, çıkışı ve model bazında stok takibi.",
  icons: { icon: brandLogo },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
