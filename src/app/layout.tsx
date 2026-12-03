import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";

import "./globals.css";

// Fallback for non-Apple devices; the theme prefers the system font.
const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AI Autocomplete + OpenUI starter",
  description:
    "A chat box where AI Autocomplete asks the questions and a model designs each picker with OpenUI.",
};

// OpenUI's renderer auto-mounts its Inspect devtools widget in development; setting its
// auto-mount flag before any bundle runs keeps the demo unbranded.
const disableDevtools = `globalThis[Symbol.for("openui.devtools.autoMount")] = true;`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Script id="disable-openui-devtools" strategy="beforeInteractive">
          {disableDevtools}
        </Script>
        {children}
      </body>
    </html>
  );
}
