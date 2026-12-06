export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { AuthProvider } from "@/components/shared/AuthProvider";
import { ReactQueryProvider } from "@/components/shared/ReactQueryProvider";
import { MSWProvider } from "@/components/shared/MSWProvider";
import { Header } from "@/components/shared/Header";
import { Footer } from "@/components/shared/Footer";

import { NDPACookieBanner } from "@/components/shared/NDPACookieBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Slotty | Event Ticketing & Gate Control",
  description: "Capacity-controlled event discovery and ticketing platform.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-white antialiased min-h-screen flex flex-col justify-between">
        <MSWProvider>
          <ReactQueryProvider>
            <AuthProvider>
             
              <Header />
              <main className="flex-1">{children}</main>
              <Footer />
              <NDPACookieBanner />
            </AuthProvider>
          </ReactQueryProvider>
        </MSWProvider>
      </body>
    </html>
  );
}