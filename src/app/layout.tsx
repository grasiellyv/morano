import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { DM_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// UI/corpo: Figtree (itens, legendas, badges, botões, inputs, navegação).
const figtree = localFont({
  src: [
    { path: "../../public/fonts/figtree-400.ttf", weight: "400", style: "normal" },
    { path: "../../public/fonts/figtree-500.ttf", weight: "500", style: "normal" },
    { path: "../../public/fonts/figtree-600.ttf", weight: "600", style: "normal" },
    { path: "../../public/fonts/figtree-600.ttf", weight: "650", style: "normal" },
    { path: "../../public/fonts/figtree-700.ttf", weight: "700", style: "normal" },
    { path: "../../public/fonts/figtree-700.ttf", weight: "750", style: "normal" },
    { path: "../../public/fonts/figtree-800.ttf", weight: "800", style: "normal" },
  ],
  variable: "--font-ui",
  display: "swap",
});

// Display: Bricolage Grotesque (títulos e números de destaque).
const bricolage = localFont({
  src: [
    { path: "../../public/fonts/bricolage-500.ttf", weight: "400 500", style: "normal" },
    { path: "../../public/fonts/bricolage-600.ttf", weight: "600", style: "normal" },
    { path: "../../public/fonts/bricolage-700.ttf", weight: "700 800", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
});

// Serif de apoio: Instrument Serif.
const instrumentSerif = localFont({
  src: [{ path: "../../public/fonts/instrument-400.ttf", weight: "400", style: "normal" }],
  variable: "--font-serif",
  display: "swap",
});

// Mono: DM Mono, via Google Fonts (sem arquivo local no repo).
const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "MORANO", template: "%s · MORANO" },
  description: "Sua casa. Sob controle.",
  applicationName: "MORANO",
};

export const viewport: Viewport = {
  themeColor: "#FBF0E4",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${figtree.variable} ${bricolage.variable} ${instrumentSerif.variable} ${dmMono.variable}`}
    >
      <body className="text-foreground font-sans antialiased">
        {children}
        <Toaster position="bottom-center" offset={{ bottom: 92 }} mobileOffset={{ bottom: 92 }} theme="light" />
      </body>
    </html>
  );
}
