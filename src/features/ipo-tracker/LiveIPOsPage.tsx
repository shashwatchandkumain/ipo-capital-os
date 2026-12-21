import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  ExternalLink,
  Plus,
  Radio,
  RefreshCw,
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
import { calculatedAmount } from '../../finance';
import { deleteIPOIssue } from '../../services/appService';
import { getActiveProvider } from '../../services/gmpProvider';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { useAppStore } from '../../store/useAppStore';
import type { IPOIssue } from '../../types/domain';
import {
  deriveIPOStatus,
  formatDate,
  formatINR,
  formatTimestamp,
  todayISO,
} from '../../utils/format';

type IPOTab = 'ALL' | 'Open' | 'Upcoming' | 'Closed' | 'Listed' | 'Mainboard' | 'SME';

export function LiveIPOsPage() {
  const {
    ipos,
    settings,
    globalQuery,
    syncing,
    apiMessage,
    apiError,
    syncFromProvider,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();

  const [tab, setTab] = useState<IPOTab>('ALL');
  const [onlyWithGmp, setOnlyWithGmp] = useState(false);
  const [maxInvestment, setMaxInvestment] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState<IPOIssue | null>(null);

  const provider = getActiveProvider();
  const today = todayISO();

  const normalized = useMemo(
    () =>
      ipos.map((i) => ({
        ...i,
        derivedStatus: deriveIPOStatus(
          i.openDate,
          i.closeDate,
          i.listingDate,
          today,
          i.status
        ),
        minRetail: calculatedAmount(i.priceMax, i.lotSize, i.retailMinLots || 1),
      })),
    [ipos, today]
  );

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    const maxAmt = maxInvestment ? Number(maxInvestment) : Infinity;

    return normalized.filter((i) => {
      if (tab === 'Open' && i.derivedStatus !== 'Open') return false;
      if (tab === 'Upcoming' && i.derivedStatus !== 'Upcoming') return false;
      if (tab === 'Closed' && i.derivedStatus !== 'Closed') return false;
      if (tab === 'Listed' && i.derivedStatus !== 'Listed') return false;
      if (tab === 'Mainboard' && i.category !== 'Mainboard') return false;
      if (tab === 'SME' && i.category !== 'SME') return false;
      if (onlyWithGmp && i.gmpPrice == null) return false;
      if (i.minRetail > maxAmt) return false;
      if (
        q &&
        !i.name.toLowerCase().includes(q) &&
        !i.company.toLowerCase().includes(q) &&
        !i.exchange.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [normalized, tab, onlyWithGmp, maxInvestment, globalQuery]);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    await deleteIPOIssue(confirmDelete.id);
    setConfirmDelete(null);
    await refresh();
    pushToast(`Deleted IPO "${confirmDelete.name}".`, 'success');
  };

  return (
    <div>
      <PageHeader
        eyebrow="ISSUE MONITOR & GMP ADAPTER"
        title="Live IPOs"
        subtitle={
          settings.workerUrl
            ? 'Track Open, Upcoming, Closed, and Listed issues using your custom Cloudflare Worker proxy.'
            : isSupabaseConfigured
            ? 'Live sync uses your built-in Supabase Edge Function proxy (cached 3h in Postgres to protect IPO Guru’s 10 req/day free quota).'
            : 'Track Open, Upcoming, Closed, and Recently Listed issues. Add verified manual entries or connect a live proxy in Settings.'
        }
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={syncing || !settings.gmpEnabled}
              onClick={syncFromProvider}
            >
              <RefreshCw size={14} className={syncing ? 'spin' : ''} />
              {syncing ? 'Refreshing…' : `Refresh ${provider.name}`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openModal({ kind: 'ipo' })}
            >
              <Plus size={15} /> Add IPO Data
            </button>
          </>
        }
      />

      <div className="alert alert-amber">
        <ShieldCheck size={16} />
        <div style={{ flex: 1 }}>
          <strong>Unofficial GMP disclaimer:</strong> GMP is unofficial and
          speculative and must never be treated as official exchange data or
          guaranteed listing profit. Always verify price bands, lot sizes,
          retail limits, and dates from NSE/BSE/RHP sources.{' '}
          {settings.gmpEnabled && (
            <>
              Provider:{' '}
              <a href={provider.attributionUrl} target="_blank" rel="noreferrer">
                {provider.attributionLabel}{' '}
                <ExternalLink size={11} style={{ display: 'inline' }} />
              </a>
              .
            </>
          )}
          {!settings.gmpEnabled && (
            <strong> GMP module is currently disabled in Settings.</strong>
          )}
        </div>
      </div>

      {(apiMessage || apiError) && (
        <div className={`alert ${apiError ? 'alert-red' : 'alert-green'}`}>
          {apiError ? <AlertTriangle size={16} /> : <Radio size={16} />}
          <span>{apiError || apiMessage}</span>
        </div>
      )}

      {settings.lastSyncAt && (
        <div className="muted-note" style={{ marginBottom: 10 }}>
          Last provider sync: {formatTimestamp(settings.lastSyncAt)}
        </div>
      )}

      <div className="toolbar">
        <div className="tabs-bar">
          {(
            [
              ['ALL', 'All'],
              ['Open', 'Open'],
              ['Upcoming', 'Upcoming'],
              ['Closed', 'Closed'],
              ['Listed', 'Recently Listed'],
              ['Mainboard', 'Mainboard'],
              ['SME', 'SME'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`tab-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="toolbar-group">
          <input
            className="inline-select"
            type="number"
            min="0"
            placeholder="Max retail ₹"
            value={maxInvestment}
            onChange={(e) => setMaxInvestment(e.target.value)}
            style={{ width: 120 }}
          />
          <label
            className="flex-row"
            style={{ fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={onlyWithGmp}
              onChange={(e) => setOnlyWithGmp(e.target.checked)}
            />
            GMP available
          </label>
        </div>
      </div>

      <section className="card card-flush">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Radio size={20} />}
            title="Data unavailable — update manually"
            description="No IPO records match this view. Add verified issue details manually or configure your Cloudflare Worker URL in Settings."
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openModal({ kind: 'ipo' })}
              >
                <Plus size={14} /> Add IPO Data
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPO / Company</th>
                  <th>Status / Category</th>
                  <th className="text-right">Price Band / Lot</th>
                  <th className="text-right">Min Retail</th>
                  <th>Open · Close</th>
                  <th>Allotment · Listing</th>
                  <th className="text-right">Sub.</th>
                  {settings.gmpEnabled && <th className="text-right">GMP (Unofficial)</th>}
                  <th>Source</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((i) => {
                  const gmpDelta =
                    i.gmpPrice != null && i.gmpPrevPrice != null
                      ? i.gmpPrice - i.gmpPrevPrice
                      : null;
                  return (
                    <tr key={i.id}>
                      <td>
                        <span className="cell-primary">{i.name}</span>
                        <span className="cell-sub">
                          {i.company} · {i.exchange}
                        </span>
                      </td>
                      <td>
                        <div className="stack-sm" style={{ gap: 4, alignItems: 'flex-start' }}>
                          <Badge tone={statusBadgeTone(i.derivedStatus)}>
                            {i.derivedStatus}
                          </Badge>
                          <Badge>{i.category}</Badge>
                        </div>
                      </td>
                      <td className="text-right tabular">
                        <div>
                          {i.priceMin ? `₹${i.priceMin}–₹${i.priceMax}` : `₹${i.priceMax}`}
                        </div>
                        <span className="cell-sub">
                          Lot: {i.lotSize} shares
                          {i.retailMaxLots ? ` · Max ${i.retailMaxLots} lots` : ''}
                        </span>
                      </td>
                      <td className="text-right tabular">
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {i.minRetail > 0 ? formatINR(i.minRetail) : '—'}
                        </strong>
                        {i.retailMaxAmount ? (
                          <span className="cell-sub">
                            Max {formatINR(i.retailMaxAmount)}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <div>{formatDate(i.openDate, settings.dateFormat)}</div>
                        <span className="cell-sub">
                          → {formatDate(i.closeDate, settings.dateFormat)}
                        </span>
                      </td>
                      <td>
                        <div>{formatDate(i.allotmentDate, settings.dateFormat)}</div>
                        <span className="cell-sub">
                          List: {formatDate(i.listingDate, settings.dateFormat)}
                        </span>
                      </td>
                      <td className="text-right tabular">
                        {i.subscriptionTotal != null
                          ? `${i.subscriptionTotal.toFixed(1)}x`
                          : '—'}
                        {i.subscriptionRetail != null && (
                          <span className="cell-sub">
                            RII: {i.subscriptionRetail.toFixed(1)}x
                          </span>
                        )}
                      </td>
                      {settings.gmpEnabled && (
                        <td className="text-right tabular">
                          {i.gmpPrice == null ? (
                            <span className="cell-sub">Unavailable</span>
                          ) : (
                            <>
                              <strong style={{ color: 'var(--text-primary)' }}>
                                ₹{i.gmpPrice}
                              </strong>
                              {gmpDelta != null && gmpDelta !== 0 && (
                                <span
                                  className="cell-sub"
                                  style={{
                                    color:
                                      gmpDelta > 0
                                        ? 'var(--accent-green)'
                                        : 'var(--accent-red)',
                                  }}
                                >
                                  {gmpDelta > 0 ? '+' : ''}₹{gmpDelta}
                                </span>
                              )}
                              <span className="cell-sub">
                                <Badge tone={statusBadgeTone(i.gmpFreshness || 'Unavailable')}>
                                  {i.gmpFreshness || 'Unavailable'}
                                </Badge>
                              </span>
                            </>
                          )}
                        </td>
                      )}
                      <td style={{ maxWidth: 160 }}>
                        <span className="cell-sub">{i.source}</span>
                      </td>
                      <td className="text-right">
                        <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              openModal({ kind: 'application', presetIpoId: i.id })
                            }
                          >
                            Record
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit IPO"
                            onClick={() => openModal({ kind: 'ipo', editing: i })}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete IPO"
                            onClick={() => setConfirmDelete(i)}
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
          title="Delete IPO record?"
          message={`Remove "${confirmDelete.name}" from your IPO monitor? Application records referencing it remain in your history.`}
          confirmLabel="Delete IPO"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
