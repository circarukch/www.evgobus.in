import type { Metadata, Viewport } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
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
  appleWebApp: { capable: true, title: "EVGO Bus", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1f4d",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body className="flex min-h-dvh flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
