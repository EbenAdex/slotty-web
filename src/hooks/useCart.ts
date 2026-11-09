"use client";

import { useState } from "react";
import { TicketTier } from "@/types";
import { calculateServiceFee } from "@/lib/constants/pricing";

export interface CartItem {
  tier: TicketTier;
  quantity: number;
}

export function useCart(ticketTiers: TicketTier[]) {
  const [items, setItems] = useState<Record<string, number>>({});

  const updateQuantity = (tier: TicketTier, delta: number) => {
    const currentQty = items[tier.id] || 0;
   const capacity = tier.capacity ?? tier.totalQuantity;
const maxPerOrder = tier.maxPerOrder ?? 10;
const remainingInTier = capacity - tier.soldCount;
const maxAllowed = Math.min(maxPerOrder, remainingInTier);

    const newQty = Math.max(0, Math.min(maxAllowed, currentQty + delta));

    setItems((prev) => ({
      ...prev,
      [tier.id]: newQty,
    }));
  };

  const selectedItems: CartItem[] = ticketTiers
    .filter((tier) => (items[tier.id] || 0) > 0)
    .map((tier) => ({
      tier,
      quantity: items[tier.id],
    }));

  const totalTicketCount = selectedItems.reduce((acc, item) => acc + item.quantity, 0);

  const subtotal = selectedItems.reduce(
    (acc, item) => acc + item.quantity * item.tier.price,
    0
  );

  const serviceFee = calculateServiceFee(subtotal, totalTicketCount);
  const totalAmount = subtotal + serviceFee;

  return {
    items,
    selectedItems,
    totalTicketCount,
    subtotal,
    serviceFee,
    totalAmount,
    updateQuantity,
  };
}