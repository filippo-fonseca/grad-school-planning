import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin", "latin-ext"] });
const heading = Bricolage_Grotesque({ variable: "--font-heading", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://gradfolio.app"),
  title: { default: "Gradfolio: your grad school applications on one page", template: "%s | Gradfolio" },
  icons: "/icon.svg",
  openGraph: { siteName: "Gradfolio", type: "website" },
  description: "A free, private page for your research, your target labs and every deadline.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
