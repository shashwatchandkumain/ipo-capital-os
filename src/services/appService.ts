import { db } from '../database/db';
import {
  computeApplicationTransition,
  remainingBlockedForApp,
  reservedForApp,
  type TransitionInput,
} from '../finance';
import type {
  ActivityLog,
  ApplicationStatus,
  CapitalTransaction,
  DematProfile,
  IPOApplication,
  IPOIssue,
  RefundEvent,
} from '../types/domain';
import { todayISO, uid } from '../utils/format';

async function logActivity(
  action: string,
  label: string,
  detail?: string,
  entityType?: ActivityLog['entityType'],
  entityId?: string
): Promise<void> {
  await db.activities.add({
    id: uid('act'),
    action,
    label,
    detail,
    entityType,
    entityId,
    date: new Date().toISOString(),
  });
}

async function syncRefundEventForApp(app: IPOApplication): Promise<void> {
  const now = new Date().toISOString();
  const rem = remainingBlockedForApp(app);
  const existing = await db.refundEvents
    .where('applicationId')
    .equals(app.id)
    .first();

  if (app.blockedAmount <= 0 && !existing) return;

  let status: RefundEvent['status'] = 'Expected';
  if (rem === 0 && app.releasedAmount > 0) {
    status = 'Released';
  } else if (app.releasedAmount > 0 && rem > 0) {
    status = 'Partially Released';
  } else if (app.status === 'Refund Pending') {
    status = 'Pending';
  } else if (app.expectedRefundDate && app.expectedRefundDate < todayISO() && rem > 0) {
    status = 'Overdue';
  } else if (rem > 0) {
    status = 'Expected';
  } else {
    // Fully debited due to allotment, no refund due
    if (existing) await db.refundEvents.delete(existing.id);
    return;
  }

  const event: RefundEvent = {
    id: existing?.id || uid('ref'),
    applicationId: app.id,
    ipoId: app.ipoId,
    accountId: app.accountId,
    expectedAmount: Math.max(0, app.blockedAmount - app.debitedAmount),
    actualAmount: app.releasedAmount,
    expectedDate: app.expectedRefundDate || '',
    actualDate: app.actualReleaseDate,
    status,
    updatedAt: now,
  };
  await db.refundEvents.put(event);
}

export async function saveDematProfile(
  profile: Omit<DematProfile, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<DematProfile> {
  const now = new Date().toISOString();
  const existing = profile.id ? await db.profiles.get(profile.id) : undefined;
  const record: DematProfile = {
    id: existing?.id || uid('acc'),
    nickname: profile.nickname.trim(),
    holder: profile.holder.trim(),
    broker: profile.broker.trim(),
    maskedPan: profile.maskedPan?.trim() || '',
    maskedDematId: profile.maskedDematId?.trim() || '',
    bankRef: profile.bankRef?.trim() || '',
    status: profile.status,
    notes: profile.notes?.trim() || '',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  await db.profiles.put(record);
  await logActivity(
    existing ? 'PROFILE_UPDATED' : 'PROFILE_CREATED',
    existing
      ? `Updated Demat account "${record.nickname}"`
      : `Added Demat account "${record.nickname}"`,
    `${record.holder} · ${record.broker} (${record.status})`,
    'profile',
    record.id
  );
  return record;
}

export async function deleteDematProfile(id: string): Promise<void> {
  const existing = await db.profiles.get(id);
  if (!existing) return;
  await db.profiles.delete(id);
  await logActivity(
    'PROFILE_DELETED',
    `Deleted Demat account "${existing.nickname}"`,
    existing.holder,
    'profile',
    id
  );
}

export async function saveIPOIssue(
  issue: Omit<IPOIssue, 'id' | 'updatedAt'> & { id?: string }
): Promise<IPOIssue> {
  const now = new Date().toISOString();
  const record: IPOIssue = {
    ...issue,
    id: issue.id || uid('ipo'),
    name: issue.name.trim(),
    company: issue.company.trim(),
    exchange: issue.exchange.trim() || 'NSE',
    source: issue.source.trim() || 'Manual entry',
    updatedAt: now,
  };
  await db.ipos.put(record);
  await logActivity(
    issue.id ? 'IPO_UPDATED' : 'IPO_CREATED',
    issue.id ? `Updated IPO "${record.name}"` : `Added IPO "${record.name}"`,
    `${record.category} · Price ₹${record.priceMax} · Lot ${record.lotSize}`,
    'ipo',
    record.id
  );
  return record;
}

export async function deleteIPOIssue(id: string): Promise<void> {
  const existing = await db.ipos.get(id);
  if (!existing) return;
  await db.ipos.delete(id);
  await logActivity('IPO_DELETED', `Removed IPO "${existing.name}"`, undefined, 'ipo', id);
}

export async function createOrUpdateApplication(
  input: Omit<
    IPOApplication,
    | 'id'
    | 'createdAt'
    | 'updatedAt'
    | 'blockedAmount'
    | 'debitedAmount'
    | 'releasedAmount'
    | 'sharesAllotted'
  > & {
    id?: string;
    blockedAmount?: number;
    debitedAmount?: number;
    releasedAmount?: number;
    sharesAllotted?: number;
  }
): Promise<IPOApplication> {
  const now = new Date().toISOString();
  const existing = input.id ? await db.applications.get(input.id) : undefined;
  const ipo = await db.ipos.get(input.ipoId);
  const acc = await db.profiles.get(input.accountId);

  const shouldAutoBlock = [
    'UPI Mandate Approved',
    'Funds Blocked',
    'Allotment Pending',
    'Allotted',
    'Partially Allotted',
    'Not Allotted',
    'Refund Pending',
    'Partially Released',
  ].includes(input.status);

  const record: IPOApplication = {
    id: existing?.id || uid('app'),
    ipoId: input.ipoId,
    accountId: input.accountId,
    broker: input.broker || acc?.broker || 'Groww',
    applicationDate: input.applicationDate || todayISO(),
    retailCategory: input.retailCategory || 'Retail Individual',
    lots: Math.max(1, Number(input.lots) || 1),
    issuePrice: Math.max(0, Number(input.issuePrice) || 0),
    lotSize: Math.max(0, Number(input.lotSize) || 0),
    calculatedAmount: Math.max(0, Number(input.calculatedAmount) || 0),
    amount: Math.max(0, Number(input.amount) || 0),
    amountOverridden: Boolean(input.amountOverridden),
    expectedAllotmentDate: input.expectedAllotmentDate || ipo?.allotmentDate || '',
    expectedRefundDate: input.expectedRefundDate || ipo?.refundDate || '',
    listingDate: input.listingDate || ipo?.listingDate || '',
    submittedThroughBroker: Boolean(input.submittedThroughBroker),
    upiMandateStatus: input.upiMandateStatus || 'Pending',
    upiMandateAmount: Math.max(0, Number(input.upiMandateAmount ?? input.amount) || 0),
    applicationRef: input.applicationRef?.trim() || '',
    status: input.status,
    blockedAmount:
      input.blockedAmount !== undefined
        ? Math.max(0, input.blockedAmount)
        : existing
        ? existing.blockedAmount
        : shouldAutoBlock
        ? input.amount
        : 0,
    debitedAmount: input.debitedAmount ?? existing?.debitedAmount ?? 0,
    releasedAmount: input.releasedAmount ?? existing?.releasedAmount ?? 0,
    sharesAllotted: input.sharesAllotted ?? existing?.sharesAllotted ?? 0,
    listingSellPrice: input.listingSellPrice ?? existing?.listingSellPrice,
    realizedPnL: input.realizedPnL ?? existing?.realizedPnL,
    actualReleaseDate: input.actualReleaseDate ?? existing?.actualReleaseDate,
    notes: input.notes?.trim() || '',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const prevRes = existing ? reservedForApp(existing) : 0;
  const nextRes = reservedForApp(record);
  const prevBlk = existing ? remainingBlockedForApp(existing) : 0;
  const nextBlk = remainingBlockedForApp(record);
  const prevDeb = existing ? existing.debitedAmount : 0;
  const nextDeb = record.debitedAmount;

  const deltaReserved = nextRes - prevRes;
  const deltaBlocked = nextBlk - prevBlk;
  const deltaDebited = nextDeb - prevDeb;
  const deltaAvailable = -(deltaReserved + deltaBlocked + deltaDebited);

  await db.transaction(
    'rw',
    [db.applications, db.capitalTransactions, db.refundEvents, db.activities],
    async () => {
      await db.applications.put(record);
      if (!existing || deltaReserved !== 0 || deltaBlocked !== 0 || deltaDebited !== 0) {
        const tx: CapitalTransaction = {
          id: uid('tx'),
          applicationId: record.id,
          type: deltaBlocked > 0 ? 'BLOCK' : deltaReserved > 0 ? 'RESERVE' : 'STATUS_UPDATE',
          amount: record.amount,
          deltaAvailable,
          deltaReserved,
          deltaBlocked,
          deltaDebited,
          note: `${existing ? 'Edited' : 'Recorded'} ${ipo?.name || 'IPO'} (${acc?.nickname || 'Account'}) · ${record.status}`,
          timestamp: now,
        };
        await db.capitalTransactions.add(tx);
      }
      await syncRefundEventForApp(record);
      await db.activities.add({
        id: uid('act'),
        action: existing ? 'APP_UPDATED' : 'APP_RECORDED',
        label: `${existing ? 'Updated' : 'Recorded'} ${ipo?.name || 'IPO'} application`,
        detail: `${acc?.nickname || 'Account'} · ₹${record.amount.toLocaleString('en-IN')} · ${record.status}`,
        entityType: 'application',
        entityId: record.id,
        date: now,
      });
    }
  );

  return record;
}

export async function transitionApplicationStatus(
  applicationId: string,
  input: TransitionInput
): Promise<IPOApplication> {
  const existing = await db.applications.get(applicationId);
  if (!existing) throw new Error('Application record not found.');
  const ipo = await db.ipos.get(existing.ipoId);
  const acc = await db.profiles.get(existing.accountId);

  const result = computeApplicationTransition(existing, input);
  const updated: IPOApplication = { ...existing, ...result.patch };

  const hasFinancialDelta =
    result.deltaReserved !== 0 ||
    result.deltaBlocked !== 0 ||
    result.deltaDebited !== 0;

  await db.transaction(
    'rw',
    [db.applications, db.capitalTransactions, db.refundEvents, db.activities],
    async () => {
      await db.applications.put(updated);
      if (hasFinancialDelta) {
        await db.capitalTransactions.add({
          id: uid('tx'),
          applicationId: updated.id,
          type: result.transactionType,
          amount: Math.abs(
            result.deltaBlocked || result.deltaDebited || result.deltaReserved
          ),
          deltaAvailable: result.deltaAvailable,
          deltaReserved: result.deltaReserved,
          deltaBlocked: result.deltaBlocked,
          deltaDebited: result.deltaDebited,
          note: `${ipo?.name || 'IPO'} (${acc?.nickname || 'Account'}): ${result.note}`,
          timestamp: updated.updatedAt,
        });
      }
      await syncRefundEventForApp(updated);
      await db.activities.add({
        id: uid('act'),
        action: 'STATUS_CHANGED',
        label: `${ipo?.name || 'IPO'} → ${input.targetStatus}`,
        detail: `${acc?.nickname || 'Account'} · ${result.note}`,
        entityType: 'application',
        entityId: updated.id,
        date: updated.updatedAt,
      });
    }
  );

  return updated;
}

export async function deleteApplication(id: string): Promise<void> {
  const existing = await db.applications.get(id);
  if (!existing) return;
  const ipo = await db.ipos.get(existing.ipoId);
  const acc = await db.profiles.get(existing.accountId);
  const prevRes = reservedForApp(existing);
  const prevBlk = remainingBlockedForApp(existing);
  const prevDeb = existing.debitedAmount;
  const now = new Date().toISOString();

  await db.transaction(
    'rw',
    [db.applications, db.capitalTransactions, db.refundEvents, db.activities],
    async () => {
      await db.applications.delete(id);
      const refs = await db.refundEvents.where('applicationId').equals(id).toArray();
      if (refs.length > 0) {
        await db.refundEvents.bulkDelete(refs.map((r) => r.id));
      }
      await db.capitalTransactions.add({
        id: uid('tx'),
        applicationId: id,
        type: 'REVERSAL',
        amount: existing.amount,
        deltaAvailable: prevRes + prevBlk + prevDeb,
        deltaReserved: -prevRes,
        deltaBlocked: -prevBlk,
        deltaDebited: -prevDeb,
        note: `Deleted record for ${ipo?.name || 'IPO'} (${acc?.nickname || 'Account'})`,
        timestamp: now,
      });
      await db.activities.add({
        id: uid('act'),
        action: 'APP_DELETED',
        label: `Deleted ${ipo?.name || 'IPO'} application`,
        detail: `${acc?.nickname || 'Account'} · ₹${existing.amount.toLocaleString('en-IN')}`,
        entityType: 'application',
        date: now,
      });
    }
  );
}

export async function updateTotalCapital(
  newTotal: number,
  note: string,
  kind: 'CAPITAL_SET' | 'MANUAL_ADJUSTMENT' = 'MANUAL_ADJUSTMENT'
): Promise<void> {
  const cleanTotal = Math.max(0, Number(newTotal) || 0);
  const now = new Date().toISOString();
  const s = await db.settings.get('main');
  const prev = s?.totalCapital ?? 120000;
  const delta = cleanTotal - prev;

  await db.transaction(
    'rw',
    [db.settings, db.capitalAccounts, db.capitalTransactions, db.activities],
    async () => {
      if (s) {
        await db.settings.put({ ...s, totalCapital: cleanTotal, updatedAt: now });
      }
      await db.capitalAccounts.put({
        id: 'primary',
        name: 'Primary IPO Capital Pool',
        balance: cleanTotal,
        isPrimary: true,
        notes: 'Manual tracked balance (not synced with bank).',
        updatedAt: now,
      });
      await db.capitalTransactions.add({
        id: uid('tx'),
        type: kind,
        amount: Math.abs(delta),
        deltaAvailable: delta,
        deltaReserved: 0,
        deltaBlocked: 0,
        deltaDebited: 0,
        note: note.trim() || `Total capital adjusted ₹${prev.toLocaleString('en-IN')} → ₹${cleanTotal.toLocaleString('en-IN')}`,
        timestamp: now,
      });
      await db.activities.add({
        id: uid('act'),
        action: 'CAPITAL_ADJUSTED',
        label: `Tracked capital set to ₹${cleanTotal.toLocaleString('en-IN')}`,
        detail: note.trim() || `Delta: ${delta >= 0 ? '+' : ''}₹${delta.toLocaleString('en-IN')}`,
        entityType: 'capital',
        date: now,
      });
    }
  );
}

export async function quickConfirmRefund(
  applicationId: string,
  releasedAmount: number,
  actualReleaseDate: string
): Promise<IPOApplication> {
  const app = await db.applications.get(applicationId);
  if (!app) throw new Error('Application not found.');
  const maxReleasable = Math.max(0, app.blockedAmount - app.debitedAmount);
  const totalReleased = Math.min(maxReleasable, Math.max(0, releasedAmount));
  const status: ApplicationStatus =
    totalReleased >= maxReleasable ? 'Fully Released' : 'Partially Released';
  return transitionApplicationStatus(applicationId, {
    targetStatus: status,
    releasedAmount: totalReleased,
    actualReleaseDate,
  });
}
