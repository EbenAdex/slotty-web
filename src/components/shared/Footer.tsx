"use client";

import { useEffect, useState } from "react";

export function Footer() {
  const [currentYear, setCurrentYear] = useState<number>(2026);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setCurrentYear(new Date().getFullYear());
    });
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <footer className="border-t bg-white py-6 text-center text-xs text-slate-500">
      © {currentYear} Slotty Africa Limited. All rights reserved.
    </footer>
  );
}