import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { GeistPixelSquare } from "geist/font/pixel/square";
import { ReferencesProvider } from "@/components/references-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "World Material Library — Design Reference Capture",
  description:
    "Capture design references, extract elements, and copy generative prompts.",
};

/** Phones tint their browser bars to match the page. */
export const viewport: Viewport = {
  themeColor: "#f4f4f4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browser extensions add attributes to <html> and <body> before React
    // loads (e.g. data-processed-…). This ignores attribute differences on
    // these two elements only; mismatches inside the page are still reported.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} ${GeistPixelSquare.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className={`${GeistSans.className} flex min-h-full flex-col bg-[#f4f4f4] text-black`}
      >
        <ReferencesProvider>{children}</ReferencesProvider>
      </body>
    </html>
  );
}
