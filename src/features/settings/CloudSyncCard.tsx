import { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  LogOut,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '../../components/ui';
import {
  isSupabaseConfigured,
  supabaseProjectUrl,
} from '../../services/supabaseClient';
import { useAppStore } from '../../store/useAppStore';
import { formatTimestamp } from '../../utils/format';

export function CloudSyncCard() {
  const {
    authUser,
    cloudSyncing,
    cloudSyncError,
    lastCloudSyncAt,
    syncCloudNow,
    signInWithPassword,
    signUpWithPassword,
    sendMagicLink,
    signOutCloud,
    pushToast,
  } = useAppStore();

  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    setBusy(true);
    try {
      if (mode === 'magic') {
        await sendMagicLink(email.trim());
      } else if (mode === 'signup') {
        await signUpWithPassword(email.trim(), password);
      } else {
        await signInWithPassword(email.trim(), password);
      }
      setPassword('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setFormErr(msg);
      pushToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="card-header">
        <div>
          <h3 className="card-title flex-row">
            {isSupabaseConfigured ? <Cloud size={16} /> : <CloudOff size={16} />}
            Supabase Cloud Sync (Optional)
          </h3>
          <p className="card-desc">
            Local IndexedDB always works offline. Sign in to sync your real
            records (excluding DEMO DATA) across devices with Postgres Row Level
            Security.
          </p>
        </div>
        <Badge tone={authUser ? 'green' : isSupabaseConfigured ? 'blue' : 'default'}>
          {authUser
            ? 'Connected'
            : isSupabaseConfigured
            ? 'Ready — Signed Out'
            : 'Local Only'}
        </Badge>
      </div>

      {!isSupabaseConfigured ? (
        <div className="alert alert-blue" style={{ marginBottom: 0 }}>
          <CloudOff size={16} />
          <span>
            Add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code>{' '}
            (or GitHub Actions secrets for Pages builds) to enable cross-device
            sync.
          </span>
        </div>
      ) : authUser ? (
        <div>
          <div
            className="flex-between wrap"
            style={{
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 8,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {authUser.email}
              </div>
              <div className="cell-sub">
                Project: {supabaseProjectUrl} · Last cloud sync:{' '}
                {lastCloudSyncAt ? formatTimestamp(lastCloudSyncAt) : 'Not yet synced'}
              </div>
            </div>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={cloudSyncing}
                onClick={syncCloudNow}
              >
                <RefreshCw size={13} className={cloudSyncing ? 'spin' : ''} />
                {cloudSyncing ? 'Syncing…' : 'Sync Now'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={signOutCloud}
              >
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          </div>
          {cloudSyncError && (
            <div className="alert alert-red" style={{ marginBottom: 0 }}>
              <AlertTriangle size={15} />
              <span>{cloudSyncError}</span>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleAuth}>
          <div className="tabs-bar" style={{ marginBottom: 12, width: 'fit-content' }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => setMode('signin')}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => setMode('signup')}
            >
              Create Account
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'magic' ? 'active' : ''}`}
              onClick={() => setMode('magic')}
            >
              Magic Link
            </button>
          </div>
          <div className="form-row">
            <div className="field">
              <label className="field-label">Email</label>
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            {mode !== 'magic' && (
              <div className="field">
                <label className="field-label">Password</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                />
              </div>
            )}
          </div>
          {formErr && (
            <div className="field-error" style={{ marginBottom: 10 }}>
              {formErr}
            </div>
          )}
          <div className="flex-row wrap">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {mode === 'magic' ? <Mail size={14} /> : <Cloud size={14} />}
              {busy
                ? 'Please wait…'
                : mode === 'magic'
                ? 'Send Magic Link'
                : mode === 'signup'
                ? 'Create Supabase Account'
                : 'Sign In & Enable Sync'}
            </button>
            <span className="cell-sub">
              RLS ensures only your authenticated user can read or write your rows.
            </span>
          </div>
        </form>
      )}
    </section>
  );
}
