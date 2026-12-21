import { db } from '../database/db';
import { supabase } from './supabaseClient';
import {
  mapActivityToRow,
  mapAppToRow,
  mapCapitalAccountToRow,
  mapGmpToRow,
  mapIPOToRow,
  mapProfileToRow,
  mapRefundToRow,
  mapRowToActivity,
  mapRowToApp,
  mapRowToCapitalAccount,
  mapRowToGmp,
  mapRowToIPO,
  mapRowToProfile,
  mapRowToRefund,
  mapRowToSettings,
  mapRowToTx,
  mapSettingsToRow,
  mapTxToRow,
} from './supabaseMappers';

export interface SyncResult {
  pushed: number;
  pulled: number;
  syncedAt: string;
}

function assertClient() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return supabase;
}

/**
 * Push local IndexedDB records to the signed-in user's Supabase tables.
 * Skips DEMO DATA records by default so sample data never pollutes the cloud DB.
 */
export async function pushLocalToSupabase(
  userId: string,
  options: { includeDemo?: boolean } = {}
): Promise<number> {
  const client = assertClient();
  const keep = <T extends { isDemo?: boolean }>(rows: T[]) =>
    options.includeDemo ? rows : rows.filter((r) => !r.isDemo);

  const [
    settingsRow,
    capitalAccounts,
    profiles,
    ipos,
    applications,
    transactions,
    refundEvents,
    gmpHistory,
    activities,
  ] = await Promise.all([
    db.settings.get('main'),
    db.capitalAccounts.toArray(),
    db.profiles.toArray(),
    db.ipos.toArray(),
    db.applications.toArray(),
    db.capitalTransactions.toArray(),
    db.refundEvents.toArray(),
    db.gmpHistory.toArray(),
    db.activities.toArray(),
  ]);

  let pushed = 0;

  if (settingsRow) {
    const { error } = await client
      .from('user_settings')
      .upsert(mapSettingsToRow(userId, settingsRow), { onConflict: 'user_id' });
    if (error) throw new Error(`Settings sync failed: ${error.message}`);
    pushed += 1;
  }

  const tables: Array<{ name: string; rows: Record<string, any>[] }> = [
    {
      name: 'capital_accounts',
      rows: capitalAccounts.map((r) => mapCapitalAccountToRow(userId, r)),
    },
    {
      name: 'demat_profiles',
      rows: keep(profiles).map((r) => mapProfileToRow(userId, r)),
    },
    {
      name: 'ipos',
      rows: keep(ipos).map((r) => mapIPOToRow(userId, r)),
    },
    {
      name: 'applications',
      rows: keep(applications).map((r) => mapAppToRow(userId, r)),
    },
    {
      name: 'capital_transactions',
      rows: keep(transactions).map((r) => mapTxToRow(userId, r)),
    },
    {
      name: 'refund_events',
      rows: keep(refundEvents).map((r) => mapRefundToRow(userId, r)),
    },
    {
      name: 'gmp_history',
      rows: gmpHistory.map((r) => mapGmpToRow(userId, r)),
    },
    {
      name: 'activity_logs',
      rows: keep(activities).map((r) => mapActivityToRow(userId, r)),
    },
  ];

  for (const t of tables) {
    if (t.rows.length === 0) continue;
    const { error } = await client
      .from(t.name)
      .upsert(t.rows, { onConflict: 'user_id,id' });
    if (error) throw new Error(`${t.name} sync failed: ${error.message}`);
    pushed += t.rows.length;
  }

  return pushed;
}

/**
 * Pull all records for the signed-in user from Supabase and upsert into local Dexie.
 * Local-first IndexedDB remains the instant UI read cache so offline usage keeps working.
 */
export async function pullSupabaseToLocal(): Promise<number> {
  const client = assertClient();

  const [
    settingsRes,
    capRes,
    profRes,
    ipoRes,
    appRes,
    txRes,
    refRes,
    gmpRes,
    actRes,
  ] = await Promise.all([
    client.from('user_settings').select('*').maybeSingle(),
    client.from('capital_accounts').select('*'),
    client.from('demat_profiles').select('*'),
    client.from('ipos').select('*'),
    client.from('applications').select('*'),
    client.from('capital_transactions').select('*'),
    client.from('refund_events').select('*'),
    client.from('gmp_history').select('*'),
    client.from('activity_logs').select('*'),
  ]);

  for (const r of [
    settingsRes,
    capRes,
    profRes,
    ipoRes,
    appRes,
    txRes,
    refRes,
    gmpRes,
    actRes,
  ]) {
    if (r.error) throw new Error(`Cloud pull failed: ${r.error.message}`);
  }

  let pulled = 0;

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
      db.gmpHistory,
      db.activities,
    ],
    async () => {
      if (settingsRes.data) {
        const remote = mapRowToSettings(settingsRes.data);
        const local = await db.settings.get('main');
        if (!local || remote.updatedAt >= local.updatedAt) {
          await db.settings.put(remote);
        }
        pulled += 1;
      }
      if (capRes.data?.length) {
        await db.capitalAccounts.bulkPut(capRes.data.map(mapRowToCapitalAccount));
        pulled += capRes.data.length;
      }
      if (profRes.data?.length) {
        await db.profiles.bulkPut(profRes.data.map(mapRowToProfile));
        pulled += profRes.data.length;
      }
      if (ipoRes.data?.length) {
        await db.ipos.bulkPut(ipoRes.data.map(mapRowToIPO));
        pulled += ipoRes.data.length;
      }
      if (appRes.data?.length) {
        await db.applications.bulkPut(appRes.data.map(mapRowToApp));
        pulled += appRes.data.length;
      }
      if (txRes.data?.length) {
        await db.capitalTransactions.bulkPut(txRes.data.map(mapRowToTx));
        pulled += txRes.data.length;
      }
      if (refRes.data?.length) {
        await db.refundEvents.bulkPut(refRes.data.map(mapRowToRefund));
        pulled += refRes.data.length;
      }
      if (gmpRes.data?.length) {
        await db.gmpHistory.bulkPut(gmpRes.data.map(mapRowToGmp));
        pulled += gmpRes.data.length;
      }
      if (actRes.data?.length) {
        await db.activities.bulkPut(actRes.data.map(mapRowToActivity));
        pulled += actRes.data.length;
      }
    }
  );

  return pulled;
}

/**
 * Full two-way sync: push local real records up, then pull cloud state back down.
 */
export async function syncWithSupabase(userId: string): Promise<SyncResult> {
  const pushed = await pushLocalToSupabase(userId);
  const pulled = await pullSupabaseToLocal();
  const syncedAt = new Date().toISOString();
  try {
    localStorage.setItem('ipo-os-last-cloud-sync', syncedAt);
  } catch {
    // ignore storage quota errors
  }
  return { pushed, pulled, syncedAt };
}

/**
 * Permanently delete a record by id from a Supabase table when deleted locally.
 */
export async function deleteRemoteRow(
  table:
    | 'demat_profiles'
    | 'ipos'
    | 'applications'
    | 'refund_events'
    | 'capital_transactions',
  userId: string,
  id: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from(table)
    .delete()
    .eq('user_id', userId)
    .eq('id', id);
  if (error) {
    // Non-fatal; local delete succeeded and user can retry sync
    console.warn(`Remote delete on ${table} failed:`, error.message);
  }
}
