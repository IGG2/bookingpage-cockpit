import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Cockpit · bookingpage.sr", description: "Dagelijks overzicht van bookingpage.sr" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
