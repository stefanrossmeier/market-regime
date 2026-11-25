import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Market Regime Observatory",
  description:
    "Explainable market conditions, causal monthly features and visible regime transitions.",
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
