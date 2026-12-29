import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { CurrencyProvider } from "@/components/currency-provider";

export const metadata: Metadata = {
  title: "StockWise | Smart Inventory Management",
  description: "Inventory, sales and demand insights for your business.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body><ThemeProvider><CurrencyProvider>{children}</CurrencyProvider></ThemeProvider></body>
    </html>
  );
}

