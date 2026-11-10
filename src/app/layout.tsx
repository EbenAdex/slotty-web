export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { AuthProvider } from "@/components/shared/AuthProvider";
import { ReactQueryProvider } from "@/components/shared/ReactQueryProvider";
import { MSWProvider } from "@/components/shared/MSWProvider";
import { ClientOnly } from "@/components/shared/ClientOnly";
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
      <body className="bg-slate-950 text-white antialiased">
        <ClientOnly>
          <MSWProvider>
            <ReactQueryProvider>
              <AuthProvider>{children}</AuthProvider>
            </ReactQueryProvider>
          </MSWProvider>
        </ClientOnly>
      </body>
    </html>
  );
}