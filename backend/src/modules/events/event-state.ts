import { EventStatus } from '../../common/enums';

/**
 * Allowed event status transitions. Every transition is applied with a
 * compare-and-set on the current status, so concurrent actions (e.g. an
 * admin suspending while a host publishes) cannot interleave incorrectly.
 */
export const EVENT_TRANSITIONS: Record<EventStatus, readonly EventStatus[]> = {
  [EventStatus.Draft]: [EventStatus.PendingReview, EventStatus.Published, EventStatus.Cancelled],
  [EventStatus.PendingReview]: [EventStatus.Published, EventStatus.Draft, EventStatus.Cancelled, EventStatus.Suspended],
  [EventStatus.Published]: [EventStatus.SoldOut, EventStatus.Ended, EventStatus.Cancelled, EventStatus.Suspended, EventStatus.Draft],
  [EventStatus.SoldOut]: [EventStatus.Published, EventStatus.Ended, EventStatus.Cancelled, EventStatus.Suspended],
  [EventStatus.Suspended]: [EventStatus.Published, EventStatus.Cancelled],
  [EventStatus.Ended]: [],
  [EventStatus.Cancelled]: [],
};

export function canTransition(from: EventStatus, to: EventStatus): boolean {
  return EVENT_TRANSITIONS[from].includes(to);
}
