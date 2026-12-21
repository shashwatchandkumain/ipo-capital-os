import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import {
  DEFAULT_SETTINGS,
  db,
  ensureInitialRecords,
} from '../database/db';
import {
  calculateCapitalBalances,
  generateNotifications,
} from '../finance';
import { getActiveProvider } from '../services/gmpProvider';
import { supabase } from '../services/supabaseClient';
import { syncWithSupabase } from '../services/supabaseSync';
import type {
  ActivityLog,
  AppNotification,
  CapitalBalances,
  CapitalTransaction,
  DematProfile,
  GMPEntry,
  IPOApplication,
  IPOIssue,
  RefundEvent,
  UserSettings,
} from '../types/domain';
import { uid } from '../utils/format';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info' | 'warning';
}

interface AppState {
  initialized: boolean;
  loading: boolean;
  settings: UserSettings;
  profiles: DematProfile[];
  ipos: IPOIssue[];
  applications: IPOApplication[];
  transactions: CapitalTransaction[];
  refundEvents: RefundEvent[];
  gmpHistory: GMPEntry[];
  activities: ActivityLog[];
  notifications: AppNotification[];
  dismissedNotifKeys: string[];
  readNotifKeys: string[];
  balances: CapitalBalances;
  globalQuery: string;
  syncing: boolean;
  apiMessage: string;
  apiError: string;
  authUser: User | null;
  authReady: boolean;
  cloudSyncing: boolean;
  cloudSyncError: string;
  lastCloudSyncAt: string;
  toasts: ToastItem[];
  activeModal:
    | null
    | { kind: 'application'; editing?: IPOApplication; presetIpoId?: string; presetAccountId?: string }
    | { kind: 'profile'; editing?: DematProfile }
    | { kind: 'ipo'; editing?: IPOIssue }
    | { kind: 'transition'; app: IPOApplication }
    | { kind: 'capital' };

  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;
  setGlobalQuery: (q: string) => void;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  syncFromProvider: () => Promise<void>;
  syncCloudNow: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (email: string, password: string) => Promise<string>;
  sendMagicLink: (email: string) => Promise<void>;
  signOutCloud: () => Promise<void>;
  markNotificationRead: (dedupeKey: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (dedupeKey: string) => void;
  openModal: (modal: AppState['activeModal']) => void;
  closeModal: () => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  removeToast: (id: string) => void;
}

const READ_KEY = 'ipo-os-read-notifs';
const DISMISSED_KEY = 'ipo-os-dismissed-notifs';
const CLOUD_SYNC_KEY = 'ipo-os-last-cloud-sync';

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadString(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

let authSubscriptionAttached = false;

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  loading: true,
  settings: DEFAULT_SETTINGS,
  profiles: [],
  ipos: [],
  applications: [],
  transactions: [],
  refundEvents: [],
  gmpHistory: [],
  activities: [],
  notifications: [],
  dismissedNotifKeys: loadStringArray(DISMISSED_KEY),
  readNotifKeys: loadStringArray(READ_KEY),
  balances: {
    total: 120000,
    available: 120000,
    reserved: 0,
    blocked: 0,
    expectedRefunds: 0,
    confirmedReleased: 0,
    debited: 0,
  },
  globalQuery: '',
  syncing: false,
  apiMessage: '',
  apiError: '',
  authUser: null,
  authReady: !supabase,
  cloudSyncing: false,
  cloudSyncError: '',
  lastCloudSyncAt: loadString(CLOUD_SYNC_KEY),
  toasts: [],
  activeModal: null,

  hydrate: async () => {
    set({ loading: true });
    await ensureInitialRecords();
    await get().refresh();

    if (supabase && !authSubscriptionAttached) {
      authSubscriptionAttached = true;
      const { data } = await supabase.auth.getSession();
      set({ authUser: data.session?.user ?? null, authReady: true });
      supabase.auth.onAuthStateChange((_event, session) => {
        set({ authUser: session?.user ?? null, authReady: true });
      });
    } else if (!supabase) {
      set({ authReady: true });
    }

    set({ initialized: true, loading: false });
  },

  refresh: async () => {
    const [
      settingsRow,
      profiles,
      ipos,
      applications,
      transactions,
      refundEvents,
      gmpHistory,
      activities,
    ] = await Promise.all([
      db.settings.get('main'),
      db.profiles.toArray(),
      db.ipos.toArray(),
      db.applications.toArray(),
      db.capitalTransactions.orderBy('timestamp').reverse().toArray(),
      db.refundEvents.toArray(),
      db.gmpHistory.orderBy('recordedAt').reverse().toArray(),
      db.activities.orderBy('date').reverse().limit(100).toArray(),
    ]);

    const settings = settingsRow || DEFAULT_SETTINGS;
    const balances = calculateCapitalBalances(settings.totalCapital, applications);
    const { dismissedNotifKeys, readNotifKeys } = get();

    const notifications = generateNotifications(
      ipos,
      applications,
      profiles,
      settings
    )
      .filter((n) => !dismissedNotifKeys.includes(n.dedupeKey))
      .map((n) => ({
        ...n,
        read: readNotifKeys.includes(n.dedupeKey),
      }));

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', settings.theme);
    }

    set({
      settings,
      profiles,
      ipos,
      applications,
      transactions,
      refundEvents,
      gmpHistory,
      activities,
      notifications,
      balances,
    });
  },

  setGlobalQuery: (globalQuery) => set({ globalQuery }),

  updateSettings: async (patch) => {
    const current = get().settings;
    const updated: UserSettings = {
      ...current,
      ...patch,
      id: 'main',
      updatedAt: new Date().toISOString(),
    };
    await db.settings.put(updated);
    if (typeof localStorage !== 'undefined' && patch.workerUrl !== undefined) {
      localStorage.setItem('ipo-worker-url', patch.workerUrl);
    }
    await get().refresh();
  },

  syncFromProvider: async () => {
    const { settings, pushToast, refresh } = get();
    if (!settings.gmpEnabled) {
      set({
        apiError: 'Live GMP module is disabled in Settings.',
        apiMessage: '',
      });
      return;
    }
    set({ syncing: true, apiMessage: '', apiError: '' });
    try {
      const provider = getActiveProvider();
      const { ipos, gmpEntries, fetchedAt, cacheHit, proxyLabel } =
        await provider.fetchIPOs({
          workerUrl: settings.workerUrl,
        });
      await db.transaction(
        'rw',
        [db.ipos, db.gmpHistory, db.activities, db.settings],
        async () => {
          await db.ipos.bulkPut(ipos);
          if (gmpEntries.length > 0) {
            await db.gmpHistory.bulkPut(gmpEntries);
          }
          await db.settings.put({
            ...settings,
            lastSyncAt: fetchedAt,
            updatedAt: fetchedAt,
          });
          await db.activities.add({
            id: uid('act'),
            action: 'SYNC_SUCCESS',
            label: `Refreshed ${ipos.length} IPOs from ${provider.name}`,
            detail: `${proxyLabel}${cacheHit ? ' (cached)' : ' (live fetch)'} · ${
              gmpEntries.length
                ? `${gmpEntries.length} GMP snapshots recorded.`
                : 'No GMP values returned.'
            }`,
            entityType: 'sync',
            date: fetchedAt,
          });
        }
      );
      const msg = `Synced ${ipos.length} IPO records from ${provider.name} via ${proxyLabel}${
        cacheHit ? ' (cached)' : ''
      }.`;
      set({ apiMessage: msg, apiError: '' });
      pushToast(msg, 'success');
      await refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to fetch IPO provider data.';
      set({ apiError: msg, apiMessage: '' });
      pushToast(msg, 'error');
    } finally {
      set({ syncing: false });
    }
  },

  syncCloudNow: async () => {
    const { authUser, pushToast, refresh } = get();
    if (!supabase || !authUser) {
      pushToast('Sign in to Supabase first to sync.', 'warning');
      return;
    }
    set({ cloudSyncing: true, cloudSyncError: '' });
    try {
      const result = await syncWithSupabase(authUser.id);
      set({ lastCloudSyncAt: result.syncedAt, cloudSyncError: '' });
      await refresh();
      pushToast(
        `Cloud sync complete (${result.pushed} pushed, ${result.pulled} pulled).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
      set({ cloudSyncError: msg });
      pushToast(msg, 'error');
    } finally {
      set({ cloudSyncing: false });
    }
  },

  signInWithPassword: async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    get().pushToast('Signed in to Supabase.', 'success');
  },

  signUpWithPassword: async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    if (data.session) {
      get().pushToast('Account created and signed in.', 'success');
      return 'signed-in';
    }
    get().pushToast('Check your email to confirm your account.', 'info');
    return 'confirm-email';
  },

  sendMagicLink: async (email) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    if (error) throw new Error(error.message);
    get().pushToast('Magic login link sent to your email.', 'success');
  },

  signOutCloud: async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    set({ authUser: null, cloudSyncError: '' });
    get().pushToast('Signed out. Local IndexedDB records remain on this device.', 'info');
  },

  markNotificationRead: (dedupeKey) => {
    const next = Array.from(new Set([...get().readNotifKeys, dedupeKey]));
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next.slice(-200)));
    } catch {
      // ignore
    }
    set({
      readNotifKeys: next,
      notifications: get().notifications.map((n) =>
        n.dedupeKey === dedupeKey ? { ...n, read: true } : n
      ),
    });
  },

  markAllNotificationsRead: () => {
    const allKeys = get().notifications.map((n) => n.dedupeKey);
    const next = Array.from(new Set([...get().readNotifKeys, ...allKeys]));
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next.slice(-200)));
    } catch {
      // ignore
    }
    set({
      readNotifKeys: next,
      notifications: get().notifications.map((n) => ({ ...n, read: true })),
    });
  },

  dismissNotification: (dedupeKey) => {
    const next = Array.from(new Set([...get().dismissedNotifKeys, dedupeKey]));
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next.slice(-200)));
    } catch {
      // ignore
    }
    set({
      dismissedNotifKeys: next,
      notifications: get().notifications.filter((n) => n.dedupeKey !== dedupeKey),
    });
  },

  openModal: (activeModal) => set({ activeModal }),
  closeModal: () => set({ activeModal: null }),

  pushToast: (message, tone = 'info') => {
    const id = uid('toast');
    set({ toasts: [...get().toasts, { id, message, tone }] });
    setTimeout(() => {
      get().removeToast(id);
    }, 3800);
  },

  removeToast: (id) =>
    set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
