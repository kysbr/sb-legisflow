import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { t } from "@/lib/i18n";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: `${t.org.body} of Del Gallego — ${t.org.system}`,
    template: `%s · ${t.org.system}`,
  },
  description: t.public.tagline,
};

export const viewport: Viewport = {
  themeColor: "#1d3f8f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-highlight focus:px-3 focus:py-2 focus:text-highlight-foreground"
        >
          {t.common.skipToContent}
        </a>
        {children}
      </body>
    </html>
  );
}
