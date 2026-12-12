import { RefundPolicyType } from '../../common/enums';
import { formatLagosDate } from '../notifications/templates';

export interface RefundPolicyLike {
  type: RefundPolicyType;
  refundDeadline?: Date | null;
  refundCutoffHours?: number | null;
}

const FEES_NOTE = 'Service and payment-processing fees are non-refundable.';

/**
 * When refund requests close for this policy, or null if they never open.
 * FULL_REFUND ("REFUNDABLE") closes `refundCutoffHours` before the event
 * starts (at the start if no cutoff); UNTIL_DATE closes at the deadline but
 * never after the start.
 */
export function refundsCloseAt(policy: RefundPolicyLike | null | undefined, eventStartAt: Date): Date | null {
  if (!policy || policy.type === RefundPolicyType.NoRefunds) return null;
  if (policy.type === RefundPolicyType.UntilDate) {
    if (!policy.refundDeadline) return null;
    return policy.refundDeadline < eventStartAt ? policy.refundDeadline : eventStartAt;
  }
  return new Date(eventStartAt.getTime() - Math.max(0, policy.refundCutoffHours ?? 0) * 3600_000);
}

export function describeRefundPolicy(policy: RefundPolicyLike | null | undefined): {
  type: RefundPolicyType;
  refundable: boolean;
  refundDeadline: Date | null;
  refundCutoffHours: number | null;
  summary: string;
} {
  const p = policy ?? { type: RefundPolicyType.NoRefunds };
  const cutoff = p.type === RefundPolicyType.FullRefund ? (p.refundCutoffHours ?? null) : null;
  const summary =
    p.type === RefundPolicyType.NoRefunds
      ? 'No refunds'
      : p.type === RefundPolicyType.FullRefund
        ? `${cutoff ? `Refundable until ${cutoff} hours before the event starts` : 'Refundable until the event starts'}. ${FEES_NOTE}`
        : `Refundable until ${formatLagosDate(p.refundDeadline)}. ${FEES_NOTE}`;
  return { type: p.type, refundable: p.type !== RefundPolicyType.NoRefunds, refundDeadline: p.refundDeadline ?? null, refundCutoffHours: cutoff, summary };
}
