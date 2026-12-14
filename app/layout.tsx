import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "X1 Kashmir — Live trip tracking",
  description:
    "Explore the architecture, workload model, and failure modes behind a real-time ride and delivery tracking system.",
  applicationName: "X1 Kashmir",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "X1 Kashmir — Live trip tracking",
    description:
      "A systems design lab for location streams, freshness, backpressure, and capacity planning.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#111111" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className={`${GeistSans.variable} ${GeistMono.variable}`}><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
