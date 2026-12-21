import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  statusBadgeTone,
} from '../../components/ui';
import { remainingBlockedForApp, reservedForApp } from '../../finance';
import { deleteApplication } from '../../services/appService';
import { useAppStore } from '../../store/useAppStore';
import {
  APPLICATION_STATUSES,
  type IPOApplication,
} from '../../types/domain';
import {
  csvEscape,
  downloadBlob,
  formatDate,
  formatINR,
} from '../../utils/format';

export function ApplicationsPage() {
  const {
    applications,
    ipos,
    profiles,
    settings,
    globalQuery,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();

  const [accountFilter, setAccountFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [confirmDelete, setConfirmDelete] = useState<IPOApplication | null>(null);

  const ipoMap = useMemo(() => new Map(ipos.map((i) => [i.id, i])), [ipos]);
  const accMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return applications
      .filter((a) => {
        if (accountFilter !== 'ALL' && a.accountId !== accountFilter) return false;
        if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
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
  }, [applications, accountFilter, statusFilter, globalQuery, ipoMap, accMap]);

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
      <PageHeader
        eyebrow="RECORD ONLY · MANUAL BROKER TRACKER"
        title="Applications"
        subtitle="Track applications you manually submit through Groww or other brokers. Saving a record here never submits an IPO order or initiates UPI."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={filtered.length === 0}
              onClick={handleExportCSV}
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openModal({ kind: 'application' })}
            >
              <Plus size={15} /> Record Application
            </button>
          </>
        }
      />

      <div className="alert alert-green">
        <ShieldCheck size={16} />
        <span>
          Recording an application reserves capital. Confirming UPI mandate
          moves it to blocked. Confirming allotment records actual debit. Only
          confirmed refund release restores available capital.
        </span>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <select
            className="inline-select"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filter by Demat account"
          >
            <option value="ALL">All Demat accounts</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname}
              </option>
            ))}
          </select>
          <select
            className="inline-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="ALL">All statuses</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <span className="cell-sub">{filtered.length} record(s)</span>
      </div>

      <section className="card card-flush">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Wallet size={20} />}
            title="No applications recorded"
            description="After applying manually through Groww or another broker, use 'Record Application' to track capital lockup and refund dates."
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
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPO</th>
                  <th>Account / Broker</th>
                  <th>Applied</th>
                  <th className="text-right">Lots / Amount</th>
                  <th>Status</th>
                  <th className="text-right">Reserved / Blocked</th>
                  <th className="text-right">Debited / Released</th>
                  <th>Expected Refund</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const resNow = reservedForApp(a);
                  const blkNow = remainingBlockedForApp(a);
                  return (
                    <tr key={a.id}>
                      <td>
                        <span className="cell-primary">
                          {ipoMap.get(a.ipoId)?.name || 'Removed IPO'}
                        </span>
                        <span className="cell-sub">
                          {a.applicationRef || a.retailCategory}
                        </span>
                      </td>
                      <td>
                        <div>{accMap.get(a.accountId)?.nickname || 'Removed'}</div>
                        <span className="cell-sub">{a.broker}</span>
                      </td>
                      <td>
                        {formatDate(a.applicationDate, settings.dateFormat)}
                        <span className="cell-sub">
                          UPI: {a.upiMandateStatus}
                        </span>
                      </td>
                      <td className="text-right tabular">
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {formatINR(a.amount)}
                        </strong>
                        <span className="cell-sub">
                          {a.lots} lot(s) · ₹{a.issuePrice}
                          {a.amountOverridden ? ' (override)' : ''}
                        </span>
                      </td>
                      <td>
                        <Badge tone={statusBadgeTone(a.status)}>
                          {a.status}
                        </Badge>
                      </td>
                      <td className="text-right tabular">
                        {resNow > 0 && (
                          <div style={{ color: 'var(--accent-blue)' }}>
                            Res: {formatINR(resNow)}
                          </div>
                        )}
                        {blkNow > 0 && (
                          <div style={{ color: 'var(--accent-amber)' }}>
                            Blk: {formatINR(blkNow)}
                          </div>
                        )}
                        {resNow === 0 && blkNow === 0 && '—'}
                      </td>
                      <td className="text-right tabular">
                        {a.debitedAmount > 0 && (
                          <div style={{ color: 'var(--accent-violet)' }}>
                            Deb: {formatINR(a.debitedAmount)}
                          </div>
                        )}
                        {a.releasedAmount > 0 && (
                          <div style={{ color: 'var(--accent-green)' }}>
                            Rel: {formatINR(a.releasedAmount)}
                          </div>
                        )}
                        {a.debitedAmount === 0 && a.releasedAmount === 0 && '—'}
                      </td>
                      <td>
                        {a.actualReleaseDate ? (
                          <span style={{ color: 'var(--accent-green)' }}>
                            {formatDate(a.actualReleaseDate, settings.dateFormat)}
                          </span>
                        ) : (
                          formatDate(a.expectedRefundDate, settings.dateFormat)
                        )}
                      </td>
                      <td className="text-right">
                        <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Update status / allotment / refund"
                            onClick={() => openModal({ kind: 'transition', app: a })}
                          >
                            <ArrowUpDown size={12} /> Status
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit record"
                            onClick={() =>
                              openModal({ kind: 'application', editing: a })
                            }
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
