import type { Metadata, Viewport } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { t } from "@/lib/i18n";
import "./globals.css";

// Two families only: Source Serif 4 for headings and reading text, Public Sans
// (made for government sites) for the interface, numbers and record IDs.
const serif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
});

const sans = Public_Sans({
  variable: "--font-public-sans",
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
      className={`${serif.variable} ${sans.variable} h-full antialiased`}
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
