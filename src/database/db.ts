import Dexie, { type Table } from 'dexie';
import type {
  ActivityLog,
  AppNotification,
  CalendarEvent,
  CapitalAccount,
  CapitalTransaction,
  DematProfile,
  GMPEntry,
  IPOApplication,
  IPOIssue,
  RefundEvent,
  UserSettings,
} from '../types/domain';
import { todayISO, uid } from '../utils/format';

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'main',
  totalCapital: 120000,
  currency: 'INR',
  dateFormat: 'DD MMM YYYY',
  theme: 'dark',
  workerUrl: '',
  gmpEnabled: true,
  gmpLegalAcknowledged: false,
  gmpPollIntervalMinutes: 0,
  providerName: 'IPO Guru',
  defaultBroker: 'Groww',
  defaultLots: 1,
  notificationsEnabled: true,
  backupReminderDays: 14,
  sidebarCollapsed: false,
  demoDataLoaded: false,
  updatedAt: new Date().toISOString(),
};

export class IPOCapitalDB extends Dexie {
  settings!: Table<UserSettings, string>;
  capitalAccounts!: Table<CapitalAccount, string>;
  profiles!: Table<DematProfile, string>;
  ipos!: Table<IPOIssue, string>;
  applications!: Table<IPOApplication, string>;
  capitalTransactions!: Table<CapitalTransaction, string>;
  refundEvents!: Table<RefundEvent, string>;
  calendarEvents!: Table<CalendarEvent, string>;
  gmpHistory!: Table<GMPEntry, string>;
  notifications!: Table<AppNotification, string>;
  activities!: Table<ActivityLog, string>;

  constructor() {
    super('ipo-capital-os');

    // Legacy v1 schema kept for smooth migration of existing local records
    this.version(1).stores({
      profiles: 'id,nickname,status',
      ipos: 'id,name,status,open,close',
      applications: 'id,ipoId,accountId,status,refundDate',
      settings: 'id',
      activities: 'id,date',
    });

    this.version(2)
      .stores({
        settings: 'id',
        capitalAccounts: 'id,isPrimary',
        profiles: 'id,nickname,status,broker',
        ipos: 'id,name,category,status,openDate,closeDate,listingDate',
        applications:
          'id,ipoId,accountId,status,applicationDate,expectedRefundDate,listingDate',
        capitalTransactions: 'id,applicationId,type,timestamp,idempotencyKey',
        refundEvents: 'id,applicationId,ipoId,accountId,status,expectedDate',
        calendarEvents: 'id,type,date,ipoId,applicationId',
        gmpHistory: 'id,ipoId,recordedAt',
        notifications: 'id,kind,severity,read,dismissed,dedupeKey',
        activities: 'id,date,entityType,entityId',
      })
      .upgrade(async (tx) => {
        const now = new Date().toISOString();

        // Migrate legacy settings
        const oldSettings = await tx.table('settings').get('main');
        if (oldSettings && oldSettings.totalCapital === undefined) {
          await tx.table('settings').put({
            ...DEFAULT_SETTINGS,
            totalCapital: Number(oldSettings.total ?? 120000),
            theme: oldSettings.theme === 'light' ? 'light' : 'dark',
            workerUrl: localStorage.getItem('ipo-worker-url') || '',
            updatedAt: now,
          });
        }

        // Migrate legacy profiles
        const profiles = await tx.table('profiles').toArray();
        for (const p of profiles) {
          if (p.createdAt === undefined) {
            await tx.table('profiles').put({
              id: p.id,
              nickname: p.nickname || 'Account',
              holder: p.holder || 'Holder',
              broker: p.broker || 'Groww',
              maskedPan: p.maskedPan ?? p.pan ?? '',
              maskedDematId: p.maskedDematId ?? p.demat ?? '',
              bankRef: p.bankRef ?? '',
              status: p.status === 'Inactive' ? 'Inactive' : 'Active',
              notes: p.notes || '',
              createdAt: now,
              updatedAt: now,
            });
          }
        }

        // Migrate legacy IPOs
        const ipos = await tx.table('ipos').toArray();
        for (const i of ipos) {
          if (i.priceMax === undefined) {
            await tx.table('ipos').put({
              id: i.id,
              name: i.name || 'Unnamed IPO',
              company: i.company || i.name || '',
              exchange: i.exchange || 'NSE',
              category: i.category === 'SME' ? 'SME' : 'Mainboard',
              priceMax: Number(i.price ?? i.priceMax ?? 0),
              lotSize: Number(i.lot ?? i.lotSize ?? 0),
              retailMinLots: 1,
              openDate: i.open ?? i.openDate ?? '',
              closeDate: i.close ?? i.closeDate ?? '',
              allotmentDate: i.allotment ?? i.allotmentDate ?? '',
              refundDate: i.refund ?? i.refundDate ?? '',
              listingDate: i.listing ?? i.listingDate ?? '',
              status: i.status || 'Unknown',
              gmpPrice: i.gmp ?? i.gmpPrice,
              gmpFreshness: i.gmp != null ? 'Stale' : 'Unavailable',
              source: i.source || 'Manual entry',
              updatedAt: now,
            });
          }
        }

        // Migrate legacy applications
        const apps = await tx.table('applications').toArray();
        for (const a of apps) {
          if (a.blockedAmount === undefined) {
            const amount = Number(a.amount || 0);
            const issuePrice = Number(a.price ?? a.issuePrice ?? 0);
            const lotSize = Number(a.lot ?? a.lotSize ?? 0);
            const lots = Number(a.lots || 1);
            const calc = issuePrice * lotSize * lots;
            await tx.table('applications').put({
              id: a.id,
              ipoId: a.ipoId,
              accountId: a.accountId,
              broker: a.broker || 'Groww',
              applicationDate: a.date ?? a.applicationDate ?? todayISO(),
              retailCategory: 'Retail Individual',
              lots,
              issuePrice,
              lotSize,
              calculatedAmount: calc || amount,
              amount,
              amountOverridden: calc > 0 && calc !== amount,
              expectedAllotmentDate: a.expectedAllotmentDate || '',
              expectedRefundDate: a.refundDate ?? a.expectedRefundDate ?? '',
              listingDate: a.listingDate || '',
              submittedThroughBroker: Boolean(a.submitted),
              upiMandateStatus:
                a.mandate === 'Yes' || a.mandate === 'No' ? a.mandate : 'Pending',
              upiMandateAmount: amount,
              status: a.status || 'Recorded – Not Yet Applied',
              blockedAmount: Number(a.blocked || 0),
              debitedAmount: Number(a.debit || 0),
              releasedAmount: Number(a.released || 0),
              sharesAllotted: Number(a.shares || 0),
              notes: a.notes || '',
              createdAt: now,
              updatedAt: now,
            });
          }
        }

        // Ensure primary capital account exists
        const existingCap = await tx.table('capitalAccounts').count();
        if (existingCap === 0) {
          const settingsRow = await tx.table('settings').get('main');
          await tx.table('capitalAccounts').put({
            id: 'primary',
            name: 'Primary IPO Capital Pool',
            balance: Number(settingsRow?.totalCapital ?? 120000),
            isPrimary: true,
            notes: 'Tracked pool of capital across personal Demat accounts.',
            updatedAt: now,
          });
        }
      });
  }
}

export const db = new IPOCapitalDB();

export async function ensureInitialRecords(): Promise<UserSettings> {
  const existing = await db.settings.get('main');
  if (existing) return existing;
  const legacyUrl =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('ipo-worker-url') || ''
      : '';
  const created: UserSettings = {
    ...DEFAULT_SETTINGS,
    workerUrl: legacyUrl,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put(created);
  await db.capitalAccounts.put({
    id: 'primary',
    name: 'Primary IPO Capital Pool',
    balance: created.totalCapital,
    isPrimary: true,
    notes: 'Manual tracked balance (not synced with bank).',
    updatedAt: created.updatedAt,
  });
  await db.capitalTransactions.put({
    id: uid('tx'),
    type: 'CAPITAL_SET',
    amount: created.totalCapital,
    deltaAvailable: created.totalCapital,
    deltaReserved: 0,
    deltaBlocked: 0,
    deltaDebited: 0,
    note: 'Initial tracked capital setup',
    timestamp: created.updatedAt,
    idempotencyKey: 'initial-capital-setup',
  });
  return created;
}

export interface FullBackupPayload {
  schemaVersion: 2;
  exportedAt: string;
  app: 'IPO CAPITAL OS';
  data: {
    settings: UserSettings[];
    capitalAccounts: CapitalAccount[];
    profiles: DematProfile[];
    ipos: IPOIssue[];
    applications: IPOApplication[];
    capitalTransactions: CapitalTransaction[];
    refundEvents: RefundEvent[];
    calendarEvents: CalendarEvent[];
    gmpHistory: GMPEntry[];
    notifications: AppNotification[];
    activities: ActivityLog[];
  };
}

export async function exportFullBackup(): Promise<FullBackupPayload> {
  const [
    settings,
    capitalAccounts,
    profiles,
    ipos,
    applications,
    capitalTransactions,
    refundEvents,
    calendarEvents,
    gmpHistory,
    notifications,
    activities,
  ] = await Promise.all([
    db.settings.toArray(),
    db.capitalAccounts.toArray(),
    db.profiles.toArray(),
    db.ipos.toArray(),
    db.applications.toArray(),
    db.capitalTransactions.toArray(),
    db.refundEvents.toArray(),
    db.calendarEvents.toArray(),
    db.gmpHistory.toArray(),
    db.notifications.toArray(),
    db.activities.toArray(),
  ]);

  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    app: 'IPO CAPITAL OS',
    data: {
      settings,
      capitalAccounts,
      profiles,
      ipos,
      applications,
      capitalTransactions,
      refundEvents,
      calendarEvents,
      gmpHistory,
      notifications,
      activities,
    },
  };
}

export async function restoreFullBackup(raw: unknown): Promise<{
  profiles: number;
  ipos: number;
  applications: number;
}> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }
  const obj = raw as Record<string, any>;
  // Support both v2 wrapped format and v1 flat format
  const d = obj.data && typeof obj.data === 'object' ? obj.data : obj;
  const now = new Date().toISOString();

  await db.transaction(
    'rw',
    [
      db.settings,
      db.capitalAccounts,
      db.profiles,
      db.ipos,
      db.applications,
      db.capitalTransactions,
      db.refundEvents,
      db.calendarEvents,
      db.gmpHistory,
      db.notifications,
      db.activities,
    ],
    async () => {
      if (Array.isArray(d.settings) && d.settings.length > 0) {
        const mapped = d.settings.map((s: any) => ({
          ...DEFAULT_SETTINGS,
          ...s,
          totalCapital: Number(s.totalCapital ?? s.total ?? 120000),
          updatedAt: s.updatedAt || now,
        }));
        await db.settings.bulkPut(mapped);
      }
      if (Array.isArray(d.capitalAccounts)) {
        await db.capitalAccounts.bulkPut(d.capitalAccounts);
      }
      if (Array.isArray(d.profiles)) {
        const mapped: DematProfile[] = d.profiles.map((p: any) => ({
          id: p.id || uid('acc'),
          nickname: String(p.nickname || 'Account'),
          holder: String(p.holder || 'Holder'),
          broker: String(p.broker || 'Groww'),
          maskedPan: p.maskedPan ?? p.pan ?? '',
          maskedDematId: p.maskedDematId ?? p.demat ?? '',
          bankRef: p.bankRef ?? '',
          status: p.status === 'Inactive' ? 'Inactive' : 'Active',
          notes: p.notes || '',
          isDemo: Boolean(p.isDemo),
          createdAt: p.createdAt || now,
          updatedAt: p.updatedAt || now,
        }));
        await db.profiles.bulkPut(mapped);
      }
      if (Array.isArray(d.ipos)) {
        const mapped: IPOIssue[] = d.ipos.map((i: any) => ({
          id: i.id || uid('ipo'),
          name: String(i.name || 'Unnamed IPO'),
          company: String(i.company || i.name || ''),
          exchange: String(i.exchange || 'NSE'),
          category: i.category === 'SME' ? 'SME' : 'Mainboard',
          priceMin: i.priceMin != null ? Number(i.priceMin) : undefined,
          priceMax: Number(i.priceMax ?? i.price ?? 0),
          lotSize: Number(i.lotSize ?? i.lot ?? 0),
          retailMinLots: Number(i.retailMinLots || 1),
          retailMaxLots: i.retailMaxLots != null ? Number(i.retailMaxLots) : undefined,
          retailMaxAmount:
            i.retailMaxAmount != null ? Number(i.retailMaxAmount) : undefined,
          openDate: i.openDate ?? i.open ?? '',
          closeDate: i.closeDate ?? i.close ?? '',
          allotmentDate: i.allotmentDate ?? i.allotment ?? '',
          refundDate: i.refundDate ?? i.refund ?? '',
          listingDate: i.listingDate ?? i.listing ?? '',
          status: i.status || 'Unknown',
          subscriptionRetail:
            i.subscriptionRetail != null ? Number(i.subscriptionRetail) : undefined,
          subscriptionTotal:
            i.subscriptionTotal != null ? Number(i.subscriptionTotal) : undefined,
          gmpPrice: i.gmpPrice ?? i.gmp,
          gmpPrevPrice: i.gmpPrevPrice,
          gmpUpdatedAt: i.gmpUpdatedAt,
          gmpFreshness: i.gmpFreshness || 'Unavailable',
          providerWebUrl: i.providerWebUrl,
          source: String(i.source || 'Restored backup'),
          isDemo: Boolean(i.isDemo),
          updatedAt: i.updatedAt || now,
        }));
        await db.ipos.bulkPut(mapped);
      }
      if (Array.isArray(d.applications)) {
        const mapped: IPOApplication[] = d.applications.map((a: any) => {
          const amount = Number(a.amount || 0);
          return {
            id: a.id || uid('app'),
            ipoId: a.ipoId,
            accountId: a.accountId,
            broker: String(a.broker || 'Groww'),
            applicationDate: a.applicationDate ?? a.date ?? todayISO(),
            retailCategory: a.retailCategory || 'Retail Individual',
            lots: Number(a.lots || 1),
            issuePrice: Number(a.issuePrice ?? a.price ?? 0),
            lotSize: Number(a.lotSize ?? a.lot ?? 0),
            calculatedAmount: Number(a.calculatedAmount ?? amount),
            amount,
            amountOverridden: Boolean(a.amountOverridden),
            expectedAllotmentDate: a.expectedAllotmentDate || '',
            expectedRefundDate: a.expectedRefundDate ?? a.refundDate ?? '',
            listingDate: a.listingDate || '',
            submittedThroughBroker: Boolean(a.submittedThroughBroker ?? a.submitted),
            upiMandateStatus:
              a.upiMandateStatus ??
              (a.mandate === 'Yes' || a.mandate === 'No' ? a.mandate : 'Pending'),
            upiMandateAmount: Number(a.upiMandateAmount ?? amount),
            applicationRef: a.applicationRef || '',
            status: a.status || 'Recorded – Not Yet Applied',
            blockedAmount: Number(a.blockedAmount ?? a.blocked ?? 0),
            debitedAmount: Number(a.debitedAmount ?? a.debit ?? 0),
            releasedAmount: Number(a.releasedAmount ?? a.released ?? 0),
            sharesAllotted: Number(a.sharesAllotted ?? a.shares ?? 0),
            listingSellPrice: a.listingSellPrice,
            realizedPnL: a.realizedPnL,
            actualReleaseDate: a.actualReleaseDate,
            notes: String(a.notes || ''),
            isDemo: Boolean(a.isDemo),
            createdAt: a.createdAt || now,
            updatedAt: a.updatedAt || now,
          };
        });
        await db.applications.bulkPut(mapped);
      }
      if (Array.isArray(d.capitalTransactions)) {
        await db.capitalTransactions.bulkPut(d.capitalTransactions);
      }
      if (Array.isArray(d.refundEvents)) {
        await db.refundEvents.bulkPut(d.refundEvents);
      }
      if (Array.isArray(d.calendarEvents)) {
        await db.calendarEvents.bulkPut(d.calendarEvents);
      }
      if (Array.isArray(d.gmpHistory)) {
        await db.gmpHistory.bulkPut(d.gmpHistory);
      }
      if (Array.isArray(d.notifications)) {
        await db.notifications.bulkPut(d.notifications);
      }
      if (Array.isArray(d.activities)) {
        await db.activities.bulkPut(d.activities);
      }
    }
  );

  return {
    profiles: Array.isArray(d.profiles) ? d.profiles.length : 0,
    ipos: Array.isArray(d.ipos) ? d.ipos.length : 0,
    applications: Array.isArray(d.applications) ? d.applications.length : 0,
  };
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.settings,
      db.capitalAccounts,
      db.profiles,
      db.ipos,
      db.applications,
      db.capitalTransactions,
      db.refundEvents,
      db.calendarEvents,
      db.gmpHistory,
      db.notifications,
      db.activities,
    ],
    async () => {
      await Promise.all([
        db.settings.clear(),
        db.capitalAccounts.clear(),
        db.profiles.clear(),
        db.ipos.clear(),
        db.applications.clear(),
        db.capitalTransactions.clear(),
        db.refundEvents.clear(),
        db.calendarEvents.clear(),
        db.gmpHistory.clear(),
        db.notifications.clear(),
        db.activities.clear(),
      ]);
    }
  );
  await ensureInitialRecords();
}
