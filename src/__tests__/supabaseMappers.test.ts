import { describe, expect, it } from 'vitest';
import {
  mapAppToRow,
  mapIPOToRow,
  mapProfileToRow,
  mapRowToApp,
  mapRowToIPO,
  mapRowToProfile,
  mapRowToSettings,
  mapSettingsToRow,
} from '../services/supabaseMappers';
import { DEFAULT_SETTINGS } from '../database/db';
import type { DematProfile, IPOApplication, IPOIssue } from '../types/domain';

const userId = '00000000-0000-0000-0000-000000000001';

describe('supabase row mappers', () => {
  it('round-trips settings between camelCase and snake_case', () => {
    const row = mapSettingsToRow(userId, {
      ...DEFAULT_SETTINGS,
      totalCapital: 150000,
      defaultBroker: 'Zerodha',
      gmpEnabled: false,
    });
    expect(row.user_id).toBe(userId);
    expect(row.total_capital).toBe(150000);
    const back = mapRowToSettings(row);
    expect(back.totalCapital).toBe(150000);
    expect(back.defaultBroker).toBe('Zerodha');
    expect(back.gmpEnabled).toBe(false);
  });

  it('round-trips demat profiles with masked identifiers', () => {
    const profile: DematProfile = {
      id: 'acc-1',
      nickname: 'Primary Groww',
      holder: 'Holder A',
      broker: 'Groww',
      maskedPan: 'ABC••••1A',
      maskedDematId: '120816••••1122',
      bankRef: 'HDFC ••4821',
      status: 'Active',
      notes: 'test',
      createdAt: '2026-12-21T00:00:00.000Z',
      updatedAt: '2026-12-21T00:00:00.000Z',
    };
    const row = mapProfileToRow(userId, profile);
    const back = mapRowToProfile(row);
    expect(back).toMatchObject(profile);
  });

  it('converts empty IPO date strings to null for Postgres date columns', () => {
    const ipo: IPOIssue = {
      id: 'ipo-1',
      name: 'Acme IPO',
      company: 'Acme Ltd',
      exchange: 'NSE',
      category: 'Mainboard',
      priceMax: 200,
      lotSize: 75,
      retailMinLots: 1,
      openDate: '2026-12-22',
      closeDate: '',
      allotmentDate: '',
      refundDate: '',
      listingDate: '',
      status: 'Upcoming',
      source: 'Manual',
      updatedAt: '2026-12-21T00:00:00.000Z',
    };
    const row = mapIPOToRow(userId, ipo);
    expect(row.open_date).toBe('2026-12-22');
    expect(row.close_date).toBeNull();
    expect(row.listing_date).toBeNull();
    const back = mapRowToIPO(row);
    expect(back.closeDate).toBe('');
    expect(back.openDate).toBe('2026-12-22');
  });

  it('round-trips applications with financial fields intact', () => {
    const app: IPOApplication = {
      id: 'app-1',
      ipoId: 'ipo-1',
      accountId: 'acc-1',
      broker: 'Groww',
      applicationDate: '2026-12-20',
      retailCategory: 'Retail Individual',
      lots: 2,
      issuePrice: 250,
      lotSize: 60,
      calculatedAmount: 30000,
      amount: 30000,
      amountOverridden: false,
      expectedAllotmentDate: '2026-12-26',
      expectedRefundDate: '2026-12-29',
      listingDate: '',
      submittedThroughBroker: true,
      upiMandateStatus: 'Yes',
      upiMandateAmount: 30000,
      applicationRef: 'GRW-123',
      status: 'Partially Allotted',
      blockedAmount: 30000,
      debitedAmount: 15000,
      releasedAmount: 0,
      sharesAllotted: 60,
      notes: 'partial',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-21T00:00:00.000Z',
    };
    const row = mapAppToRow(userId, app);
    expect(row.listing_date).toBeNull();
    expect(row.debited_amount).toBe(15000);
    const back = mapRowToApp(row);
    expect(back.status).toBe('Partially Allotted');
    expect(back.sharesAllotted).toBe(60);
    expect(back.debitedAmount).toBe(15000);
    expect(back.listingDate).toBe('');
  });
});
