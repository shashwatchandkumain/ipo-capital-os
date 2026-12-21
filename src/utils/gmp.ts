import type { IPOIssue } from '../types/domain';

export interface GmpEstimate {
  /** GMP per share in ₹ (unofficial). */
  perShare: number;
  /** GMP as a percentage of the upper price band. */
  percent: number;
  /** Upper price band + GMP. */
  estListingPrice: number;
  /** Estimated listing profit for the given number of shares. */
  profit: number;
  shares: number;
}

/**
 * Estimated listing profit from the (unofficial) grey market premium.
 * `shares` defaults to one minimum retail application (lot size × min lots).
 * Returns null when GMP or price data is missing.
 */
export function gmpEstimate(
  ipo: Pick<IPOIssue, 'gmpPrice' | 'priceMax' | 'lotSize' | 'retailMinLots'>,
  shares?: number
): GmpEstimate | null {
  if (ipo.gmpPrice == null || !Number.isFinite(ipo.gmpPrice) || !ipo.priceMax) {
    return null;
  }
  const qty = shares ?? ipo.lotSize * Math.max(1, ipo.retailMinLots || 1);
  return {
    perShare: ipo.gmpPrice,
    percent: Math.round((ipo.gmpPrice / ipo.priceMax) * 10000) / 100,
    estListingPrice: ipo.priceMax + ipo.gmpPrice,
    profit: Math.round(ipo.gmpPrice * qty),
    shares: qty,
  };
}
