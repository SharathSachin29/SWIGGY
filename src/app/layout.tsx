import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Swiggy Unlisted — Regional Demand to Kitchen Supply",
  description:
    "Swiggy Food for Thought 2.0 prototype: discover missing regional dishes, aggregate campus demand, unlock viable restaurant batches, and graduate winners to permanent menus.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased bg-canvas text-ink">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
