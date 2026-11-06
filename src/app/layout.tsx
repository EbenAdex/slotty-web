import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/shared/Header";
import { Footer } from "@/components/shared/Footer";
import { ReactQueryProvider } from "@/components/shared/ReactQueryProvider";
import { MSWProvider } from "@/components/shared/MSWProvider";
import { AuthProvider } from "@/components/shared/AuthProvider";
import { NDPACookieBanner } from "@/components/shared/NDPACookieBanner";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Slotty - Discover & Book Events in Nigeria",
  description: "Self-service event ticketing platform for African event organizers and attendees.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen flex flex-col bg-slate-50 text-slate-900`}>
        <MSWProvider>
          <ReactQueryProvider>
            <AuthProvider>
              <Header />
              <main className="flex-1 container mx-auto px-4 py-6">{children}</main>
              <Footer />
              <NDPACookieBanner />
            </AuthProvider>
          </ReactQueryProvider>
        </MSWProvider>
      </body>
    </html>
  );
}