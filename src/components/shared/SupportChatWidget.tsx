"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquare, X } from "lucide-react";
import { SupportChatBox } from "@/components/shared/SupportChatBox";

export function SupportChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/scanner") ||
    pathname === "/contact"
  ) {
    return null;
  }

  return (
    <>
      {open && (
        <div className="fixed bottom-20 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[min(560px,calc(100vh-7rem))] shadow-2xl shadow-black/70">
          <SupportChatBox mode="widget" onClose={() => setOpen(false)} />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close support chat" : "Chat with Slotty Admin"}
        className="fixed bottom-5 right-4 z-50 inline-flex items-center gap-2 rounded-full bg-[#9ee04a] px-4 py-3 text-xs font-extrabold text-black shadow-lg shadow-black/50 hover:opacity-95 transition"
      >
        {open ? (
          <X className="h-4 w-4" />
        ) : (
          <>
            <MessageSquare className="h-4 w-4" />
            <span className="hidden sm:inline">Support Chat</span>
          </>
        )}
      </button>
    </>
  );
}