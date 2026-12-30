export type StaffRole = "SUPER_ADMIN" | "FINANCE" | "SUPPORT" | "MODERATOR";

export type AdminSectionId =
  | "overview"
  | "hosts"
  | "director-codes"
  | "events"
  | "capacity"
  | "users"
  | "orders"
  | "payouts"
  | "fees"
  | "privacy"
  | "support"
  | "audit"
  | "security";

export interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  href: string;
  badgeCount?: number;
  allowedRoles: StaffRole[];
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorEmail: string;
  actorRole: StaffRole;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  beforeValue?: string;
  afterValue?: string;
  note?: string;
  createdAt: string;
}

export interface PendingTodoItem {
  id: string;
  category: "HOST" | "EVENT" | "CAPACITY" | "REFUND" | "REPORT" | "PRIVACY";
  title: string;
  subtitle: string;
  urgency?: string;
  href: string;
  approvePath?: string;
  approveBody?: Record<string, unknown>;
  rejectPath?: string;
  rejectBody?: Record<string, unknown>;
  raw: unknown;
}

export const ROLE_PERMISSIONS: Record<StaffRole, AdminSectionId[]> = {
  SUPER_ADMIN: [
    "overview",
    "hosts",
    "director-codes",
    "events",
    "capacity",
    "users",
    "orders",
    "payouts",
    "fees",
    "privacy",
    "support",
    "audit",
    "security",
  ],
  FINANCE: ["overview", "orders", "payouts", "fees", "audit"],
  SUPPORT: ["overview", "users", "orders", "privacy", "support", "audit"],
  MODERATOR: ["overview", "hosts", "events", "capacity", "support", "audit"],
};

export function maskEmail(email?: string | null): string {
  if (!email) return "—";
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(3, local.length - 2))}@${domain}`;
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return "—";
  const digits = phone.replace(/\s+/g, "");
  if (digits.length <= 6) return "••••••";
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

export function getSlaCountdown(
  createdAt: string | undefined,
  targetHours: number
): { label: string; isUrgent: boolean; isOverdue: boolean } {
  if (!createdAt) {
    return { label: `${targetHours}h SLA`, isUrgent: false, isOverdue: false };
  }
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) {
    return { label: `${targetHours}h SLA`, isUrgent: false, isOverdue: false };
  }
  const deadlineMs = createdMs + targetHours * 3600 * 1000;
  const remainingHours = Math.round((deadlineMs - Date.now()) / (3600 * 1000));
  if (remainingHours < 0) {
    return {
      label: `Overdue by ${Math.abs(remainingHours)}h`,
      isUrgent: true,
      isOverdue: true,
    };
  }
  if (remainingHours <= 24) {
    return {
      label: `${remainingHours}h left`,
      isUrgent: true,
      isOverdue: false,
    };
  }
  const days = Math.ceil(remainingHours / 24);
  return {
    label: `${days}d left`,
    isUrgent: days <= 2,
    isOverdue: false,
  };
}