import { parsePhoneNumberFromString, CountryCode } from 'libphonenumber-js';

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'NG';

/**
 * Canonical email used for identity matching and the unique index.
 * Only case and surrounding whitespace are normalised. Provider-specific
 * rules (e.g. Gmail dots) are intentionally NOT applied: merging addresses
 * the user did not consider equivalent could attach orders to the wrong person.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Canonical E.164 phone (e.g. +2348031234567). Local Nigerian formats such as
 * 08031234567 are accepted. Returns null for numbers that are not valid.
 */
export function normalizePhone(phone: string, defaultCountry: CountryCode = DEFAULT_PHONE_COUNTRY): string | null {
  const parsed = parsePhoneNumberFromString(phone.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export function isEmailIdentifier(identifier: string): boolean {
  return identifier.includes('@');
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  return phone.length > 6 ? `${phone.slice(0, 4)}****${phone.slice(-3)}` : '***';
}
