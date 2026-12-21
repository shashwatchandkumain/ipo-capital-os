import { useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog, PageHeader } from '../../components/ui';
import { CloudSyncCard } from './CloudSyncCard';
import {
  clearAllLocalData,
  exportFullBackup,
  restoreFullBackup,
} from '../../database/db';
import { buildAccountSummaries } from '../../finance';
import { updateTotalCapital } from '../../services/appService';
import { loadDemoData, removeDemoData } from '../../services/demoData';
import { useAppStore } from '../../store/useAppStore';
import {
  csvEscape,
  downloadBlob,
  formatINR,
  formatTimestamp,
} from '../../utils/format';

export function SettingsPage() {
  const {
    settings,
    balances,
    profiles,
    applications,
    updateSettings,
    refresh,
    pushToast,
  } = useAppStore();

  const [capitalInput, setCapitalInput] = useState(String(balances.total));
  const [capitalNote, setCapitalNote] = useState('');
  const [workerUrl, setWorkerUrl] = useState(settings.workerUrl);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSaveCapital = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(capitalInput);
    if (!Number.isFinite(num) || num < 0) {
      pushToast('Enter a valid non-negative capital amount.', 'error');
      return;
    }
    await updateTotalCapital(num, capitalNote || 'Updated in Settings', 'CAPITAL_SET');
    setCapitalNote('');
    await refresh();
    pushToast(`Total tracked capital set to ${formatINR(num)}.`, 'success');
  };

  const handleBackupJson = async () => {
    const payload = await exportFullBackup();
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `ipo-capital-os-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    await updateSettings({ lastBackupAt: new Date().toISOString() });
    pushToast('Exported complete JSON backup.', 'success');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = await restoreFullBackup(parsed);
      await refresh();
      pushToast(
        `Restored ${res.profiles} accounts, ${res.ipos} IPOs, ${res.applications} applications.`,
        'success'
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to read JSON backup file.',
        'error'
      );
    }
    e.target.value = '';
  };

  const handleExportAccountSummaries = () => {
    const rows = buildAccountSummaries(profiles, applications);
    const headers = [
      'Account Nickname',
      'Holder',
      'Broker',
      'Status',
      'Total Applications',
      'Total Applied Capital',
      'Currently Blocked',
      'Pending Refunds',
      'Successful Allotments',
      'Total Shares Allotted',
      'Realized PnL',
    ];
    const data = rows.map((r) => [
      r.profile.nickname,
      r.profile.holder,
      r.profile.broker,
      r.profile.status,
      r.totalApplications,
      r.totalAppliedCapital,
      r.currentlyBlocked,
      r.pendingRefunds,
      r.successfulAllotments,
      r.totalSharesAllotted,
      r.realizedPnL,
    ]);
    const csv = [headers, ...data]
      .map((r) => r.map(csvEscape).join(','))
      .join('\n');
    downloadBlob(csv, 'ipo-capital-os-accounts.csv', 'text/csv;charset=utf-8');
    pushToast('Exported Demat account summaries to CSV.', 'success');
  };

  const handleClearAll = async () => {
    await clearAllLocalData();
    setConfirmClear(false);
    await refresh();
    setCapitalInput('120000');
    pushToast('All local browser records cleared.', 'info');
  };

  return (
    <div>
      <PageHeader
        eyebrow="PREFERENCES, BACKUPS & API ADAPTER"
        title="Settings"
        subtitle="Configure tracked capital, appearance, notifications, Cloudflare Worker live-data proxy, and JSON/CSV backups."
      />

      <div className="alert alert-blue">
        <ShieldCheck size={16} />
        <span>
          <strong>Local-first storage notice:</strong> All personal records live
          inside this browser&apos;s IndexedDB database. Data is device- and
          browser-specific and is <strong>not</strong> synced automatically.
          Export JSON backups regularly and never commit backup files to GitHub.
        </span>
      </div>

      <CloudSyncCard />

      <div className="grid-2">
        {/* Capital Configuration */}
        <section className="card">
          <h3 className="card-title">Total Tracked Capital</h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            Currency: INR (₹) · Labeled as tracked capital, not a verified bank
            balance.
          </p>
          <form onSubmit={handleSaveCapital}>
            <div className="field">
              <label className="field-label">Total capital pool (₹)</label>
              <input
                className="input tabular"
                type="number"
                min="0"
                value={capitalInput}
                onChange={(e) => setCapitalInput(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="field-label">Audit note (optional)</label>
              <input
                className="input"
                value={capitalNote}
                onChange={(e) => setCapitalNote(e.target.value)}
                placeholder="e.g. Monthly capital addition"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Save Capital Pool
            </button>
          </form>
        </section>

        {/* Preferences & Appearance */}
        <section className="card">
          <h3 className="card-title">Preferences & Appearance</h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            Lightweight preferences stored locally on this device.
          </p>
          <div className="form-row">
            <div className="field">
              <label className="field-label">Theme</label>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  updateSettings({
                    theme: settings.theme === 'dark' ? 'light' : 'dark',
                  })
                }
              >
                {settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                Switch to {settings.theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
            <div className="field">
              <label className="field-label">Date format</label>
              <select
                className="select"
                value={settings.dateFormat}
                onChange={(e) =>
                  updateSettings({
                    dateFormat: e.target.value as typeof settings.dateFormat,
                  })
                }
              >
                <option value="DD MMM YYYY">DD MMM YYYY</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label className="field-label">Default broker</label>
              <input
                className="input"
                value={settings.defaultBroker}
                onChange={(e) =>
                  updateSettings({ defaultBroker: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label className="field-label">Default retail lots</label>
              <input
                className="input"
                type="number"
                min="1"
                value={settings.defaultLots}
                onChange={(e) =>
                  updateSettings({
                    defaultLots: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
          </div>
          <label
            className="flex-row"
            style={{ fontSize: 12.5, cursor: 'pointer', marginTop: 6 }}
          >
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) =>
                updateSettings({ notificationsEnabled: e.target.checked })
              }
            />
            Enable in-app reminders (closing, allotment, overdue refunds)
          </label>
        </section>

        {/* GMP Provider Proxy */}
        <section className="card">
          <h3 className="card-title">GMP & Live IPO Provider Proxy</h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            API keys NEVER belong in frontend code. By default, live sync uses
            the built-in Supabase Edge Function (<code>ipo-guru-proxy</code>)
            reading <code>IPOGURU_API_KEY</code> from Supabase Secrets. Optionally
            override with a Cloudflare Worker URL below.
          </p>
          <div className="field">
            <label className="field-label">
              Custom Cloudflare Worker URL (optional override)
            </label>
            <input
              className="input"
              value={workerUrl}
              onChange={(e) => setWorkerUrl(e.target.value)}
              placeholder="Leave blank to use Supabase Edge Function proxy"
            />
            <span className="field-hint">
              IPO Guru free plan limit: 10 requests/day &amp; 1/minute with
              visible attribution.
            </span>
          </div>
          <div className="form-row">
            <div className="field">
              <label className="field-label">Polling mode</label>
              <select
                className="select"
                value={String(settings.gmpPollIntervalMinutes)}
                onChange={(e) =>
                  updateSettings({
                    gmpPollIntervalMinutes: Number(e.target.value),
                  })
                }
              >
                <option value="0">Manual refresh only (recommended)</option>
                <option value="60">Every 60 minutes</option>
                <option value="180">Every 3 hours</option>
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  updateSettings({ workerUrl });
                  pushToast('Saved Worker proxy URL.', 'success');
                }}
              >
                Save Proxy URL
              </button>
            </div>
          </div>
          <label
            className="flex-row"
            style={{ fontSize: 12, cursor: 'pointer', marginTop: 6 }}
          >
            <input
              type="checkbox"
              checked={settings.gmpEnabled}
              onChange={(e) =>
                updateSettings({ gmpEnabled: e.target.checked })
              }
            />
            Enable GMP display (disable if prohibited in your jurisdiction)
          </label>
        </section>

        {/* Backups & Export */}
        <section className="card">
          <h3 className="card-title">Backup, Restore & CSV Exports</h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            Last backup:{' '}
            {settings.lastBackupAt
              ? formatTimestamp(settings.lastBackupAt)
              : 'Never backed up yet'}
          </p>
          <div className="flex-row wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleBackupJson}
            >
              <Download size={14} /> Export JSON Backup
            </button>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Restore JSON
              <input
                type="file"
                accept="application/json"
                onChange={handleRestoreJson}
                style={{ display: 'none' }}
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportAccountSummaries}
            >
              <Database size={14} /> Export Accounts CSV
            </button>
          </div>
          <hr className="divider" />
          <div className="flex-row wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                await loadDemoData();
                await refresh();
                pushToast('Loaded DEMO DATA.', 'info');
              }}
            >
              <Sparkles size={13} /> Load Demo Data
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                await removeDemoData();
                await refresh();
                pushToast('Removed DEMO DATA records.', 'success');
              }}
            >
              Remove Demo Data
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={13} /> Clear All Local Data
            </button>
          </div>
        </section>
      </div>

      {confirmClear && (
        <ConfirmDialog
          title="Clear ALL local data?"
          message="This permanently deletes every Demat profile, IPO record, application, refund event, and transaction log stored in this browser. Export a JSON backup first if you want to keep anything."
          confirmLabel="Delete Everything"
          onConfirm={handleClearAll}
          onCancel={() => setConfirmClear(false)}
        />
      )}

      <div className="alert alert-amber" style={{ marginTop: 14 }}>
        <AlertTriangle size={16} />
        <span>
          This app never stores broker passwords, UPI PINs, OTPs, or executes
          financial transactions. All applications must be placed manually by
          eligible account holders via their broker.
        </span>
      </div>
    </div>
  );
}
