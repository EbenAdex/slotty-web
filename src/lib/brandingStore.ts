export interface HostBranding {
  id: string;
  subdomain: string; // e.g. "detty-live.slotty.africa"
  customDomain?: string; // e.g. "tickets.dettydecember.com"
  primaryColor: string; // Hex color string (default: #059669)
  secondaryColor: string;
  customLogoUrl: string;
  customReceiptHeader: string;
  customReceiptFooter: string;
  enableWhiteLabelReceipts: boolean;
  supportEmail: string;
  updatedAt: string;
}

let MOCK_BRANDING: HostBranding = {
  id: "brand-slotty-live",
  subdomain: "slotty-live.slotty.africa",
  customDomain: "tickets.slottyliveevents.com",
  primaryColor: "#059669",
  secondaryColor: "#0f172a",
  customLogoUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80",
  customReceiptHeader: "Slotty Live Events — Official Ticket Pass & Invoice",
  customReceiptFooter: "Thank you for joining Slotty Live Events. For VIP table reservations, email vip@slottylive.com.",
  enableWhiteLabelReceipts: true,
  supportEmail: "support@slottylive.com",
  updatedAt: new Date().toISOString(),
};

declare global {
  var __SLOTTY_BRANDING__: HostBranding | undefined;
}

if (!globalThis.__SLOTTY_BRANDING__) {
  globalThis.__SLOTTY_BRANDING__ = MOCK_BRANDING;
}

export function getHostBranding(): HostBranding {
  return globalThis.__SLOTTY_BRANDING__!;
}

export function updateHostBranding(updated: Partial<HostBranding>): HostBranding {
  globalThis.__SLOTTY_BRANDING__ = {
    ...globalThis.__SLOTTY_BRANDING__!,
    ...updated,
    updatedAt: new Date().toISOString(),
  };
  return globalThis.__SLOTTY_BRANDING__;
}