import {
  BLOCKED_STATUSES,
  RESERVED_STATUSES,
  type AppNotification,
  type ApplicationStatus,
  type CalendarEvent,
  type CapitalBalances,
  type DematProfile,
  type IPOApplication,
  type IPOIssue,
  type PlannerFundingStatus,
  type RotationOpportunity,
  type TimelinePoint,
  type UserSettings,
} from './types/domain';
import { addDaysISO, daysBetweenISO, formatShortDate, todayISO } from './utils/format';

/** Backward-compatible minimal shape for quick ledger calculations & tests */
export interface LedgerApp {
  amount: number;
  blocked: number;
  debit: number;
  released: number;
  status: string;
}

export function normalizeLedgerApp(
  app: LedgerApp | IPOApplication
): LedgerApp {
  if ('blockedAmount' in app) {
    return {
      amount: app.amount,
      blocked: app.blockedAmount,
      debit: app.debitedAmount,
      released: app.releasedAmount,
      status: app.status,
    };
  }
  return app;
}

export function calculatedAmount(
  price: number,
  lot: number,
  lots: number
): number {
  return Math.max(0, Math.round(price * lot * lots * 100) / 100);
}

export function refundExpected(blocked: number, debit: number, released = 0): number {
  return Math.max(0, blocked - debit - released);
}

export function remainingBlockedForApp(app: LedgerApp | IPOApplication): number {
  const n = normalizeLedgerApp(app);
  return Math.max(0, (n.blocked || 0) - (n.debit || 0) - (n.released || 0));
}

export function reservedForApp(app: LedgerApp | IPOApplication): number {
  const n = normalizeLedgerApp(app);
  if (!RESERVED_STATUSES.includes(n.status as ApplicationStatus)) return 0;
  return Math.max(0, (n.amount || 0) - (n.blocked || 0));
}

export function accountEligible(available: number, required: number): boolean {
  return required > 0 && available >= required;
}

/**
 * Authoritative capital calculation engine.
 * Guarantees no double-counting between reserved and blocked funds:
 *   - reserved = sum of (amount - blocked) for pre-mandate/reserved statuses
 *   - blocked  = sum of max(0, blocked - debit - released) across all apps
 *   - debited  = sum of max(0, debit) across all apps (money permanently spent on allotted shares)
 *   - confirmedReleased = sum of max(0, released) across all apps (informational history; already back in available)
 *   - expectedRefunds = sum of remaining blocked on apps awaiting refund
 *   - available = max(0, total - reserved - blocked - debited)
 */
export function calculateCapitalBalances(
  totalCapital: number,
  apps: Array<LedgerApp | IPOApplication>
): CapitalBalances {
  const total = Math.max(0, Number(totalCapital) || 0);
  let reserved = 0;
  let blocked = 0;
  let debited = 0;
  let confirmedReleased = 0;
  let expectedRefunds = 0;

  for (const raw of apps) {
    const a = normalizeLedgerApp(raw);
    const appReserved = reservedForApp(a);
    const appBlockedNow = remainingBlockedForApp(a);
    const appDebit = Math.max(0, Number(a.debit) || 0);
    const appReleased = Math.max(0, Number(a.released) || 0);

    reserved += appReserved;
    blocked += appBlockedNow;
    debited += appDebit;
    confirmedReleased += appReleased;

    if (
      appBlockedNow > 0 &&
      (a.status === 'Not Allotted' ||
        a.status === 'Refund Pending' ||
        a.status === 'Partially Released' ||
        a.status === 'Allotted' ||
        a.status === 'Partially Allotted')
    ) {
      expectedRefunds += appBlockedNow;
    }
  }

  const available = Math.max(0, total - reserved - blocked - debited);
  return {
    total,
    available,
    reserved,
    blocked,
    expectedRefunds,
    confirmedReleased,
    debited,
  };
}

/** Backward-compatible helper matching original signature */
export function balances(total: number, apps: LedgerApp[]) {
  const b = calculateCapitalBalances(total, apps);
  return {
    total: b.total,
    reserved: b.reserved,
    blocked: b.blocked,
    debited: b.debited,
    available: b.available,
  };
}

export interface TransitionInput {
  targetStatus: ApplicationStatus;
  debitedAmount?: number;
  releasedAmount?: number;
  sharesAllotted?: number;
  actualReleaseDate?: string;
  listingSellPrice?: number;
  upiMandateStatus?: 'Yes' | 'No' | 'Pending';
  submittedThroughBroker?: boolean;
}

export interface TransitionResult {
  patch: Partial<IPOApplication>;
  deltaReserved: number;
  deltaBlocked: number;
  deltaDebited: number;
  deltaAvailable: number;
  transactionType:
    | 'RESERVE'
    | 'BLOCK'
    | 'ALLOTMENT_DEBIT'
    | 'REFUND_RELEASE'
    | 'RELEASE_RESERVATION'
    | 'STATUS_UPDATE';
  note: string;
}

/**
 * Pure, idempotent application state transition calculator.
 * Re-applying the same transition yields zero deltas so capital is never double-deducted.
 */
export function computeApplicationTransition(
  current: IPOApplication,
  input: TransitionInput
): TransitionResult {
  const prevReserved = reservedForApp(current);
  const prevBlockedNow = remainingBlockedForApp(current);
  const prevDebit = Math.max(0, current.debitedAmount || 0);

  let nextBlocked = current.blockedAmount;
  let nextDebit = current.debitedAmount;
  let nextReleased = current.releasedAmount;
  let nextShares = current.sharesAllotted;
  let nextMandate = input.upiMandateStatus ?? current.upiMandateStatus;
  let nextSubmitted = input.submittedThroughBroker ?? current.submittedThroughBroker;
  let nextActualReleaseDate = input.actualReleaseDate ?? current.actualReleaseDate;
  let nextSellPrice = input.listingSellPrice ?? current.listingSellPrice;
  let transactionType: TransitionResult['transactionType'] = 'STATUS_UPDATE';

  const status = input.targetStatus;

  if (RESERVED_STATUSES.includes(status)) {
    // Only reset blocked if funds were not already confirmed blocked/debited
    if (status === 'Applied Through Broker' || status === 'UPI Mandate Pending') {
      nextSubmitted = true;
    }
    if (status === 'UPI Mandate Pending' && current.blockedAmount === 0) {
      nextMandate = 'Pending';
    }
    if (current.debitedAmount === 0 && current.releasedAmount === 0 && current.blockedAmount === 0) {
      nextBlocked = 0;
    }
    transactionType = 'RESERVE';
  } else if (status === 'UPI Mandate Approved' || status === 'Funds Blocked') {
    nextSubmitted = true;
    nextMandate = 'Yes';
    nextBlocked = Math.max(current.blockedAmount, current.amount);
    transactionType = 'BLOCK';
  } else if (status === 'Allotment Pending') {
    nextSubmitted = true;
    if (nextMandate === 'Yes' || current.blockedAmount > 0) {
      nextBlocked = Math.max(current.blockedAmount, current.amount);
    }
    transactionType = 'STATUS_UPDATE';
  } else if (status === 'Allotted') {
    nextSubmitted = true;
    nextMandate = 'Yes';
    nextBlocked = Math.max(current.blockedAmount, current.amount);
    const debit =
      input.debitedAmount !== undefined
        ? Math.min(nextBlocked, Math.max(0, input.debitedAmount))
        : nextBlocked;
    nextDebit = debit;
    nextShares =
      input.sharesAllotted !== undefined
        ? Math.max(0, input.sharesAllotted)
        : current.sharesAllotted || current.lots * current.lotSize;
    nextReleased = Math.min(
      Math.max(0, nextBlocked - nextDebit),
      input.releasedAmount ?? current.releasedAmount
    );
    transactionType = 'ALLOTMENT_DEBIT';
  } else if (status === 'Partially Allotted') {
    nextSubmitted = true;
    nextMandate = 'Yes';
    nextBlocked = Math.max(current.blockedAmount, current.amount);
    const defaultDebit = Math.min(nextBlocked, current.debitedAmount || 0);
    nextDebit =
      input.debitedAmount !== undefined
        ? Math.min(nextBlocked, Math.max(0, input.debitedAmount))
        : defaultDebit;
    nextShares =
      input.sharesAllotted !== undefined
        ? Math.max(0, input.sharesAllotted)
        : current.sharesAllotted;
    nextReleased = Math.min(
      Math.max(0, nextBlocked - nextDebit),
      input.releasedAmount ?? current.releasedAmount
    );
    transactionType = 'ALLOTMENT_DEBIT';
  } else if (status === 'Not Allotted' || status === 'Refund Pending') {
    nextSubmitted = true;
    nextMandate = 'Yes';
    nextBlocked = Math.max(current.blockedAmount, current.amount);
    nextDebit = 0;
    nextShares = 0;
    nextReleased = Math.min(
      nextBlocked,
      input.releasedAmount ?? current.releasedAmount
    );
    transactionType = 'STATUS_UPDATE';
  } else if (status === 'Partially Released') {
    nextBlocked = Math.max(current.blockedAmount, current.amount);
    const maxReleasable = Math.max(0, nextBlocked - nextDebit);
    nextReleased =
      input.releasedAmount !== undefined
        ? Math.min(maxReleasable, Math.max(0, input.releasedAmount))
        : current.releasedAmount;
    if (input.actualReleaseDate) nextActualReleaseDate = input.actualReleaseDate;
    transactionType = 'REFUND_RELEASE';
  } else if (status === 'Fully Released' || status === 'Completed') {
    if (BLOCKED_STATUSES.includes(current.status) || current.blockedAmount > 0) {
      nextBlocked = Math.max(current.blockedAmount, current.amount);
      if (input.debitedAmount !== undefined) {
        nextDebit = Math.min(nextBlocked, Math.max(0, input.debitedAmount));
      }
      if (input.sharesAllotted !== undefined) {
        nextShares = Math.max(0, input.sharesAllotted);
      }
      const maxReleasable = Math.max(0, nextBlocked - nextDebit);
      nextReleased =
        input.releasedAmount !== undefined
          ? Math.min(maxReleasable, Math.max(0, input.releasedAmount))
          : maxReleasable;
      nextActualReleaseDate = nextActualReleaseDate || todayISO();
      transactionType = 'REFUND_RELEASE';
    } else {
      // Completed straight from draft/reserved without funds ever blocked
      nextBlocked = 0;
      nextDebit = 0;
      nextReleased = 0;
      transactionType = 'RELEASE_RESERVATION';
    }
  }

  let nextRealizedPnL = current.realizedPnL;
  if (nextSellPrice !== undefined && nextSellPrice > 0 && nextShares > 0) {
    nextRealizedPnL = Math.round((nextSellPrice * nextShares - nextDebit) * 100) / 100;
  }

  const simulated: IPOApplication = {
    ...current,
    status,
    blockedAmount: nextBlocked,
    debitedAmount: nextDebit,
    releasedAmount: nextReleased,
    sharesAllotted: nextShares,
    upiMandateStatus: nextMandate,
    submittedThroughBroker: nextSubmitted,
    actualReleaseDate: nextActualReleaseDate,
    listingSellPrice: nextSellPrice,
    realizedPnL: nextRealizedPnL,
  };

  const nextReserved = reservedForApp(simulated);
  const nextBlockedNow = remainingBlockedForApp(simulated);

  const deltaReserved = nextReserved - prevReserved || 0;
  const deltaBlocked = nextBlockedNow - prevBlockedNow || 0;
  const deltaDebited = nextDebit - prevDebit || 0;
  const deltaAvailable = -(deltaReserved + deltaBlocked + deltaDebited) || 0;

  return {
    patch: {
      status,
      blockedAmount: nextBlocked,
      debitedAmount: nextDebit,
      releasedAmount: nextReleased,
      sharesAllotted: nextShares,
      upiMandateStatus: nextMandate,
      submittedThroughBroker: nextSubmitted,
      actualReleaseDate: nextActualReleaseDate,
      listingSellPrice: nextSellPrice,
      realizedPnL: nextRealizedPnL,
      updatedAt: new Date().toISOString(),
    },
    deltaReserved,
    deltaBlocked,
    deltaDebited,
    deltaAvailable,
    transactionType,
    note: `Status updated: ${current.status} → ${status}`,
  };
}

/**
 * Checks whether an application already exists for the same IPO + Demat account.
 */
export function findDuplicateApplications(
  apps: IPOApplication[],
  ipoId: string,
  accountId: string,
  excludeAppId?: string
): IPOApplication[] {
  return apps.filter(
    (a) =>
      a.id !== excludeAppId &&
      a.ipoId === ipoId &&
      a.accountId === accountId &&
      a.status !== 'Completed'
  );
}

/**
 * Checks whether a Demat account already has any application (active or historical) for an IPO.
 */
export function accountUsedForIPO(
  apps: IPOApplication[],
  ipoId: string,
  accountId: string
): boolean {
  return apps.some((a) => a.ipoId === ipoId && a.accountId === accountId);
}

export interface AccountSummary {
  profile: DematProfile;
  totalApplications: number;
  activeApplications: number;
  totalAppliedCapital: number;
  currentlyReserved: number;
  currentlyBlocked: number;
  pendingRefunds: number;
  successfulAllotments: number;
  totalSharesAllotted: number;
  realizedPnL: number;
}

export function buildAccountSummaries(
  profiles: DematProfile[],
  apps: IPOApplication[]
): AccountSummary[] {
  return profiles.map((profile) => {
    const mine = apps.filter((a) => a.accountId === profile.id);
    const active = mine.filter(
      (a) => a.status !== 'Completed' && a.status !== 'Fully Released'
    );
    return {
      profile,
      totalApplications: mine.length,
      activeApplications: active.length,
      totalAppliedCapital: mine.reduce((s, a) => s + a.amount, 0),
      currentlyReserved: mine.reduce((s, a) => s + reservedForApp(a), 0),
      currentlyBlocked: mine.reduce((s, a) => s + remainingBlockedForApp(a), 0),
      pendingRefunds: mine
        .filter((a) =>
          [
            'Not Allotted',
            'Refund Pending',
            'Partially Released',
            'Partially Allotted',
          ].includes(a.status)
        )
        .reduce((s, a) => s + remainingBlockedForApp(a), 0),
      successfulAllotments: mine.filter(
        (a) =>
          a.status === 'Allotted' ||
          a.status === 'Partially Allotted' ||
          (a.sharesAllotted > 0 && a.status === 'Completed')
      ).length,
      totalSharesAllotted: mine.reduce((s, a) => s + (a.sharesAllotted || 0), 0),
      realizedPnL: mine.reduce((s, a) => s + (a.realizedPnL || 0), 0),
    };
  });
}

/**
 * Generates a 30 / 60 / 90-day capital availability timeline.
 * Clearly separates confirmed available capital from projected capital if
 * expected refunds arrive on their estimated dates.
 */
export function buildCapitalTimeline(
  totalCapital: number,
  apps: IPOApplication[],
  ipos: IPOIssue[],
  horizonDays: 30 | 60 | 90 = 30,
  referenceDate = todayISO()
): TimelinePoint[] {
  const bal = calculateCapitalBalances(totalCapital, apps);
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));

  // Pending refunds indexed by expected release date
  const pendingReleases = apps
    .map((a) => {
      const remaining = remainingBlockedForApp(a);
      if (remaining <= 0) return null;
      const ipo = ipoMap.get(a.ipoId);
      const date = a.expectedRefundDate || ipo?.refundDate || '';
      if (!date) return null;
      // Only treat Not Allotted / Refund Pending / Partially Released / Partially Allotted / Allotted (excess)
      // or Allotment Pending / Blocked funds as potential release on refund date
      return {
        date,
        amount: remaining,
        label: `${ipo?.name || 'IPO'} expected unblock`,
      };
    })
    .filter((x): x is { date: string; amount: number; label: string } => Boolean(x));

  const points: TimelinePoint[] = [];
  let cumulativeProjected = bal.available;
  let runningBlocked = bal.blocked;

  for (let d = 0; d <= horizonDays; d++) {
    const date = addDaysISO(referenceDate, d);
    const matching = pendingReleases.filter((r) =>
      d === 0 ? r.date <= referenceDate : r.date === date
    );
    const expectedToday = matching.reduce((s, r) => s + r.amount, 0);
    // Keep overdue expected releases separate on day 0 as note without counting as confirmed!
    if (d > 0) {
      cumulativeProjected += expectedToday;
      runningBlocked = Math.max(0, runningBlocked - expectedToday);
    }
    const events: string[] = matching.map(
      (r) => `${r.label} (+₹${r.amount.toLocaleString('en-IN')})`
    );
    for (const ipo of ipos) {
      if (ipo.openDate === date) events.push(`${ipo.name} opens`);
      if (ipo.closeDate === date) events.push(`${ipo.name} closes`);
      if (ipo.listingDate === date) events.push(`${ipo.name} lists`);
    }

    // Include key points so 60/90 day charts stay clean while capturing every event day
    if (
      d === 0 ||
      d === horizonDays ||
      events.length > 0 ||
      horizonDays <= 30 ||
      (horizonDays === 60 && d % 2 === 0) ||
      (horizonDays === 90 && d % 3 === 0)
    ) {
      points.push({
        date,
        label: d === 0 ? 'Today' : formatShortDate(date),
        confirmedAvailable: bal.available,
        projectedWithExpectedRefunds: cumulativeProjected,
        blocked: runningBlocked,
        reserved: bal.reserved,
        expectedReleaseToday: d === 0 ? 0 : expectedToday,
        events,
      });
    }
  }

  return points;
}

/**
 * Intelligent Capital Rotation Planner.
 * Evaluates every Open and Upcoming IPO against confirmed capital, expected
 * refunds arriving strictly before closing date, and account-level usage.
 */
export function buildRotationPlan(
  totalCapital: number,
  ipos: IPOIssue[],
  apps: IPOApplication[],
  profiles: DematProfile[],
  referenceDate = todayISO()
): RotationOpportunity[] {
  const bal = calculateCapitalBalances(totalCapital, apps);
  const activeProfiles = profiles.filter((p) => p.status === 'Active');

  const candidates = ipos
    .filter((i) => {
      if (i.status === 'Listed') return false;
      if (i.closeDate && i.closeDate < referenceDate) return false;
      return true;
    })
    .sort((a, b) => (a.closeDate || a.openDate || '9999').localeCompare(b.closeDate || b.openDate || '9999'));

  return candidates.map((ipo) => {
    const requiredAmount = calculatedAmount(
      ipo.priceMax,
      ipo.lotSize,
      ipo.retailMinLots || 1
    );
    const daysToClose = ipo.closeDate
      ? daysBetweenISO(referenceDate, ipo.closeDate)
      : NaN;

    const riskFlags: string[] = [];

    if (!ipo.priceMax || !ipo.lotSize) {
      riskFlags.push('Missing verified price band or lot size');
    }
    if (!ipo.closeDate) {
      riskFlags.push('Missing closing date');
    }

    // Eligible accounts not already used for this IPO
    const unusedActiveAccounts = activeProfiles.filter(
      (p) => !accountUsedForIPO(apps, ipo.id, p.id)
    );
    const usedAccounts = activeProfiles.filter((p) =>
      accountUsedForIPO(apps, ipo.id, p.id)
    );

    // Choose least-loaded eligible account to balance usage cleanly
    const suggestedAccount = [...unusedActiveAccounts].sort((a, b) => {
      const aActive = apps.filter(
        (x) => x.accountId === a.id && remainingBlockedForApp(x) > 0
      ).length;
      const bActive = apps.filter(
        (x) => x.accountId === b.id && remainingBlockedForApp(x) > 0
      ).length;
      return aActive - bActive;
    })[0];

    // Expected refunds maturing on or before this IPO's closing date
    const pendingRefundsBeforeClose = apps
      .filter((a) => {
        const rem = remainingBlockedForApp(a);
        if (rem <= 0) return false;
        const rDate = a.expectedRefundDate;
        if (!rDate || !ipo.closeDate) return false;
        return rDate <= ipo.closeDate;
      })
      .reduce((s, a) => s + remainingBlockedForApp(a), 0);

    const overdueRefunds = apps
      .filter((a) => {
        const rem = remainingBlockedForApp(a);
        return (
          rem > 0 &&
          a.expectedRefundDate &&
          a.expectedRefundDate < referenceDate &&
          !['Completed', 'Fully Released'].includes(a.status)
        );
      })
      .reduce((s, a) => s + remainingBlockedForApp(a), 0);

    if (overdueRefunds > 0) {
      riskFlags.push('Overdue refund awaiting bank confirmation');
    }
    if (pendingRefundsBeforeClose > 0 && bal.available < requiredAmount) {
      riskFlags.push('Relies on unconfirmed expected refund timing');
    }

    const expectedByClose = bal.available + pendingRefundsBeforeClose;

    let fundingStatus: PlannerFundingStatus;
    let recommendation: string;

    if (!ipo.priceMax || !ipo.lotSize || !ipo.closeDate) {
      fundingStatus = 'Manual Verification Required';
      recommendation =
        'Verify price band, lot size, and closing date from official exchange/RHP documents before planning capital.';
    } else if (activeProfiles.length === 0) {
      fundingStatus = 'Manual Verification Required';
      recommendation =
        'Add at least one active Demat account profile to plan account eligibility.';
    } else if (unusedActiveAccounts.length === 0 && usedAccounts.length > 0) {
      fundingStatus = 'Account Already Used';
      recommendation =
        'All active Demat accounts already have a recorded application for this IPO. Do not submit duplicate PAN applications.';
    } else if (bal.available >= requiredAmount) {
      fundingStatus = 'Capital Available';
      recommendation = `Confirmed tracked funds cover ${ipo.retailMinLots || 1} lot(s). Verify bank balance and apply manually via ${suggestedAccount?.broker || 'broker'} using ${suggestedAccount?.nickname}.`;
    } else if (pendingRefundsBeforeClose > 0 && expectedByClose >= requiredAmount) {
      const hasOverdue = overdueRefunds > 0;
      fundingStatus = hasOverdue
        ? 'Refund Confirmation Pending'
        : 'Capital Expected Before Closing';
      recommendation = hasOverdue
        ? 'Expected refund is overdue. Do NOT apply until bank unblock is confirmed.'
        : 'Expected refunds may mature before closing, but refunds are not guaranteed. Wait for actual bank confirmation.';
    } else if (overdueRefunds > 0) {
      fundingStatus = 'Refund Confirmation Pending';
      recommendation =
        'Confirm pending overdue bank refunds first before committing new capital.';
    } else {
      fundingStatus = 'Insufficient Capital';
      const shortfall = Math.max(0, requiredAmount - bal.available);
      recommendation = `Short by ₹${shortfall.toLocaleString('en-IN')} in confirmed tracked capital. Wait for releases or review capital allocation.`;
    }

    return {
      ipo,
      requiredAmount,
      confirmedAvailable: bal.available,
      expectedByClose,
      pendingRefundBeforeClose: pendingRefundsBeforeClose,
      suggestedAccount,
      eligibleAccountsCount: unusedActiveAccounts.length,
      fundingStatus,
      recommendation,
      daysToClose,
      riskFlags,
    };
  });
}

/**
 * Generates normalized CalendarEvent entries from IPOs and Applications.
 */
export function buildCalendarEvents(
  ipos: IPOIssue[],
  apps: IPOApplication[],
  profiles: DematProfile[]
): CalendarEvent[] {
  const now = new Date().toISOString();
  const events: CalendarEvent[] = [];
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const accMap = new Map(profiles.map((p) => [p.id, p]));

  for (const ipo of ipos) {
    if (ipo.openDate) {
      events.push({
        id: `cal:ipo-open:${ipo.id}`,
        type: 'IPO_OPEN',
        title: `${ipo.name} opens`,
        subtitle: `${ipo.category} · ${ipo.exchange}`,
        date: ipo.openDate,
        ipoId: ipo.id,
        amount: calculatedAmount(ipo.priceMax, ipo.lotSize, ipo.retailMinLots || 1),
        updatedAt: now,
      });
    }
    if (ipo.closeDate) {
      events.push({
        id: `cal:ipo-close:${ipo.id}`,
        type: 'IPO_CLOSE',
        title: `${ipo.name} closes`,
        subtitle: `${ipo.category} · Last day for application`,
        date: ipo.closeDate,
        ipoId: ipo.id,
        amount: calculatedAmount(ipo.priceMax, ipo.lotSize, ipo.retailMinLots || 1),
        updatedAt: now,
      });
    }
    if (ipo.allotmentDate) {
      events.push({
        id: `cal:ipo-allot:${ipo.id}`,
        type: 'ALLOTMENT',
        title: `${ipo.name} allotment`,
        subtitle: `Expected basis of allotment`,
        date: ipo.allotmentDate,
        ipoId: ipo.id,
        updatedAt: now,
      });
    }
    if (ipo.listingDate) {
      events.push({
        id: `cal:ipo-list:${ipo.id}`,
        type: 'LISTING',
        title: `${ipo.name} listing`,
        subtitle: `${ipo.exchange} listing day`,
        date: ipo.listingDate,
        ipoId: ipo.id,
        updatedAt: now,
      });
    }
  }

  for (const app of apps) {
    const ipo = ipoMap.get(app.ipoId);
    const acc = accMap.get(app.accountId);
    const ipoName = ipo?.name || 'IPO';
    const accName = acc?.nickname || 'Account';
    const rem = remainingBlockedForApp(app);

    if (app.expectedRefundDate && rem > 0) {
      events.push({
        id: `cal:ref-exp:${app.id}`,
        type: 'REFUND_EXPECTED',
        title: `Refund expected · ${ipoName}`,
        subtitle: `${accName} · ${app.status}`,
        date: app.expectedRefundDate,
        ipoId: app.ipoId,
        applicationId: app.id,
        accountId: app.accountId,
        amount: rem,
        updatedAt: now,
      });
    }
    if (app.actualReleaseDate && app.releasedAmount > 0) {
      events.push({
        id: `cal:ref-act:${app.id}`,
        type: 'REFUND_ACTUAL',
        title: `Refund released · ${ipoName}`,
        subtitle: `${accName} · Confirmed`,
        date: app.actualReleaseDate,
        ipoId: app.ipoId,
        applicationId: app.id,
        accountId: app.accountId,
        amount: app.releasedAmount,
        updatedAt: now,
      });
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Generates actionable, non-transactional in-app reminders based on stored dates and statuses.
 */
export function generateNotifications(
  ipos: IPOIssue[],
  apps: IPOApplication[],
  profiles: DematProfile[],
  settings: UserSettings,
  referenceDate = todayISO()
): AppNotification[] {
  if (!settings.notificationsEnabled) return [];
  const items: AppNotification[] = [];
  const tomorrow = addDaysISO(referenceDate, 1);
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const accMap = new Map(profiles.map((p) => [p.id, p]));

  for (const ipo of ipos) {
    if (ipo.closeDate === tomorrow) {
      items.push({
        id: `notif:close:${ipo.id}:${referenceDate}`,
        kind: 'IPO_CLOSING',
        severity: 'warning',
        title: 'IPO closing tomorrow',
        message: `${ipo.name} closes on ${formatShortDate(ipo.closeDate)}. Apply manually before cutoff if eligible.`,
        date: ipo.closeDate,
        relatedType: 'ipo',
        relatedId: ipo.id,
        read: false,
        dismissed: false,
        dedupeKey: `close:${ipo.id}:${ipo.closeDate}`,
      });
    }
    if (ipo.allotmentDate === tomorrow) {
      items.push({
        id: `notif:allot:${ipo.id}:${referenceDate}`,
        kind: 'ALLOTMENT_SOON',
        severity: 'info',
        title: 'Allotment expected tomorrow',
        message: `${ipo.name} allotment is expected on ${formatShortDate(ipo.allotmentDate)}.`,
        date: ipo.allotmentDate,
        relatedType: 'ipo',
        relatedId: ipo.id,
        read: false,
        dismissed: false,
        dedupeKey: `allot:${ipo.id}:${ipo.allotmentDate}`,
      });
    }
    if (ipo.listingDate === tomorrow) {
      items.push({
        id: `notif:list:${ipo.id}:${referenceDate}`,
        kind: 'LISTING_TOMORROW',
        severity: 'success',
        title: 'Listing tomorrow',
        message: `${ipo.name} is scheduled to list on ${formatShortDate(ipo.listingDate)}.`,
        date: ipo.listingDate,
        relatedType: 'ipo',
        relatedId: ipo.id,
        read: false,
        dismissed: false,
        dedupeKey: `list:${ipo.id}:${ipo.listingDate}`,
      });
    }
  }

  for (const app of apps) {
    const ipoName = ipoMap.get(app.ipoId)?.name || 'IPO';
    const accName = accMap.get(app.accountId)?.nickname || 'Account';
    const rem = remainingBlockedForApp(app);

    if (
      app.status === 'UPI Mandate Pending' ||
      (app.upiMandateStatus === 'Pending' &&
        !['Completed', 'Fully Released'].includes(app.status))
    ) {
      items.push({
        id: `notif:upi:${app.id}`,
        kind: 'UPI_PENDING',
        severity: 'warning',
        title: 'Awaiting UPI mandate confirmation',
        message: `${ipoName} (${accName}) · ₹${app.amount.toLocaleString('en-IN')} reserved. Update status after approving in your UPI app.`,
        date: app.applicationDate,
        relatedType: 'application',
        relatedId: app.id,
        read: false,
        dismissed: false,
        dedupeKey: `upi:${app.id}`,
      });
    }

    if (rem > 0 && app.expectedRefundDate) {
      const diff = daysBetweenISO(referenceDate, app.expectedRefundDate);
      if (diff < 0) {
        items.push({
          id: `notif:ref-overdue:${app.id}`,
          kind: 'REFUND_OVERDUE',
          severity: 'danger',
          title: 'Refund overdue — verify bank',
          message: `${ipoName} (${accName}) · ₹${rem.toLocaleString('en-IN')} was expected on ${formatShortDate(app.expectedRefundDate)}.`,
          date: app.expectedRefundDate,
          relatedType: 'application',
          relatedId: app.id,
          read: false,
          dismissed: false,
          dedupeKey: `ref-overdue:${app.id}:${app.expectedRefundDate}`,
        });
      } else if (diff >= 0 && diff <= 2) {
        items.push({
          id: `notif:ref-soon:${app.id}`,
          kind: 'REFUND_APPROACHING',
          severity: 'info',
          title: diff === 0 ? 'Refund expected today' : 'Expected refund approaching',
          message: `${ipoName} (${accName}) · ₹${rem.toLocaleString('en-IN')} expected on ${formatShortDate(app.expectedRefundDate)}.`,
          date: app.expectedRefundDate,
          relatedType: 'application',
          relatedId: app.id,
          read: false,
          dismissed: false,
          dedupeKey: `ref-soon:${app.id}:${app.expectedRefundDate}`,
        });
      }
    }
  }

  // Backup reminder if user has applications and hasn't backed up recently
  if (apps.length > 0) {
    const daysSinceBackup = settings.lastBackupAt
      ? daysBetweenISO(settings.lastBackupAt.slice(0, 10), referenceDate)
      : 999;
    if (daysSinceBackup >= settings.backupReminderDays) {
      items.push({
        id: `notif:backup:${referenceDate}`,
        kind: 'BACKUP_REMINDER',
        severity: 'info',
        title: 'Backup your local data',
        message: settings.lastBackupAt
          ? `Last JSON backup was ${daysSinceBackup} days ago.`
          : 'Export a JSON backup in Settings so your browser data is safely archived.',
        date: referenceDate,
        relatedType: 'settings',
        read: false,
        dismissed: false,
        dedupeKey: `backup:${referenceDate}`,
      });
    }
  }

  return items.sort((a, b) => {
    const rank = { danger: 0, warning: 1, info: 2, success: 3 };
    return rank[a.severity] - rank[b.severity];
  });
}
