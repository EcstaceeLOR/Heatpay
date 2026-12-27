import type { Metadata } from "next";
import { Albert_Sans, Dela_Gothic_One } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const text = Albert_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-text" });
const display = Dela_Gothic_One({ subsets: ["latin"], weight: "400", variable: "--font-display" });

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
