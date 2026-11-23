/**
 * Bank account names in Nigeria are usually "SURNAME FIRSTNAME OTHERNAMES"
 * in capitals, while people type names in any order. Two names match when
 * every token of the shorter one appears in the longer one (order and case
 * ignored, punctuation stripped), and at least two tokens are compared.
 * Admins see the result and the raw names before approving.
 */
export function namesMatch(a: string, b: string): boolean {
  const tokens = (s: string): string[] =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z\s-]/g, ' ')
      .split(/[\s-]+/)
      .filter((t) => t.length > 1);
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length < 2 || tb.length < 2) return false;
  const [shorter, longer] = ta.length <= tb.length ? [ta, new Set(tb)] : [tb, new Set(ta)];
  return shorter.every((t) => longer.has(t));
}
