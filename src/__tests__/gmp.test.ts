import { describe, expect, it } from 'vitest';
import { gmpEstimate } from '../utils/gmp';

describe('gmpEstimate', () => {
  const anjali = { gmpPrice: 245, priceMax: 539, lotSize: 27, retailMinLots: 1 };

  it('computes per-lot profit, percent and listing price', () => {
    expect(gmpEstimate(anjali)).toEqual({
      perShare: 245,
      percent: 45.45,
      estListingPrice: 784,
      profit: 6615,
      shares: 27,
    });
  });

  it('uses an explicit share count (e.g. 2 lots applied)', () => {
    expect(gmpEstimate(anjali, 54)?.profit).toBe(13230);
  });

  it('respects minimum retail lots', () => {
    expect(gmpEstimate({ ...anjali, retailMinLots: 2 })?.shares).toBe(54);
  });

  it('returns null without GMP or price', () => {
    expect(gmpEstimate({ ...anjali, gmpPrice: undefined })).toBeNull();
    expect(gmpEstimate({ ...anjali, priceMax: 0 })).toBeNull();
  });

  it('handles negative GMP as an estimated loss', () => {
    expect(gmpEstimate({ ...anjali, gmpPrice: -10 })?.profit).toBe(-270);
  });
});
