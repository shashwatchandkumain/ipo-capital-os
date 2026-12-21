import type {
  ActivityLog,
  CapitalAccount,
  CapitalTransaction,
  DematProfile,
  GMPEntry,
  IPOApplication,
  IPOIssue,
  RefundEvent,
  UserSettings,
} from '../types/domain';
import { DEFAULT_SETTINGS } from '../database/db';

const emptyToNull = (v?: string | null): string | null =>
  v && v.trim() !== '' ? v.trim().slice(0, 10) : null;

const emptyTsToNull = (v?: string | null): string | null =>
  v && v.trim() !== '' ? v.trim() : null;

const nullToEmpty = (v?: string | null): string => v ?? '';

export function mapSettingsToRow(userId: string, s: UserSettings) {
  return {
    user_id: userId,
    total_capital: Number(s.totalCapital) || 0,
    currency: s.currency || 'INR',
    date_format: s.dateFormat || 'DD MMM YYYY',
    theme: s.theme || 'dark',
    worker_url: s.workerUrl || '',
    gmp_enabled: Boolean(s.gmpEnabled),
    gmp_legal_acknowledged: Boolean(s.gmpLegalAcknowledged),
    gmp_poll_interval_minutes: Number(s.gmpPollIntervalMinutes) || 0,
    provider_name: s.providerName || 'IPO Guru',
    default_broker: s.defaultBroker || 'Groww',
    default_lots: Math.max(1, Number(s.defaultLots) || 1),
    notifications_enabled: Boolean(s.notificationsEnabled),
    backup_reminder_days: Math.max(1, Number(s.backupReminderDays) || 14),
    last_backup_at: emptyTsToNull(s.lastBackupAt),
    last_sync_at: emptyTsToNull(s.lastSyncAt),
    sidebar_collapsed: Boolean(s.sidebarCollapsed),
    demo_data_loaded: Boolean(s.demoDataLoaded),
    updated_at: s.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToSettings(r: Record<string, any>): UserSettings {
  return {
    ...DEFAULT_SETTINGS,
    id: 'main',
    totalCapital: Number(r.total_capital ?? 120000),
    currency: 'INR',
    dateFormat: r.date_format || 'DD MMM YYYY',
    theme: r.theme === 'light' ? 'light' : 'dark',
    workerUrl: r.worker_url || '',
    gmpEnabled: Boolean(r.gmp_enabled ?? true),
    gmpLegalAcknowledged: Boolean(r.gmp_legal_acknowledged ?? false),
    gmpPollIntervalMinutes: Number(r.gmp_poll_interval_minutes ?? 0),
    providerName: r.provider_name || 'IPO Guru',
    defaultBroker: r.default_broker || 'Groww',
    defaultLots: Math.max(1, Number(r.default_lots ?? 1)),
    notificationsEnabled: Boolean(r.notifications_enabled ?? true),
    backupReminderDays: Math.max(1, Number(r.backup_reminder_days ?? 14)),
    lastBackupAt: r.last_backup_at || undefined,
    lastSyncAt: r.last_sync_at || undefined,
    sidebarCollapsed: Boolean(r.sidebar_collapsed ?? false),
    demoDataLoaded: Boolean(r.demo_data_loaded ?? false),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapCapitalAccountToRow(userId: string, c: CapitalAccount) {
  return {
    user_id: userId,
    id: c.id,
    name: c.name,
    balance: Number(c.balance) || 0,
    is_primary: Boolean(c.isPrimary),
    notes: c.notes || '',
    updated_at: c.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToCapitalAccount(r: Record<string, any>): CapitalAccount {
  return {
    id: r.id,
    name: r.name,
    balance: Number(r.balance ?? 0),
    isPrimary: Boolean(r.is_primary),
    notes: r.notes || '',
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapProfileToRow(userId: string, p: DematProfile) {
  return {
    user_id: userId,
    id: p.id,
    nickname: p.nickname,
    holder: p.holder,
    broker: p.broker,
    masked_pan: p.maskedPan || '',
    masked_demat_id: p.maskedDematId || '',
    bank_ref: p.bankRef || '',
    status: p.status,
    notes: p.notes || '',
    is_demo: Boolean(p.isDemo),
    created_at: p.createdAt || new Date().toISOString(),
    updated_at: p.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToProfile(r: Record<string, any>): DematProfile {
  return {
    id: r.id,
    nickname: r.nickname,
    holder: r.holder,
    broker: r.broker,
    maskedPan: r.masked_pan || '',
    maskedDematId: r.masked_demat_id || '',
    bankRef: r.bank_ref || '',
    status: r.status === 'Inactive' ? 'Inactive' : 'Active',
    notes: r.notes || '',
    isDemo: Boolean(r.is_demo),
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapIPOToRow(userId: string, i: IPOIssue) {
  return {
    user_id: userId,
    id: i.id,
    name: i.name,
    company: i.company || '',
    exchange: i.exchange || 'NSE / BSE',
    category: i.category,
    price_min: i.priceMin ?? null,
    price_max: Number(i.priceMax) || 0,
    lot_size: Math.max(0, Math.round(Number(i.lotSize) || 0)),
    retail_min_lots: Math.max(1, Math.round(Number(i.retailMinLots) || 1)),
    retail_max_lots: i.retailMaxLots ?? null,
    retail_max_amount: i.retailMaxAmount ?? null,
    open_date: emptyToNull(i.openDate),
    close_date: emptyToNull(i.closeDate),
    allotment_date: emptyToNull(i.allotmentDate),
    refund_date: emptyToNull(i.refundDate),
    listing_date: emptyToNull(i.listingDate),
    status: i.status || 'Unknown',
    subscription_retail: i.subscriptionRetail ?? null,
    subscription_total: i.subscriptionTotal ?? null,
    gmp_price: i.gmpPrice ?? null,
    gmp_prev_price: i.gmpPrevPrice ?? null,
    gmp_updated_at: emptyTsToNull(i.gmpUpdatedAt),
    gmp_freshness: i.gmpFreshness ?? 'Unavailable',
    provider_web_url: i.providerWebUrl ?? null,
    source: i.source || 'Manual entry',
    is_demo: Boolean(i.isDemo),
    updated_at: i.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToIPO(r: Record<string, any>): IPOIssue {
  return {
    id: r.id,
    name: r.name,
    company: r.company || '',
    exchange: r.exchange || 'NSE / BSE',
    category: r.category === 'SME' ? 'SME' : 'Mainboard',
    priceMin: r.price_min != null ? Number(r.price_min) : undefined,
    priceMax: Number(r.price_max ?? 0),
    lotSize: Number(r.lot_size ?? 0),
    retailMinLots: Number(r.retail_min_lots ?? 1),
    retailMaxLots: r.retail_max_lots != null ? Number(r.retail_max_lots) : undefined,
    retailMaxAmount:
      r.retail_max_amount != null ? Number(r.retail_max_amount) : undefined,
    openDate: nullToEmpty(r.open_date),
    closeDate: nullToEmpty(r.close_date),
    allotmentDate: nullToEmpty(r.allotment_date),
    refundDate: nullToEmpty(r.refund_date),
    listingDate: nullToEmpty(r.listing_date),
    status: r.status || 'Unknown',
    subscriptionRetail:
      r.subscription_retail != null ? Number(r.subscription_retail) : undefined,
    subscriptionTotal:
      r.subscription_total != null ? Number(r.subscription_total) : undefined,
    gmpPrice: r.gmp_price != null ? Number(r.gmp_price) : undefined,
    gmpPrevPrice: r.gmp_prev_price != null ? Number(r.gmp_prev_price) : undefined,
    gmpUpdatedAt: r.gmp_updated_at || undefined,
    gmpFreshness: r.gmp_freshness || 'Unavailable',
    providerWebUrl: r.provider_web_url || undefined,
    source: r.source || 'Manual entry',
    isDemo: Boolean(r.is_demo),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapAppToRow(userId: string, a: IPOApplication) {
  return {
    user_id: userId,
    id: a.id,
    ipo_id: a.ipoId,
    account_id: a.accountId,
    broker: a.broker || 'Groww',
    application_date: a.applicationDate,
    retail_category: a.retailCategory || 'Retail Individual',
    lots: Math.max(1, Math.round(Number(a.lots) || 1)),
    issue_price: Number(a.issuePrice) || 0,
    lot_size: Math.max(0, Math.round(Number(a.lotSize) || 0)),
    calculated_amount: Number(a.calculatedAmount) || 0,
    amount: Number(a.amount) || 0,
    amount_overridden: Boolean(a.amountOverridden),
    expected_allotment_date: emptyToNull(a.expectedAllotmentDate),
    expected_refund_date: emptyToNull(a.expectedRefundDate),
    listing_date: emptyToNull(a.listingDate),
    submitted_through_broker: Boolean(a.submittedThroughBroker),
    upi_mandate_status: a.upiMandateStatus || 'Pending',
    upi_mandate_amount: Number(a.upiMandateAmount) || 0,
    application_ref: a.applicationRef || '',
    status: a.status,
    blocked_amount: Number(a.blockedAmount) || 0,
    debited_amount: Number(a.debitedAmount) || 0,
    released_amount: Number(a.releasedAmount) || 0,
    shares_allotted: Math.max(0, Math.round(Number(a.sharesAllotted) || 0)),
    listing_sell_price: a.listingSellPrice ?? null,
    realized_pnl: a.realizedPnL ?? null,
    actual_release_date: emptyToNull(a.actualReleaseDate),
    notes: a.notes || '',
    is_demo: Boolean(a.isDemo),
    created_at: a.createdAt || new Date().toISOString(),
    updated_at: a.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToApp(r: Record<string, any>): IPOApplication {
  return {
    id: r.id,
    ipoId: r.ipo_id,
    accountId: r.account_id,
    broker: r.broker || 'Groww',
    applicationDate: nullToEmpty(r.application_date),
    retailCategory: r.retail_category || 'Retail Individual',
    lots: Number(r.lots ?? 1),
    issuePrice: Number(r.issue_price ?? 0),
    lotSize: Number(r.lot_size ?? 0),
    calculatedAmount: Number(r.calculated_amount ?? 0),
    amount: Number(r.amount ?? 0),
    amountOverridden: Boolean(r.amount_overridden),
    expectedAllotmentDate: nullToEmpty(r.expected_allotment_date),
    expectedRefundDate: nullToEmpty(r.expected_refund_date),
    listingDate: nullToEmpty(r.listing_date),
    submittedThroughBroker: Boolean(r.submitted_through_broker),
    upiMandateStatus: r.upi_mandate_status || 'Pending',
    upiMandateAmount: Number(r.upi_mandate_amount ?? 0),
    applicationRef: r.application_ref || '',
    status: r.status,
    blockedAmount: Number(r.blocked_amount ?? 0),
    debitedAmount: Number(r.debited_amount ?? 0),
    releasedAmount: Number(r.released_amount ?? 0),
    sharesAllotted: Number(r.shares_allotted ?? 0),
    listingSellPrice:
      r.listing_sell_price != null ? Number(r.listing_sell_price) : undefined,
    realizedPnL: r.realized_pnl != null ? Number(r.realized_pnl) : undefined,
    actualReleaseDate: r.actual_release_date || undefined,
    notes: r.notes || '',
    isDemo: Boolean(r.is_demo),
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapTxToRow(userId: string, t: CapitalTransaction) {
  return {
    user_id: userId,
    id: t.id,
    application_id: t.applicationId ?? null,
    type: t.type,
    amount: Number(t.amount) || 0,
    delta_available: Number(t.deltaAvailable) || 0,
    delta_reserved: Number(t.deltaReserved) || 0,
    delta_blocked: Number(t.deltaBlocked) || 0,
    delta_debited: Number(t.deltaDebited) || 0,
    note: t.note || '',
    timestamp: t.timestamp || new Date().toISOString(),
    idempotency_key: t.idempotencyKey ?? null,
    is_demo: Boolean(t.isDemo),
  };
}

export function mapRowToTx(r: Record<string, any>): CapitalTransaction {
  return {
    id: r.id,
    applicationId: r.application_id || undefined,
    type: r.type,
    amount: Number(r.amount ?? 0),
    deltaAvailable: Number(r.delta_available ?? 0),
    deltaReserved: Number(r.delta_reserved ?? 0),
    deltaBlocked: Number(r.delta_blocked ?? 0),
    deltaDebited: Number(r.delta_debited ?? 0),
    note: r.note || '',
    timestamp: r.timestamp || new Date().toISOString(),
    idempotencyKey: r.idempotency_key || undefined,
    isDemo: Boolean(r.is_demo),
  };
}

export function mapRefundToRow(userId: string, r: RefundEvent) {
  return {
    user_id: userId,
    id: r.id,
    application_id: r.applicationId,
    ipo_id: r.ipoId,
    account_id: r.accountId,
    expected_amount: Number(r.expectedAmount) || 0,
    actual_amount: Number(r.actualAmount) || 0,
    expected_date: emptyToNull(r.expectedDate),
    actual_date: emptyToNull(r.actualDate),
    status: r.status,
    notes: r.notes || '',
    is_demo: Boolean(r.isDemo),
    updated_at: r.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToRefund(r: Record<string, any>): RefundEvent {
  return {
    id: r.id,
    applicationId: r.application_id,
    ipoId: r.ipo_id,
    accountId: r.account_id,
    expectedAmount: Number(r.expected_amount ?? 0),
    actualAmount: Number(r.actual_amount ?? 0),
    expectedDate: nullToEmpty(r.expected_date),
    actualDate: r.actual_date || undefined,
    status: r.status,
    notes: r.notes || '',
    isDemo: Boolean(r.is_demo),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export function mapGmpToRow(userId: string, g: GMPEntry) {
  return {
    user_id: userId,
    id: g.id,
    ipo_id: g.ipoId,
    price: Number(g.price) || 0,
    prev_price: g.prevPrice ?? null,
    provider: g.provider,
    recorded_at: g.recordedAt || new Date().toISOString(),
  };
}

export function mapRowToGmp(r: Record<string, any>): GMPEntry {
  return {
    id: r.id,
    ipoId: r.ipo_id,
    price: Number(r.price ?? 0),
    prevPrice: r.prev_price != null ? Number(r.prev_price) : undefined,
    provider: r.provider,
    recordedAt: r.recorded_at || new Date().toISOString(),
  };
}

export function mapActivityToRow(userId: string, a: ActivityLog) {
  return {
    user_id: userId,
    id: a.id,
    action: a.action,
    label: a.label,
    detail: a.detail || '',
    entity_type: a.entityType ?? null,
    entity_id: a.entityId ?? null,
    date: a.date || new Date().toISOString(),
    is_demo: Boolean(a.isDemo),
  };
}

export function mapRowToActivity(r: Record<string, any>): ActivityLog {
  return {
    id: r.id,
    action: r.action,
    label: r.label,
    detail: r.detail || '',
    entityType: r.entity_type || undefined,
    entityId: r.entity_id || undefined,
    date: r.date || new Date().toISOString(),
    isDemo: Boolean(r.is_demo),
  };
}
