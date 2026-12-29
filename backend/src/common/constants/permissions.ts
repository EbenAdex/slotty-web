/**
 * Granular admin permissions. Admin roles are named bundles of these; the
 * super admin implicitly holds all of them. Keep names stable: they are
 * persisted on custom roles.
 */
export enum Permission {
  DashboardRead = 'dashboard:read',
  UsersRead = 'users:read',
  UsersSuspend = 'users:suspend',
  /** Bulk export of personal data. Super admin only by default. */
  UsersExport = 'users:export',
  EventsRead = 'events:read',
  EventsModerate = 'events:moderate',
  ReportsManage = 'reports:manage',
  HostsVerify = 'hosts:verify',
  CapacityReview = 'capacity:review',
  /** Order lookup and stuck-payment reconciliation (no payout or bank data). */
  OrdersManage = 'orders:manage',
  /** Transactions, payouts and bank details. Support staff deliberately do not get this. */
  FinanceRead = 'finance:read',
  RefundsManage = 'refunds:manage',
  RefundsSecondApprove = 'refunds:second-approve',
  PayoutsManage = 'payouts:manage',
  BankDetailsApprove = 'bank-details:approve',
  FeesManage = 'fees:manage',
  SettingsManage = 'settings:manage',
  ContentManage = 'content:manage',
  RolesManage = 'roles:manage',
  AuditRead = 'audit:read',
  DataRequestsManage = 'data-requests:manage',
  /** Paystack charge-backs: view and submit evidence. */
  DisputesManage = 'disputes:manage',
  /** Complaints and contact messages. */
  SupportManage = 'support:manage',
  /** NDPA data-breach register. Super admin only by default. */
  BreachesManage = 'breaches:manage',
  /** Director codes: create, schedule, activate and pause; view attributions. */
  DirectorsManage = 'directors:manage',
}

export const ALL_PERMISSIONS: readonly Permission[] = Object.values(Permission);

export const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';

/** Built-in roles seeded at startup. Custom roles can be added by a super admin. */
export const SYSTEM_ADMIN_ROLES: Record<string, { description: string; permissions: Permission[] }> = {
  [SUPER_ADMIN_ROLE]: { description: 'Slotty owner. Full access.', permissions: [...ALL_PERMISSIONS] },
  SUPPORT: {
    description: 'Customer support. Cannot see payout or bank details.',
    permissions: [
      Permission.DashboardRead,
      Permission.UsersRead,
      Permission.EventsRead,
      Permission.ReportsManage,
      Permission.DataRequestsManage,
      Permission.OrdersManage,
      Permission.SupportManage,
    ],
  },
  FINANCE: {
    description: 'Transactions, refunds and payouts.',
    permissions: [
      Permission.DashboardRead,
      Permission.EventsRead,
      Permission.FinanceRead,
      Permission.OrdersManage,
      Permission.DisputesManage,
      Permission.RefundsManage,
      Permission.RefundsSecondApprove,
      Permission.PayoutsManage,
      Permission.BankDetailsApprove,
    ],
  },
  MODERATOR: {
    description: 'Event moderation, host verification and capacity review.',
    permissions: [
      Permission.DashboardRead,
      Permission.EventsRead,
      Permission.EventsModerate,
      Permission.ReportsManage,
      Permission.HostsVerify,
      Permission.CapacityReview,
      Permission.ContentManage,
    ],
  },
};
