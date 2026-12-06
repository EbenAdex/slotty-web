import { toQueueJobId } from './job-scheduler';

describe('toQueueJobId (BullMQ custom id rules)', () => {
  it('never contains ":" and is never a plain integer', () => {
    expect(toQueueJobId('notification:665f1c2a9b1e8a0012345678')).toBe('notification_665f1c2a9b1e8a0012345678');
    expect(toQueueJobId('refund:abc:retry:123')).toBe('refund_abc_retry_123');
    expect(toQueueJobId('12345')).toBe('id_12345');
    for (const id of ['expire:x', 'payout:y', 'a:b:c', '7']) {
      const safe = toQueueJobId(id);
      expect(safe).not.toContain(':');
      expect(/^\d+$/.test(safe)).toBe(false);
    }
  });

  it('is deterministic, so duplicate enqueues still de-duplicate', () => {
    expect(toQueueJobId('expire:abc')).toBe(toQueueJobId('expire:abc'));
  });
});
