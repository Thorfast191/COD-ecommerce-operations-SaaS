import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bhorosa — COD Operations",
  description: "Order verification, courier tracking, and fraud/return risk scoring for COD merchants",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
