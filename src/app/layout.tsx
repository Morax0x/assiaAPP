import type { Metadata, Viewport } from "next";
import { Almarai, Cairo, IBM_Plex_Sans_Arabic, Montserrat, Noto_Kufi_Arabic, Readex_Pro, Tajawal } from "next/font/google";
import { Toaster } from "sonner";
import { SwRegister } from "@/components/layout/sw-register";
import { ErrorReporter } from "@/components/layout/error-reporter";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-plex",
  display: "swap",
  preload: false,
});

// the other fonts are only downloaded on a device that picks them (no preload)
const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", display: "swap", preload: false });
const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["300", "400", "500", "700", "800"], variable: "--font-tajawal", display: "swap", preload: false });
// stands in for Garet (the invoice number / heading face) until its own licensed files are added
const sheetNum = Montserrat({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-sheet-num", display: "swap", preload: false });
const almarai = Almarai({ subsets: ["arabic", "latin"], weight: ["300", "400", "700", "800"], variable: "--font-almarai", display: "swap" });
const readex = Readex_Pro({ subsets: ["arabic", "latin"], variable: "--font-readex", display: "swap", preload: false });
const kufi = Noto_Kufi_Arabic({ subsets: ["arabic"], variable: "--font-kufi", display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "")),
  title: { default: "آسيا لخدمات رجال الأعمال", template: "%s | آسيا" },
  description: "إدارة المكتب من مكان واحد.",
  openGraph: {
    type: "website", locale: "ar_AE", siteName: "آسيا لخدمات رجال الأعمال",
    title: "آسيا لخدمات رجال الأعمال",
    description: "إدارة المكتب من مكان واحد.",
    images: [{ url: "/logo.png", width: 600, height: 625, alt: "آسيا" }],
  },
  applicationName: "آسيا",
  icons: {
    icon: [
      { url: "/icons/48?v=2", sizes: "48x48", type: "image/png" },
      { url: "/icons/192?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icons/512?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/icons/48?v=2", type: "image/png" }],
    apple: [{ url: "/icons/180?maskable=1&v=2", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "آسيا", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0a1c37",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1, // stops the phone from zooming into a field when it is tapped (that zoom pushed the page off-screen)
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${plex.variable} ${cairo.variable} ${tajawal.variable} ${almarai.variable} ${readex.variable} ${kufi.variable} ${sheetNum.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('theme')||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var h=document.documentElement;h.dataset.theme=d?'dark':'light';h.dataset.fs=localStorage.getItem('fs')||'md';h.dataset.font=localStorage.getItem('font')||'almarai'}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        <Toaster position="top-center" dir="rtl" offset="calc(env(safe-area-inset-top, 0px) + 12px)" toastOptions={{ classNames: { toast: "!bg-surface !text-ink !border-line !font-sans !text-[15px] !rounded-xl !shadow-[var(--shadow-pop)]" } }} />
        <SwRegister />
        <ErrorReporter />
      </body>
    </html>
  );
}
