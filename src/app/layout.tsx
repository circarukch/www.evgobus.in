import type { Metadata, Viewport } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getDict } from "@/i18n";
import { I18nProvider } from "@/i18n/client";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.evgobus.in"),
  title: {
    default: "EVGO Bus · Electric bus tickets, Guntur ⇄ Hyderabad",
    template: "%s · EVGO Bus",
  },
  description:
    "Book electric bus tickets with EVGO. Tell us when you need to arrive and we'll find the right bus. Electric travel, end to end.",
  applicationName: "EVGO Bus",
  appleWebApp: { capable: true, title: "EVGO Bus", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getDict();
  return (
    <html lang={`${locale}-IN`}>
      <body className="flex min-h-dvh flex-col">
        <I18nProvider locale={locale} t={t}>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </I18nProvider>
      </body>
    </html>
  );
}
