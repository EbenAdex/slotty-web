"use client";

import { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";

interface ReservationTimerProps {
  expiresAt: string;
  onExpire: () => void;
}

export function ReservationTimer({ expiresAt, onExpire }: ReservationTimerProps) {
  const [timeLeft, setTimeLeft] = useState<number>(600); // 10 mins in seconds

  useEffect(() => {
    const calculateTimeLeft = () => {
      const diff = Math.floor((new Date(expiresAt).getTime() - new Date().getTime()) / 1000);
      if (diff <= 0) {
        setTimeLeft(0);
        onExpire();
      } else {
        setTimeLeft(diff);
      }
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpire]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const isExpiringSoon = timeLeft < 120; // Less than 2 minutes

  if (timeLeft === 0) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 text-red-600 flex-shrink-0" />
        <span>Reservation hold expired. Please reselect your tickets.</span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border p-3.5 flex items-center justify-between text-xs transition-colors ${
        isExpiringSoon
          ? "bg-amber-50 border-amber-200 text-amber-800"
          : "bg-emerald-50 border-emerald-200 text-emerald-800"
      }`}
    >
      <div className="flex items-center gap-2 font-medium">
        <Clock className="h-4 w-4 flex-shrink-0" />
        <span>Tickets held for you</span>
      </div>
      <div className="font-mono font-bold text-sm">
        {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
      </div>
    </div>
  );
}