"use client"

import { Suspense } from "react";
import DashboardContent from "./DashboardContent";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-12 text-center font-mono text-xs text-slate-400">
          Loading dashboard session...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}