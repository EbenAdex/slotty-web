import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContextStore {
  correlationId: string;
  ip?: string;
  userAgent?: string;
  userId?: string;
}

/**
 * Per-request context propagated through async calls. Used for correlation
 * IDs in logs and to stamp IP / user agent onto audit log entries without
 * threading the request object through every service.
 */
export const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

export const RequestContext = {
  get(): RequestContextStore | undefined {
    return requestContextStorage.getStore();
  },
  correlationId(): string | undefined {
    return requestContextStorage.getStore()?.correlationId;
  },
  setUserId(userId: string): void {
    const store = requestContextStorage.getStore();
    if (store) store.userId = userId;
  },
};
