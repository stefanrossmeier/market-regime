import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Market Regime Observatory",
  description:
    "Six daily market regimes from S&P 500 trend and VIX / realized volatility.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
