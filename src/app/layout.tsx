export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { AuthProvider } from "@/components/shared/AuthProvider";
import { ReactQueryProvider } from "@/components/shared/ReactQueryProvider";
import { Header } from "@/components/shared/Header";
import { Footer } from "@/components/shared/Footer";
import { TelemetryAndConsent } from "@/components/TelemetryAndConsent";
import { SupportChatWidget } from "@/components/shared/SupportChatWidget";
import "./globals.css";

const appUrl = process.env.NEXT_PUBLIC_APP_URL;

export const metadata: Metadata = {
  ...(appUrl ? { metadataBase: new URL(appUrl) } : {}),
  title: {
    default: "Slotty | Event Ticketing & Gate Control",
    template: "%s | Slotty",
  },
  description:
    "Discover events across Nigeria and book verified QR tickets with real-time capacity protection.",
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "Slotty | Event Ticketing & Gate Control",
    description:
      "Discover events across Nigeria and book verified QR tickets with real-time capacity protection.",
    type: "website",
    siteName: "Slotty",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('slotty_theme');var m=t==='light'?'light':'dark';var r=document.documentElement;r.classList.remove('dark','light');r.classList.add(m);r.style.colorScheme=m;}catch(e){}})();`,
          }}
        />
      </head>
      <body className="bg-[#070707] text-white antialiased min-h-screen flex flex-col justify-between">
        <ReactQueryProvider>
          <AuthProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <TelemetryAndConsent />
            <SupportChatWidget />
          </AuthProvider>
        </ReactQueryProvider>
      </body>
    </html>
  );
}