import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Edit3,
  Plus,
  SearchCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { Badge, ConfirmDialog, EmptyState, statusBadgeTone } from '../../components/ui';
import { remainingBlockedForApp, reservedForApp } from '../../finance';
import { deleteApplication } from '../../services/appService';
import { useAppStore } from '../../store/useAppStore';
import type { ApplicationStatus, IPOApplication } from '../../types/domain';
import { gmpEstimate } from '../../utils/gmp';
import { friendlyStatus } from '../../utils/simpleStatus';
import { csvEscape, downloadBlob, formatINR, formatShortDate } from '../../utils/format';
import { AllotmentModal } from './AllotmentModal';

/** Nothing left to do: refund fully back or position closed. Hidden from the Active view. */
const FINISHED = new Set<ApplicationStatus>(['Fully Released', 'Completed']);

/** Applications whose allotment outcome is already known. */
const SETTLED = new Set<ApplicationStatus>([
  'Allotted',
  'Partially Allotted',
  'Not Allotted',
  'Refund Pending',
  'Partially Released',
  'Fully Released',
  'Completed',
]);

export function ApplicationsPage() {
  const {
    applications,
    ipos,
    profiles,
    globalQuery,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();

  const [accountFilter, setAccountFilter] = useState('ALL');
  const [view, setView] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [allotFor, setAllotFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<IPOApplication | null>(null);

  const ipoMap = useMemo(() => new Map(ipos.map((i) => [i.id, i])), [ipos]);
  const accMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return applications
      .filter((a) => {
        if (accountFilter !== 'ALL' && a.accountId !== accountFilter) return false;
        if (view === 'ACTIVE' && FINISHED.has(a.status)) return false;
        if (q) {
          const ipoName = (ipoMap.get(a.ipoId)?.name || '').toLowerCase();
          const accName = (accMap.get(a.accountId)?.nickname || '').toLowerCase();
          const ref = (a.applicationRef || '').toLowerCase();
          if (
            !ipoName.includes(q) &&
            !accName.includes(q) &&
            !ref.includes(q) &&
            !a.broker.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.applicationDate.localeCompare(a.applicationDate));
  }, [applications, accountFilter, view, globalQuery, ipoMap, accMap]);

  const activeCount = useMemo(
    () => new Set(applications.filter((a) => !FINISHED.has(a.status)).map((a) => a.ipoId)).size,
    [applications]
  );

  const groups = useMemo(() => {
    const byIpo = new Map<string, IPOApplication[]>();
    for (const a of filtered) {
      const list = byIpo.get(a.ipoId) || [];
      list.push(a);
      byIpo.set(a.ipoId, list);
    }
    return [...byIpo.entries()]
      .map(([ipoId, apps]) => ({ ipoId, ipo: ipoMap.get(ipoId), apps }))
      .sort((x, y) =>
        (y.ipo?.allotmentDate || y.apps[0].applicationDate).localeCompare(
          x.ipo?.allotmentDate || x.apps[0].applicationDate
        )
      );
  }, [filtered, ipoMap]);

  const allotGroup = allotFor ? groups.find((g) => g.ipoId === allotFor) : undefined;

  const handleExportCSV = () => {
    const headers = [
      'IPO',
      'Demat Account',
      'Broker',
      'Application Date',
      'Category',
      'Lots',
      'Issue Price',
      'Lot Size',
      'Amount',
      'Status',
      'UPI Mandate',
      'Reserved Now',
      'Blocked Now',
      'Debited',
      'Released',
      'Shares Allotted',
      'Expected Refund Date',
      'Actual Release Date',
      'Realized PnL',
      'Reference',
      'Notes',
    ];
    const rows = filtered.map((a) => [
      ipoMap.get(a.ipoId)?.name || '',
      accMap.get(a.accountId)?.nickname || '',
      a.broker,
      a.applicationDate,
      a.retailCategory,
      a.lots,
      a.issuePrice,
      a.lotSize,
      a.amount,
      a.status,
      a.upiMandateStatus,
      reservedForApp(a),
      remainingBlockedForApp(a),
      a.debitedAmount,
      a.releasedAmount,
      a.sharesAllotted,
      a.expectedRefundDate,
      a.actualReleaseDate || '',
      a.realizedPnL ?? '',
      a.applicationRef || '',
      a.notes,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(csvEscape).join(','))
      .join('\n');
    downloadBlob(csv, 'ipo-capital-os-applications.csv', 'text/csv;charset=utf-8');
    pushToast(`Exported ${filtered.length} application rows to CSV.`, 'success');
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    await deleteApplication(confirmDelete.id);
    setConfirmDelete(null);
    await refresh();
    pushToast('Deleted application record and logged ledger reversal.', 'success');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Applications</h1>
          <p className="page-subtitle">
            Record only — saving here never applies to an IPO or starts a UPI mandate.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="icon-btn bordered"
            title="Export CSV"
            aria-label="Export CSV"
            disabled={filtered.length === 0}
            onClick={handleExportCSV}
          >
            <Download size={15} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openModal({ kind: 'application' })}
          >
            <Plus size={15} /> Record Application
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs-bar">
          {(
            [
              ['ACTIVE', `Active (${activeCount})`],
              ['ALL', 'All'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`tab-btn ${view === id ? 'active' : ''}`}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          className="inline-select"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          aria-label="Filter by PAN / account"
        >
          <option value="ALL">All PANs</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nickname}
            </option>
          ))}
        </select>
      </div>

      {groups.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={<Wallet size={20} />}
            title={applications.length === 0 ? 'No applications yet' : 'Nothing active'}
            description="After applying through Groww or another app, record it here to track money blocked, allotment and refunds."
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openModal({ kind: 'application' })}
              >
                <Plus size={14} /> Record Application
              </button>
            }
          />
        </section>
      ) : (
        <div className="stack-md">
          {groups.map(({ ipoId, ipo, apps }) => {
            const totalAmount = apps.reduce((sum, a) => sum + a.amount, 0);
            const totalEst = ipo
              ? apps.reduce((sum, a) => sum + (gmpEstimate(ipo, a.lots * a.lotSize)?.profit ?? 0), 0)
              : 0;
            const hasGmp = !!ipo && ipo.gmpPrice != null;
            const pending = apps.filter((a) => !SETTLED.has(a.status)).length;
            return (
              <section key={ipoId} className="card card-flush app-group">
                <header className="app-group-head">
                  <div style={{ minWidth: 0 }}>
                    <h3 className="ipo-card-name">{ipo?.name || 'Removed IPO'}</h3>
                    <span className="cell-sub">
                      {apps.length} PAN{apps.length > 1 ? 's' : ''} · {formatINR(totalAmount)} · Allotment{' '}
                      {formatShortDate(ipo?.allotmentDate)} · Listing {formatShortDate(ipo?.listingDate)}
                    </span>
                  </div>
                  <div className="app-group-right">
                    {hasGmp && (
                      <div className={`app-group-est ${totalEst >= 0 ? 'text-green' : ''}`}>
                        <small>GMP est. profit</small>
                        <strong className="tabular">
                          {totalEst < 0 ? '−' : ''}
                          {formatINR(Math.abs(totalEst))}
                        </strong>
                      </div>
                    )}
                    <button
                      type="button"
                      className={`btn btn-sm ${pending > 0 ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setAllotFor(ipoId)}
                    >
                      <SearchCheck size={13} /> Check allotment
                    </button>
                  </div>
                </header>
                <div className="app-rows">
                  {apps.map((a) => {
                    const acc = accMap.get(a.accountId);
                    const blk = remainingBlockedForApp(a) + reservedForApp(a);
                    return (
                      <div key={a.id} className="app-row">
                        <div className="app-row-who">
                          <strong>{acc?.nickname || 'Removed'}</strong>
                          <span className="cell-sub">
                            {acc?.maskedPan || a.broker} · {a.lots} lot · {formatINR(a.amount)}
                          </span>
                        </div>
                        <div className="app-row-status">
                          <Badge tone={statusBadgeTone(a.status)}>{friendlyStatus(a.status)}</Badge>
                          <span className="cell-sub tabular">
                            {blk > 0
                              ? `Blocked ${formatINR(blk)}`
                              : a.releasedAmount > 0
                              ? `Refunded ${formatINR(a.releasedAmount)}`
                              : a.debitedAmount > 0
                              ? `Debited ${formatINR(a.debitedAmount)}`
                              : ''}
                          </span>
                        </div>
                        <div className="app-row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Update status / refund / sell price"
                            onClick={() => openModal({ kind: 'transition', app: a })}
                          >
                            <ArrowUpDown size={12} /> Status
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit record"
                            onClick={() => openModal({ kind: 'application', editing: a })}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete record"
                            onClick={() => setConfirmDelete(a)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {allotGroup && (
        <AllotmentModal
          ipo={allotGroup.ipo}
          apps={allotGroup.apps}
          accMap={accMap}
          onClose={() => setAllotFor(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete application record?"
          message="This removes the application record and creates a reversal entry in your local capital transaction ledger."
          confirmLabel="Delete Record"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
