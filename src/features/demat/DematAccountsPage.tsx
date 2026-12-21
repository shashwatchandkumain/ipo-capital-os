import { useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  statusBadgeTone,
} from '../../components/ui';
import { buildAccountSummaries } from '../../finance';
import { deleteDematProfile, saveDematProfile } from '../../services/appService';
import { useAppStore } from '../../store/useAppStore';
import type { DematProfile } from '../../types/domain';
import { formatDate, formatINR } from '../../utils/format';

export function DematAccountsPage() {
  const {
    profiles,
    applications,
    ipos,
    settings,
    globalQuery,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Inactive'>(
    'ALL'
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [confirmDelete, setConfirmDelete] = useState<DematProfile | null>(null);

  const summaries = useMemo(() => {
    const all = buildAccountSummaries(profiles, applications);
    const q = globalQuery.trim().toLowerCase();
    return all.filter((s) => {
      if (statusFilter !== 'ALL' && s.profile.status !== statusFilter) return false;
      if (
        q &&
        !s.profile.nickname.toLowerCase().includes(q) &&
        !s.profile.holder.toLowerCase().includes(q) &&
        !s.profile.broker.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [profiles, applications, statusFilter, globalQuery]);

  const filteredApps = useMemo(() => {
    if (selectedAccountId === 'ALL') return [];
    return applications
      .filter((a) => a.accountId === selectedAccountId)
      .sort((a, b) => b.applicationDate.localeCompare(a.applicationDate));
  }, [applications, selectedAccountId]);

  const toggleStatus = async (p: DematProfile) => {
    await saveDematProfile({
      ...p,
      status: p.status === 'Active' ? 'Inactive' : 'Active',
    });
    await refresh();
    pushToast(
      `Marked "${p.nickname}" as ${p.status === 'Active' ? 'Inactive' : 'Active'}.`,
      'info'
    );
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    await deleteDematProfile(confirmDelete.id);
    if (selectedAccountId === confirmDelete.id) setSelectedAccountId('ALL');
    setConfirmDelete(null);
    await refresh();
    pushToast(`Deleted account "${confirmDelete.nickname}".`, 'success');
  };

  return (
    <div>
      <PageHeader
        eyebrow="ACCOUNT DIRECTORY"
        title="Demat Accounts"
        subtitle="Manage eligible individual account profiles with masked identifiers only. No passwords, UPI PINs, or OTPs are ever stored."
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openModal({ kind: 'profile' })}
          >
            <Plus size={15} /> Add Account
          </button>
        }
      />

      <div className="alert alert-green">
        <ShieldCheck size={16} />
        <span>
          <strong>Privacy notice:</strong> Store only masked PAN/Demat
          references. Each account should belong to an eligible individual
          holder for legitimate independent applications.
        </span>
      </div>

      <div className="toolbar">
        <div className="tabs-bar">
          {(['ALL', 'Active', 'Inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`tab-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'ALL' ? `All (${profiles.length})` : st}
            </button>
          ))}
        </div>
      </div>

      {summaries.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Building2 size={20} />}
            title="No Demat accounts yet"
            description="Create profiles for each eligible Demat account you track (e.g. Groww, Zerodha, Upstox)."
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openModal({ kind: 'profile' })}
              >
                <Plus size={14} /> Add first account
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid-3">
          {summaries.map((s) => {
            const p = s.profile;
            const isSelected = selectedAccountId === p.id;
            return (
              <div
                key={p.id}
                className="card"
                style={{
                  borderColor: isSelected ? 'var(--accent-green)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div className="flex-between">
                  <div className="flex-row">
                    <div className="avatar">
                      {p.nickname.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          fontSize: 14,
                        }}
                      >
                        {p.nickname}
                      </div>
                      <div className="cell-sub">
                        {p.holder} · {p.broker}
                      </div>
                    </div>
                  </div>
                  <Badge tone={statusBadgeTone(p.status)}>{p.status}</Badge>
                </div>

                <div
                  className="form-row"
                  style={{
                    background: 'var(--bg-surface-elevated)',
                    borderRadius: 8,
                    padding: 10,
                    gap: 8,
                  }}
                >
                  <div>
                    <div className="cell-sub">Applications</div>
                    <strong className="tabular">{s.totalApplications}</strong>
                  </div>
                  <div>
                    <div className="cell-sub">Applied Capital</div>
                    <strong className="tabular">
                      {formatINR(s.totalAppliedCapital)}
                    </strong>
                  </div>
                  <div>
                    <div className="cell-sub">Blocked Now</div>
                    <strong
                      className="tabular"
                      style={{ color: 'var(--accent-amber)' }}
                    >
                      {formatINR(s.currentlyBlocked)}
                    </strong>
                  </div>
                  <div>
                    <div className="cell-sub">Pending Refunds</div>
                    <strong
                      className="tabular"
                      style={{ color: 'var(--accent-violet)' }}
                    >
                      {formatINR(s.pendingRefunds)}
                    </strong>
                  </div>
                  <div>
                    <div className="cell-sub">Allotments</div>
                    <strong className="tabular">{s.successfulAllotments}</strong>
                  </div>
                  <div>
                    <div className="cell-sub">Shares Allotted</div>
                    <strong className="tabular">{s.totalSharesAllotted}</strong>
                  </div>
                </div>

                <div className="cell-sub" style={{ fontSize: 11 }}>
                  {p.maskedPan ? `PAN: ${p.maskedPan}` : 'No masked PAN'}
                  {p.maskedDematId ? ` · Demat: ${p.maskedDematId}` : ''}
                  {p.bankRef ? ` · ${p.bankRef}` : ''}
                </div>

                <div
                  className="flex-between wrap"
                  style={{
                    marginTop: 'auto',
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setSelectedAccountId(isSelected ? 'ALL' : p.id)
                    }
                  >
                    {isSelected ? 'Hide history' : 'View history'}
                  </button>
                  <div className="flex-row" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit account"
                      onClick={() => openModal({ kind: 'profile', editing: p })}
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={
                        p.status === 'Active' ? 'Disable account' : 'Enable account'
                      }
                      onClick={() => toggleStatus(p)}
                    >
                      <Power size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Delete account"
                      onClick={() => setConfirmDelete(p)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Account-wise Application History */}
      {selectedAccountId !== 'ALL' && (
        <section className="card card-flush" style={{ marginTop: 8 }}>
          <div
            className="card-header"
            style={{ padding: '16px 18px 12px', marginBottom: 0 }}
          >
            <div>
              <h3 className="card-title">
                Application history —{' '}
                {profiles.find((p) => p.id === selectedAccountId)?.nickname}
              </h3>
              <p className="card-desc">
                {filteredApps.length} recorded application(s)
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                openModal({
                  kind: 'application',
                  presetAccountId: selectedAccountId,
                })
              }
            >
              <Plus size={13} /> Record for this account
            </button>
          </div>
          {filteredApps.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
              No applications recorded for this account yet.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>IPO</th>
                    <th>Applied</th>
                    <th>Lots</th>
                    <th className="text-right">Amount</th>
                    <th>Status</th>
                    <th className="text-right">Shares</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredApps.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <span className="cell-primary">
                          {ipos.find((i) => i.id === a.ipoId)?.name || 'Removed IPO'}
                        </span>
                        <span className="cell-sub">{a.broker}</span>
                      </td>
                      <td>{formatDate(a.applicationDate, settings.dateFormat)}</td>
                      <td className="tabular">{a.lots}</td>
                      <td className="text-right tabular">{formatINR(a.amount)}</td>
                      <td>
                        <Badge tone={statusBadgeTone(a.status)}>{a.status}</Badge>
                      </td>
                      <td className="text-right tabular">{a.sharesAllotted || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete Demat account?"
          message={`Remove "${confirmDelete.nickname}" from your directory? Existing application records referencing this account will remain in your ledger history.`}
          confirmLabel="Delete Account"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
