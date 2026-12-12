import { FeeBearer } from '../enums';
import { decryptSecret, encryptSecret, safeEqual } from './crypto.util';
import { parseDurationSeconds } from './duration.util';
import { normalizeEmail, normalizePhone } from './identity.util';
import { csvCell, startOfDayInLagos, toCsv } from './misc.util';
import { calculateOrderFees, estimatePaystackFeeMinor, grossUpPaystackFeeMinor } from './money.util';
import { generateTotp, generateTotpSecret, matchTotpStep, verifyTotp } from './totp.util';

describe('calculateOrderFees', () => {
  const rule = { percentBps: 350, flatMinorPerPaidTicket: 10_000, flatMinorPerFreeTicket: 0, buyerPaysProcessingFee: false };

  it('adds percentage + flat per paid ticket on top of the price when the buyer pays', () => {
    const r = calculateOrderFees([{ unitPriceMinor: 500_000, quantity: 2 }], rule, FeeBearer.Buyer);
    expect(r).toEqual({ subtotalMinor: 1_000_000, feeMinor: 35_000 + 20_000, processingFeeMinor: 0, totalMinor: 1_055_000, hostNetMinor: 1_000_000, feeBearer: FeeBearer.Buyer });
  });

  it('deducts the fee from the host when the host absorbs it', () => {
    const r = calculateOrderFees([{ unitPriceMinor: 500_000, quantity: 2 }], rule, FeeBearer.Host);
    expect(r.totalMinor).toBe(1_000_000);
    expect(r.hostNetMinor).toBe(1_000_000 - 55_000);
  });

  it('charges nothing for free tickets by default', () => {
    expect(calculateOrderFees([{ unitPriceMinor: 0, quantity: 5 }], rule, FeeBearer.Buyer)).toMatchObject({ feeMinor: 0, totalMinor: 0 });
  });

  it('charges the configured flat fee for free tickets when set', () => {
    const r = calculateOrderFees([{ unitPriceMinor: 0, quantity: 3 }], { ...rule, flatMinorPerFreeTicket: 2_000 }, FeeBearer.Buyer);
    expect(r).toMatchObject({ feeMinor: 6_000, totalMinor: 6_000 });
  });

  it('only applies the percentage to paid lines in mixed orders', () => {
    const r = calculateOrderFees(
      [
        { unitPriceMinor: 100_000, quantity: 1 },
        { unitPriceMinor: 0, quantity: 4 },
      ],
      rule,
      FeeBearer.Buyer,
    );
    expect(r.feeMinor).toBe(3_500 + 10_000);
  });

  it('refuses fractional amounts', () => {
    expect(() => calculateOrderFees([{ unitPriceMinor: 10.5, quantity: 1 }], rule, FeeBearer.Buyer)).toThrow();
  });

  it('default model: 5% from the host, buyer pays the Paystack fee on top', () => {
    const r = calculateOrderFees([{ unitPriceMinor: 10_000_000, quantity: 1 }], { percentBps: 500, flatMinorPerPaidTicket: 0, flatMinorPerFreeTicket: 0, buyerPaysProcessingFee: true }, FeeBearer.Host);
    // ₦100,000 ticket: buyer pays ₦101,624.37; Paystack takes ₦1,624.37; Slotty ₦5,000; host ₦95,000.
    expect(r).toMatchObject({ subtotalMinor: 10_000_000, feeMinor: 500_000, processingFeeMinor: 162_437, totalMinor: 10_162_437, hostNetMinor: 9_500_000 });
    expect(r.totalMinor - estimatePaystackFeeMinor(r.totalMinor)).toBeGreaterThanOrEqual(10_000_000);
  });
});

describe('grossUpPaystackFeeMinor', () => {
  it('is the smallest top-up that leaves the amount after the Paystack local card fee', () => {
    for (const amount of [100, 50_000, 240_000, 246_000, 250_000, 500_000, 1_000_000, 12_000_000, 50_000_000]) {
      const fee = grossUpPaystackFeeMinor(amount);
      expect(amount + fee - estimatePaystackFeeMinor(amount + fee)).toBeGreaterThanOrEqual(amount);
      expect(amount + fee - 1 - estimatePaystackFeeMinor(amount + fee - 1)).toBeLessThan(amount);
    }
    // Capped at ₦2,000 for large amounts.
    expect(grossUpPaystackFeeMinor(50_000_000)).toBe(200_000);
    expect(grossUpPaystackFeeMinor(0)).toBe(0);
  });
});

describe('TOTP', () => {
  it('matches RFC 6238 test vector (SHA-1, 59s)', () => {
    // Secret "12345678901234567890" in base32.
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(generateTotp(secret, 59_000)).toBe('287082');
    expect(generateTotp(secret, 1_111_111_109_000)).toBe('081804');
  });

  it('accepts adjacent steps, rejects others and reports the matched step', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, generateTotp(secret, now - 30_000), now)).toBe(true);
    expect(verifyTotp(secret, generateTotp(secret, now - 120_000), now)).toBe(false);
    expect(matchTotpStep(secret, generateTotp(secret, now), now)).toBe(Math.floor(now / 30_000));
    expect(verifyTotp(secret, 'abcdef', now)).toBe(false);
  });
});

describe('identity normalisation', () => {
  it('lower-cases and trims emails without provider-specific rewriting', () => {
    expect(normalizeEmail('  Ada.Obi@Gmail.COM ')).toBe('ada.obi@gmail.com');
  });

  it('normalises Nigerian numbers to E.164', () => {
    expect(normalizePhone('08031234567')).toBe('+2348031234567');
    expect(normalizePhone('+234 803 123 4567')).toBe('+2348031234567');
    expect(normalizePhone('2348031234567')).toBe('+2348031234567');
    expect(normalizePhone('12345')).toBeNull();
  });
});

describe('crypto helpers', () => {
  const key = Buffer.alloc(32, 9);

  it('round-trips AES-256-GCM and detects tampering', () => {
    const enc = encryptSecret('0123456789', key);
    expect(enc).not.toContain('0123456789');
    expect(decryptSecret(enc, key)).toBe('0123456789');
    const [iv, tag, ct] = enc.split('.');
    const flipped = `${iv}.${tag}.${ct.slice(0, -2)}${ct.at(-2) === 'A' ? 'B' : 'A'}${ct.slice(-1)}`;
    expect(() => decryptSecret(flipped, key)).toThrow();
    expect(() => decryptSecret(enc, Buffer.alloc(32, 1))).toThrow();
  });

  it('compares in constant time and handles different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('CSV export safety', () => {
  it('neutralises spreadsheet formula injection', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('+2348031234567')).toBe("'+2348031234567");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('quotes commas, quotes and newlines', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'he said "hi"\nbye']])).toBe('a,b\r\n"x,y","he said ""hi""\nbye"');
  });
});

describe('misc', () => {
  it('parses durations', () => {
    expect(parseDurationSeconds('15m')).toBe(900);
    expect(parseDurationSeconds('30d')).toBe(2_592_000);
    expect(parseDurationSeconds('45')).toBe(45);
    expect(() => parseDurationSeconds('soon')).toThrow();
  });

  it('computes the start of the day in Africa/Lagos (UTC+1)', () => {
    // 23:30 UTC on Jan 1 is already 00:30 Jan 2 in Lagos.
    expect(startOfDayInLagos(new Date('2026-01-01T23:30:00Z')).toISOString()).toBe('2026-01-01T23:00:00.000Z');
    expect(startOfDayInLagos(new Date('2026-01-01T10:00:00Z')).toISOString()).toBe('2025-12-31T23:00:00.000Z');
  });
});
