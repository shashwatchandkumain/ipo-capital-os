export type ThemeMode = 'dark' | 'light';

export type IPOCategory = 'Mainboard' | 'SME';

export type IPOStatus = 'Open' | 'Upcoming' | 'Closed' | 'Listed' | 'Unknown';

export type AccountStatus = 'Active' | 'Inactive';

export type UPIMandateStatus = 'Yes' | 'No' | 'Pending';

export type ApplicationStatus =
  | 'Draft'
  | 'Recorded – Not Yet Applied'
  | 'Applied Through Broker'
  | 'UPI Mandate Pending'
  | 'UPI Mandate Approved'
  | 'Funds Blocked'
  | 'Allotment Pending'
  | 'Allotted'
  | 'Partially Allotted'
  | 'Not Allotted'
  | 'Refund Pending'
  | 'Partially Released'
  | 'Fully Released'
  | 'Completed';

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'Draft',
  'Recorded – Not Yet Applied',
  'Applied Through Broker',
  'UPI Mandate Pending',
  'UPI Mandate Approved',
  'Funds Blocked',
  'Allotment Pending',
  'Allotted',
  'Partially Allotted',
  'Not Allotted',
  'Refund Pending',
  'Partially Released',
  'Fully Released',
  'Completed',
] as const;

export const RESERVED_STATUSES: readonly ApplicationStatus[] = [
  'Draft',
  'Recorded – Not Yet Applied',
  'Applied Through Broker',
  'UPI Mandate Pending',
] as const;

export const BLOCKED_STATUSES: readonly ApplicationStatus[] = [
  'UPI Mandate Approved',
  'Funds Blocked',
  'Allotment Pending',
  'Allotted',
  'Partially Allotted',
  'Not Allotted',
  'Refund Pending',
  'Partially Released',
] as const;

export interface UserSettings {
  id: 'main';
  totalCapital: number;
  currency: 'INR';
  dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'DD/MM/YYYY';
  theme: ThemeMode;
  workerUrl: string;
  gmpEnabled: boolean;
  gmpLegalAcknowledged: boolean;
  gmpPollIntervalMinutes: number;
  providerName: string;
  defaultBroker: string;
  defaultLots: number;
  notificationsEnabled: boolean;
  backupReminderDays: number;
  lastBackupAt?: string;
  lastSyncAt?: string;
  sidebarCollapsed: boolean;
  demoDataLoaded: boolean;
  updatedAt: string;
}

export interface CapitalAccount {
  id: string;
  name: string;
  balance: number;
  isPrimary: boolean;
  notes?: string;
  updatedAt: string;
}

export interface DematProfile {
  id: string;
  nickname: string;
  holder: string;
  broker: string;
  maskedPan?: string;
  maskedDematId?: string;
  bankRef?: string;
  status: AccountStatus;
  notes?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IPOIssue {
  id: string;
  name: string;
  company: string;
  exchange: string;
  category: IPOCategory;
  priceMin?: number;
  priceMax: number;
  lotSize: number;
  retailMinLots: number;
  retailMaxLots?: number;
  retailMaxAmount?: number;
  openDate: string;
  closeDate: string;
  allotmentDate: string;
  refundDate: string;
  listingDate: string;
  status: IPOStatus;
  subscriptionRetail?: number;
  subscriptionTotal?: number;
  gmpPrice?: number;
  gmpPrevPrice?: number;
  gmpUpdatedAt?: string;
  gmpFreshness?: 'Fresh' | 'Stale' | 'Unavailable';
  providerWebUrl?: string;
  source: string;
  isDemo?: boolean;
  updatedAt: string;
}

export interface IPOApplication {
  id: string;
  ipoId: string;
  accountId: string;
  broker: string;
  applicationDate: string;
  retailCategory: 'Retail Individual' | 'Employee' | 'Shareholder' | 'Other';
  lots: number;
  issuePrice: number;
  lotSize: number;
  calculatedAmount: number;
  amount: number;
  amountOverridden: boolean;
  expectedAllotmentDate: string;
  expectedRefundDate: string;
  listingDate: string;
  submittedThroughBroker: boolean;
  upiMandateStatus: UPIMandateStatus;
  upiMandateAmount: number;
  applicationRef?: string;
  status: ApplicationStatus;
  blockedAmount: number;
  debitedAmount: number;
  releasedAmount: number;
  sharesAllotted: number;
  listingSellPrice?: number;
  realizedPnL?: number;
  actualReleaseDate?: string;
  notes: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType =
  | 'CAPITAL_SET'
  | 'MANUAL_ADJUSTMENT'
  | 'RESERVE'
  | 'BLOCK'
  | 'ALLOTMENT_DEBIT'
  | 'REFUND_RELEASE'
  | 'RELEASE_RESERVATION'
  | 'STATUS_UPDATE'
  | 'REVERSAL';

export interface CapitalTransaction {
  id: string;
  applicationId?: string;
  type: TransactionType;
  amount: number;
  deltaAvailable: number;
  deltaReserved: number;
  deltaBlocked: number;
  deltaDebited: number;
  note: string;
  timestamp: string;
  idempotencyKey?: string;
  isDemo?: boolean;
}

export interface RefundEvent {
  id: string;
  applicationId: string;
  ipoId: string;
  accountId: string;
  expectedAmount: number;
  actualAmount: number;
  expectedDate: string;
  actualDate?: string;
  status: 'Expected' | 'Pending' | 'Partially Released' | 'Released' | 'Overdue';
  notes?: string;
  isDemo?: boolean;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  type:
    | 'IPO_OPEN'
    | 'IPO_CLOSE'
    | 'ALLOTMENT'
    | 'REFUND_EXPECTED'
    | 'REFUND_ACTUAL'
    | 'LISTING';
  title: string;
  subtitle: string;
  date: string;
  ipoId?: string;
  applicationId?: string;
  accountId?: string;
  amount?: number;
  isDemo?: boolean;
  updatedAt: string;
}

export interface GMPEntry {
  id: string;
  ipoId: string;
  price: number;
  prevPrice?: number;
  provider: string;
  recordedAt: string;
}

export interface AppNotification {
  id: string;
  kind:
    | 'IPO_CLOSING'
    | 'ALLOTMENT_SOON'
    | 'REFUND_APPROACHING'
    | 'REFUND_OVERDUE'
    | 'LISTING_TOMORROW'
    | 'CAPITAL_AVAILABLE'
    | 'UPI_PENDING'
    | 'BACKUP_REMINDER'
    | 'DATA_STALE';
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  date: string;
  relatedType?: 'ipo' | 'application' | 'settings';
  relatedId?: string;
  read: boolean;
  dismissed: boolean;
  dedupeKey: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  label: string;
  detail?: string;
  entityType?: 'application' | 'ipo' | 'profile' | 'capital' | 'backup' | 'sync';
  entityId?: string;
  date: string;
  isDemo?: boolean;
}

export interface CapitalBalances {
  total: number;
  available: number;
  reserved: number;
  blocked: number;
  expectedRefunds: number;
  confirmedReleased: number;
  debited: number;
}

export type PlannerFundingStatus =
  | 'Capital Available'
  | 'Capital Expected Before Closing'
  | 'Refund Confirmation Pending'
  | 'Insufficient Capital'
  | 'Account Already Used'
  | 'Manual Verification Required';

export interface RotationOpportunity {
  ipo: IPOIssue;
  requiredAmount: number;
  confirmedAvailable: number;
  expectedByClose: number;
  pendingRefundBeforeClose: number;
  suggestedAccount?: DematProfile;
  eligibleAccountsCount: number;
  fundingStatus: PlannerFundingStatus;
  recommendation: string;
  daysToClose: number;
  riskFlags: string[];
}

export interface TimelinePoint {
  date: string;
  label: string;
  confirmedAvailable: number;
  projectedWithExpectedRefunds: number;
  blocked: number;
  reserved: number;
  expectedReleaseToday: number;
  events: string[];
}
