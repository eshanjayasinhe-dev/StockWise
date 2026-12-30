import type { Metadata } from "next";
import Script from "next/script";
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
      <body>
        <ThemeProvider><CurrencyProvider>{children}</CurrencyProvider></ThemeProvider>
        <Script
          id="customer-chatbot-embed"
          src="https://chat-bot-chi-fawn.vercel.app/embed.js"
          data-title="AI Support Assistant"
          data-subtitle="Online • Typically replies instantly"
          data-welcome="Hi there! 👋 Welcome to our support chat. How can I help you today?"
          data-position="right"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}

