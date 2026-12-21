import { describe, expect, it } from 'vitest';
import {
  accountEligible,
  balances,
  buildAccountSummaries,
  buildCapitalTimeline,
  buildRotationPlan,
  calculateCapitalBalances,
  calculatedAmount,
  computeApplicationTransition,
  findDuplicateApplications,
  generateNotifications,
  refundExpected,
} from '../finance';
import type { DematProfile, IPOApplication, IPOIssue, UserSettings } from '../types/domain';

const baseSettings: UserSettings = {
  id: 'main',
  totalCapital: 120000,
  currency: 'INR',
  dateFormat: 'DD MMM YYYY',
  theme: 'dark',
  workerUrl: '',
  gmpEnabled: true,
  gmpLegalAcknowledged: true,
  gmpPollIntervalMinutes: 0,
  providerName: 'IPO Guru',
  defaultBroker: 'Groww',
  defaultLots: 1,
  notificationsEnabled: true,
  backupReminderDays: 14,
  sidebarCollapsed: false,
  demoDataLoaded: false,
  updatedAt: '2026-12-21T00:00:00.000Z',
};

const makeProfile = (overrides: Partial<DematProfile> = {}): DematProfile => ({
  id: 'acc-1',
  nickname: 'Primary Groww',
  holder: 'Holder A',
  broker: 'Groww',
  status: 'Active',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

const makeIPO = (overrides: Partial<IPOIssue> = {}): IPOIssue => ({
  id: 'ipo-1',
  name: 'Test Mainboard IPO',
  company: 'Test Ltd',
  exchange: 'NSE / BSE',
  category: 'Mainboard',
  priceMax: 295,
  lotSize: 50,
  retailMinLots: 1,
  openDate: '2026-12-22',
  closeDate: '2026-12-24',
  allotmentDate: '2026-12-26',
  refundDate: '2026-12-29',
  listingDate: '2026-12-30',
  status: 'Upcoming',
  source: 'Manual',
  updatedAt: '2026-12-21T00:00:00.000Z',
  ...overrides,
});

const makeApp = (overrides: Partial<IPOApplication> = {}): IPOApplication => ({
  id: 'app-1',
  ipoId: 'ipo-1',
  accountId: 'acc-1',
  broker: 'Groww',
  applicationDate: '2026-12-20',
  retailCategory: 'Retail Individual',
  lots: 1,
  issuePrice: 295,
  lotSize: 50,
  calculatedAmount: 14750,
  amount: 14750,
  amountOverridden: false,
  expectedAllotmentDate: '2026-12-26',
  expectedRefundDate: '2026-12-29',
  listingDate: '2026-12-30',
  submittedThroughBroker: true,
  upiMandateStatus: 'Pending',
  upiMandateAmount: 14750,
  status: 'UPI Mandate Pending',
  blockedAmount: 0,
  debitedAmount: 0,
  releasedAmount: 0,
  sharesAllotted: 0,
  notes: '',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
  ...overrides,
});

describe('capital calculations', () => {
  it('separates reserved, blocked and debited capital without double counting', () => {
    expect(
      balances(120000, [
        {
          amount: 20000,
          blocked: 0,
          debit: 0,
          released: 0,
          status: 'Recorded – Not Yet Applied',
        },
        {
          amount: 30000,
          blocked: 30000,
          debit: 0,
          released: 0,
          status: 'Funds Blocked',
        },
        {
          amount: 25000,
          blocked: 25000,
          debit: 10000,
          released: 0,
          status: 'Allotted',
        },
      ])
    ).toEqual({
      total: 120000,
      reserved: 20000,
      blocked: 45000,
      debited: 10000,
      available: 45000,
    });
  });

  it('does not include expected refunds in available capital until released', () => {
    const res = calculateCapitalBalances(120000, [
      makeApp({
        amount: 29500,
        blockedAmount: 29500,
        status: 'Not Allotted',
      }),
      makeApp({
        id: 'app-2',
        amount: 14750,
        blockedAmount: 0,
        status: 'Recorded – Not Yet Applied',
      }),
    ]);
    expect(res.reserved).toBe(14750);
    expect(res.blocked).toBe(29500);
    expect(res.expectedRefunds).toBe(29500);
    expect(res.available).toBe(75750);
  });

  it('calculates exact lot amount', () => {
    expect(calculatedAmount(250, 60, 2)).toBe(30000);
    expect(calculatedAmount(295, 50, 1)).toBe(14750);
  });

  it('calculates expected remaining refund after partial allotment', () => {
    expect(refundExpected(30000, 12000)).toBe(18000);
    expect(refundExpected(30000, 12000, 8000)).toBe(10000);
    expect(refundExpected(15000, 15000)).toBe(0);
  });

  it('requires sufficient confirmed capital', () => {
    expect(accountEligible(15000, 15000)).toBe(true);
    expect(accountEligible(14999, 15000)).toBe(false);
    expect(accountEligible(10000, 0)).toBe(false);
  });
});

describe('application state transitions & idempotency', () => {
  it('converts reserved capital to blocked capital on UPI mandate approval', () => {
    const app = makeApp({
      status: 'UPI Mandate Pending',
      amount: 14750,
      blockedAmount: 0,
    });
    const t = computeApplicationTransition(app, {
      targetStatus: 'Funds Blocked',
    });
    expect(t.deltaReserved).toBe(-14750);
    expect(t.deltaBlocked).toBe(14750);
    expect(t.deltaAvailable).toBe(0);
    expect(t.patch.blockedAmount).toBe(14750);

    // Repeating same transition must be idempotent (zero deltas)
    const after = { ...app, ...t.patch };
    const repeat = computeApplicationTransition(after, {
      targetStatus: 'Funds Blocked',
    });
    expect(repeat.deltaReserved).toBe(0);
    expect(repeat.deltaBlocked).toBe(0);
    expect(repeat.deltaDebited).toBe(0);
    expect(repeat.deltaAvailable).toBe(0);
  });

  it('handles partial allotment without assuming full refund', () => {
    const blocked = makeApp({
      status: 'Funds Blocked',
      amount: 29500,
      lots: 2,
      blockedAmount: 29500,
      upiMandateStatus: 'Yes',
    });
    const partial = computeApplicationTransition(blocked, {
      targetStatus: 'Partially Allotted',
      debitedAmount: 14750,
      sharesAllotted: 50,
    });
    expect(partial.deltaBlocked).toBe(-14750);
    expect(partial.deltaDebited).toBe(14750);
    expect(partial.deltaAvailable).toBe(0);
    expect(partial.patch.sharesAllotted).toBe(50);

    const updated = { ...blocked, ...partial.patch };
    // Remaining refund is only 14750, not 29500
    expect(refundExpected(updated.blockedAmount, updated.debitedAmount)).toBe(14750);

    const released = computeApplicationTransition(updated, {
      targetStatus: 'Fully Released',
      actualReleaseDate: '2026-12-29',
    });
    expect(released.patch.releasedAmount).toBe(14750);
    expect(released.deltaAvailable).toBe(14750);
    expect(released.deltaBlocked).toBe(-14750);
  });

  it('restores full available capital on confirmed full refund for Not Allotted', () => {
    const notAllotted = makeApp({
      status: 'Not Allotted',
      amount: 14750,
      blockedAmount: 14750,
      upiMandateStatus: 'Yes',
    });
    const t = computeApplicationTransition(notAllotted, {
      targetStatus: 'Fully Released',
      actualReleaseDate: '2026-12-29',
    });
    expect(t.patch.releasedAmount).toBe(14750);
    expect(t.deltaAvailable).toBe(14750);
    expect(t.deltaBlocked).toBe(-14750);

    // Repeating Fully Released yields zero delta
    const repeat = computeApplicationTransition(
      { ...notAllotted, ...t.patch },
      { targetStatus: 'Fully Released' }
    );
    expect(repeat.deltaAvailable).toBe(0);
  });

  it('computes realized P&L when listing sell price is provided', () => {
    const allotted = makeApp({
      status: 'Allotted',
      amount: 14800,
      blockedAmount: 14800,
      debitedAmount: 14800,
      sharesAllotted: 100,
    });
    const t = computeApplicationTransition(allotted, {
      targetStatus: 'Completed',
      listingSellPrice: 184,
    });
    expect(t.patch.realizedPnL).toBe(3600);
  });
});

describe('duplicate warnings & account summaries', () => {
  it('flags duplicate application records for the same IPO and Demat account', () => {
    const apps = [
      makeApp({ id: 'a1', ipoId: 'ipo-1', accountId: 'acc-1', status: 'Funds Blocked' }),
      makeApp({ id: 'a2', ipoId: 'ipo-1', accountId: 'acc-2', status: 'Funds Blocked' }),
      makeApp({ id: 'a3', ipoId: 'ipo-2', accountId: 'acc-1', status: 'Completed' }),
    ];
    expect(findDuplicateApplications(apps, 'ipo-1', 'acc-1')).toHaveLength(1);
    expect(findDuplicateApplications(apps, 'ipo-1', 'acc-1', 'a1')).toHaveLength(0);
    expect(findDuplicateApplications(apps, 'ipo-1', 'acc-3')).toHaveLength(0);
  });

  it('builds accurate per-account summaries', () => {
    const summaries = buildAccountSummaries(
      [makeProfile({ id: 'acc-1' }), makeProfile({ id: 'acc-2', nickname: 'Zero' })],
      [
        makeApp({
          id: 'a1',
          accountId: 'acc-1',
          amount: 14750,
          blockedAmount: 14750,
          status: 'Not Allotted',
        }),
        makeApp({
          id: 'a2',
          accountId: 'acc-1',
          amount: 14800,
          blockedAmount: 14800,
          debitedAmount: 14800,
          sharesAllotted: 100,
          realizedPnL: 3600,
          status: 'Completed',
        }),
      ]
    );
    expect(summaries[0].totalApplications).toBe(2);
    expect(summaries[0].pendingRefunds).toBe(14750);
    expect(summaries[0].totalSharesAllotted).toBe(100);
    expect(summaries[0].realizedPnL).toBe(3600);
    expect(summaries[1].totalApplications).toBe(0);
  });
});

describe('capital rotation planner & timeline', () => {
  it('marks IPO as Capital Available when confirmed funds and unused account exist', () => {
    const plan = buildRotationPlan(
      120000,
      [makeIPO({ id: 'ipo-next', openDate: '2026-12-23', closeDate: '2026-12-26' })],
      [],
      [makeProfile({ id: 'acc-1' })],
      '2026-12-21'
    );
    expect(plan).toHaveLength(1);
    expect(plan[0].fundingStatus).toBe('Capital Available');
    expect(plan[0].suggestedAccount?.id).toBe('acc-1');
  });

  it('distinguishes expected refunds before close from confirmed funds', () => {
    const apps = [
      makeApp({
        id: 'blocked-1',
        ipoId: 'ipo-old',
        accountId: 'acc-1',
        amount: 20000,
        blockedAmount: 20000,
        expectedRefundDate: '2026-12-24',
        status: 'Refund Pending',
      }),
    ];
    const plan = buildRotationPlan(
      25000,
      [
        makeIPO({
          id: 'ipo-new',
          priceMax: 150,
          lotSize: 100,
          openDate: '2026-12-22',
          closeDate: '2026-12-26',
        }),
      ],
      apps,
      [makeProfile({ id: 'acc-2' })],
      '2026-12-21'
    );
    expect(plan[0].confirmedAvailable).toBe(5000);
    expect(plan[0].pendingRefundBeforeClose).toBe(20000);
    expect(plan[0].fundingStatus).toBe('Capital Expected Before Closing');
    expect(plan[0].riskFlags.length).toBeGreaterThan(0);
  });

  it('flags Account Already Used when all active accounts have applied', () => {
    const plan = buildRotationPlan(
      120000,
      [makeIPO({ id: 'ipo-1', closeDate: '2026-12-25' })],
      [makeApp({ ipoId: 'ipo-1', accountId: 'acc-1' })],
      [makeProfile({ id: 'acc-1' })],
      '2026-12-21'
    );
    expect(plan[0].fundingStatus).toBe('Account Already Used');
  });

  it('marks overdue refunds as Refund Confirmation Pending', () => {
    const plan = buildRotationPlan(
      20000,
      [makeIPO({ id: 'ipo-new', priceMax: 150, lotSize: 100, closeDate: '2026-12-26' })],
      [
        makeApp({
          id: 'overdue',
          ipoId: 'ipo-old',
          accountId: 'acc-1',
          amount: 18000,
          blockedAmount: 18000,
          expectedRefundDate: '2026-12-19',
          status: 'Refund Pending',
        }),
      ],
      [makeProfile({ id: 'acc-2' })],
      '2026-12-21'
    );
    expect(plan[0].fundingStatus).toBe('Refund Confirmation Pending');
  });

  it('projects expected releases on timeline without changing confirmedAvailable', () => {
    const pts = buildCapitalTimeline(
      50000,
      [
        makeApp({
          amount: 15000,
          blockedAmount: 15000,
          expectedRefundDate: '2026-12-24',
          status: 'Not Allotted',
        }),
      ],
      [makeIPO()],
      30,
      '2026-12-21'
    );
    expect(pts[0].confirmedAvailable).toBe(35000);
    const releasePt = pts.find((p) => p.date === '2026-12-24');
    expect(releasePt?.projectedWithExpectedRefunds).toBe(50000);
    expect(releasePt?.confirmedAvailable).toBe(35000);
  });
});

describe('notifications engine', () => {
  it('generates overdue refund and closing tomorrow reminders', () => {
    const notifs = generateNotifications(
      [makeIPO({ id: 'ipo-1', closeDate: '2026-12-22' })],
      [
        makeApp({
          id: 'a-overdue',
          blockedAmount: 14750,
          expectedRefundDate: '2026-12-18',
          status: 'Refund Pending',
          upiMandateStatus: 'Yes',
        }),
      ],
      [makeProfile()],
      baseSettings,
      '2026-12-21'
    );
    expect(notifs.some((n) => n.kind === 'REFUND_OVERDUE')).toBe(true);
    expect(notifs.some((n) => n.kind === 'IPO_CLOSING')).toBe(true);
  });
});
