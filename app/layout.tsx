import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "Raf | Depo Takibi",
  description: "Barkodla cihaz girişi, çıkışı ve model bazında stok takibi.",
  icons: { icon: "/favicon.svg" },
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
