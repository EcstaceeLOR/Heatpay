import type { Metadata } from "next";
import { Albert_Sans } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

const text = Albert_Sans({ subsets: ["latin"], variable: "--font-text" });
/** Dela Gothic One, Latin letters only. Google's version adds 100 KB of Japanese rules that every page would wait for. */
const display = localFont({ src: "./fonts/DelaGothicOne-latin.woff2", weight: "400", variable: "--font-display" });

export const metadata: Metadata = {
  title: { default: "HeatPay", template: "%s | HeatPay" },
  description: "Pays outdoor workers before a heatwave arrives, so they can afford to stay home.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
