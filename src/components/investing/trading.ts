import { SCALE } from '../../trading/math';
export type { Book, Position } from '../../trading/types';
export const shares = (units: number) => units / SCALE;
export const formatShares = (units: number) =>
  shares(units).toLocaleString('en-US', { maximumFractionDigits: 8 });
