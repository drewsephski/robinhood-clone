// All wire values are checked integers. Products and ratios stay exact even when
// intermediate values exceed the safe JSON integer range.
export const SCALE = 100_000_000;
export const MICRO = 1_000_000;
export function safe(n: number | bigint) {
  const value = Number(n);
  if (!Number.isSafeInteger(value)) throw new RangeError('Amount exceeds precision limit');
  return value;
}

export function parseDecimal(input: string, places: number) {
  const value = input.trim();
  if (value.length > 24 || !/^\d*\.?\d*$/.test(value)) return 0;
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > places) return 0;
  const n = Number((whole || '0') + fraction.padEnd(places, '0'));
  return Number.isSafeInteger(n) ? n : 0;
}

export function ratio(a: number, b: number, divisor: number, floor = false) {
  const d = BigInt(safe(divisor));
  return safe((BigInt(safe(a)) * BigInt(safe(b)) + (floor ? 0n : d / 2n)) / d);
}

export const factor = SCALE * (MICRO / 100);
export const valueOf = (units: number, price: number) => ratio(units, price, factor);
export const unitsFor = (amount: number, price: number) => ratio(amount, factor, price, true);
export const micros = (price: number) => parseDecimal(price.toFixed(6), 6);
export const priceLabel = (price: number) =>
  '$' +
  (price / MICRO).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

// Round the running notional once. Residuals are signed numerator units,
// so splitting a trade across requests cannot manufacture cents.
export function settle(units: number, price: number, residual = 0) {
  const exact = BigInt(safe(units)) * BigInt(safe(price)) + BigInt(safe(residual));
  const cents = (exact + BigInt(factor) / 2n) / BigInt(factor);
  return { cents: safe(cents), residual: safe(exact - cents * BigInt(factor)) };
}
