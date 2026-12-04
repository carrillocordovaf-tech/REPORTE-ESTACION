import type { Metadata, Viewport } from "next";
import { BottomNav } from "@/components/bottom-nav";
import { PwaRegister } from "@/components/pwa-register";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { SiteHeader } from "@/components/site-header";
import { APP_DISCLAIMER } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Reporte Estación | Congestión de la Línea 1 en tiempo real",
    template: "%s | Reporte Estación",
  },
  description:
    "Plataforma colaborativa independiente para consultar y reportar colas, congestión y tiempos de espera en las estaciones de la Línea 1 del Metro de Lima.",
  applicationName: "Reporte Estación",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  openGraph: {
    title: "Reporte Estación",
    description: "Congestión de la Línea 1 reportada por pasajeros, en tiempo real.",
    locale: "es_PE",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#16a34a" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1f33" },
  ],
};

const themeScript = `
try {
  var saved = localStorage.getItem('reporte-estacion-theme');
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', dark);
} catch (e) {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-PE" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className="pb-20 md:pb-0">
        <SiteHeader />
        <RealtimeRefresher />
        <PwaRegister />
        <main id="contenido">{children}</main>
        <BottomNav />
        <footer className="border-t border-slate-200 px-4 py-8 pb-24 text-center text-xs text-slate-500 md:pb-8 dark:border-white/10 dark:text-slate-400">
          <p>{APP_DISCLAIMER}</p>
          <p className="mt-2">
            26 estaciones operativas · Hecho con <span aria-label="FACC">FACC</span> para los pasajeros.
          </p>
        </footer>
      </body>
    </html>
  );
}
