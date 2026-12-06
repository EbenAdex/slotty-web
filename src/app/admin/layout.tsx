"use client";

import React from "react";
import { AdminConsoleProvider } from "@/components/admin/AdminContext";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminConsoleProvider>
      <AdminShell>{children}</AdminShell>
    </AdminConsoleProvider>
  );
}