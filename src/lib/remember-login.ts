const STORAGE_KEY = "slotty_last_identifier";

export function getRememberedIdentifier(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveRememberedIdentifier(identifier: string): void {
  if (typeof window === "undefined") return;
  const trimmed = identifier.trim();
  try {
    if (trimmed) {
      window.localStorage.setItem(STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing / quota limits)
  }
}

export function clearRememberedIdentifier(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}