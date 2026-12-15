import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { t } from "@/lib/i18n";
import "./globals.css";

const barlow = Barlow({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-barlow" });
const condensed = Barlow_Condensed({ subsets: ["latin", "latin-ext"], weight: ["600"], variable: "--font-barlow-condensed" });

export const metadata: Metadata = {
  title: "PartFinder",
  description: t("app.description"),
  appleWebApp: { capable: true, title: "PartFinder" },
};
export const viewport: Viewport = { themeColor: "#101c36", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${barlow.variable} ${condensed.variable}`}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
