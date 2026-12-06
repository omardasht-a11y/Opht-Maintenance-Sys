import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import { ServiceWorkerRegistration } from "@/components/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: "Opht Maintenance Pro",
  description:
    "Clinical engineering and maintenance management for ophthalmic medical devices",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Opht Maint", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B2545",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('opht-theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}var d=localStorage.getItem('opht-dir');if(d==='rtl'||d==='ltr'){document.documentElement.dir=d;}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-[100dvh] bg-[var(--bg-canvas)] font-sans text-[var(--ink)] antialiased selection:bg-[#CCFBF1] selection:text-[#0B2545]">
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
