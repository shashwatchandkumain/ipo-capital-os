import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  ExternalLink,
  Plus,
  Radio,
  RefreshCw,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge, ConfirmDialog, EmptyState } from '../../components/ui';
import { calculatedAmount } from '../../finance';
import { deleteIPOIssue } from '../../services/appService';
import { getActiveProvider } from '../../services/gmpProvider';
import { getWatchlist, toggleWatchlist } from '../../services/localPrivate';
import { useAppStore } from '../../store/useAppStore';
import type { IPOIssue, IPOStatus } from '../../types/domain';
import { gmpEstimate } from '../../utils/gmp';
import {
  daysBetweenISO,
  deriveIPOStatus,
  formatINR,
  formatShortDate,
  formatTimestamp,
  todayISO,
} from '../../utils/format';

type IPOTab = 'LIVE' | 'WATCH' | 'Open' | 'Upcoming' | 'LISTING' | 'ALL';
type CategoryFilter = 'ALL' | 'Mainboard' | 'SME';
type SortKey = 'date' | 'profit';

const PAGE_SIZE = 30;

interface Row extends IPOIssue {
  derivedStatus: IPOStatus;
  minRetail: number;
  profitPerLot: number | null;
  appliedCount: number;
}

function timingLabel(i: Row, today: string): string {
  if (i.derivedStatus === 'Open') {
    const d = daysBetweenISO(today, i.closeDate);
    return d <= 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : `Closes in ${d} days`;
  }
  if (i.derivedStatus === 'Upcoming') {
    const d = daysBetweenISO(today, i.openDate);
    return d <= 1 ? 'Opens tomorrow' : `Opens ${formatShortDate(i.openDate)}`;
  }
  if (i.derivedStatus === 'Closed' && i.listingDate && i.listingDate >= today) {
    return `Lists ${formatShortDate(i.listingDate)}`;
  }
  return i.listingDate ? `Listed ${formatShortDate(i.listingDate)}` : '';
}

type PhaseTone = 'red' | 'blue' | 'violet' | 'amber' | 'green' | 'default';

/** Human status for the card, coloured like a traffic light. */
function phaseOf(i: Row, today: string): { label: string; tone: PhaseTone } {
  if (i.derivedStatus === 'Upcoming') return { label: 'Upcoming', tone: 'violet' };
  if (i.derivedStatus === 'Open') {
    return i.closeDate === today
      ? { label: 'Closes today', tone: 'red' }
      : { label: 'Open', tone: 'blue' };
  }
  if (i.derivedStatus === 'Closed') {
    if (i.allotmentDate && today < i.allotmentDate) return { label: 'Allotment awaited', tone: 'amber' };
    if (i.allotmentDate === today) return { label: 'Allotment today', tone: 'amber' };
    if (i.listingDate === today) return { label: 'Lists today', tone: 'green' };
    if (i.listingDate && today < i.listingDate) return { label: 'Listing soon', tone: 'green' };
  }
  return { label: i.derivedStatus === 'Closed' ? 'Closed' : 'Listed', tone: 'default' };
}

const GMP_FILTERS = [0, 5, 10, 25] as const;
type GmpFilter = (typeof GMP_FILTERS)[number];

export function LiveIPOsPage() {
  const {
    ipos,
    applications,
    settings,
    globalQuery,
    syncing,
    apiError,
    syncFromProvider,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();

  const [tab, setTab] = useState<IPOTab>('LIVE');
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [sort, setSort] = useState<SortKey>('date');
  const [minGmpPct, setMinGmpPct] = useState<GmpFilter>(0);
  const [watchlist, setWatchlist] = useState<Set<string>>(() => getWatchlist());
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirmDelete, setConfirmDelete] = useState<IPOIssue | null>(null);

  const provider = getActiveProvider();
  const today = todayISO();

  const rows = useMemo<Row[]>(() => {
    const appliedByIpo = new Map<string, number>();
    for (const a of applications) appliedByIpo.set(a.ipoId, (appliedByIpo.get(a.ipoId) || 0) + 1);
    return ipos.map((i) => ({
      ...i,
      derivedStatus: deriveIPOStatus(i.openDate, i.closeDate, i.listingDate, today, i.status),
      minRetail: calculatedAmount(i.priceMax, i.lotSize, i.retailMinLots || 1),
      profitPerLot: gmpEstimate(i)?.profit ?? null,
      appliedCount: appliedByIpo.get(i.id) || 0,
    }));
  }, [ipos, applications, today]);

  const isListingSoon = (i: Row) =>
    i.derivedStatus === 'Closed' && !!i.listingDate && i.listingDate >= today;

  const counts = useMemo(
    () => ({
      open: rows.filter((i) => i.derivedStatus === 'Open').length,
      upcoming: rows.filter((i) => i.derivedStatus === 'Upcoming').length,
      closingToday: rows.filter((i) => i.derivedStatus === 'Open' && i.closeDate === today).length,
      listing: rows.filter(isListingSoon).length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows]
  );

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    const list = rows.filter((i) => {
      if (tab === 'LIVE' && i.derivedStatus !== 'Open' && i.derivedStatus !== 'Upcoming') return false;
      if (tab === 'WATCH' && !watchlist.has(i.id)) return false;
      if (tab === 'Open' && i.derivedStatus !== 'Open') return false;
      if (tab === 'Upcoming' && i.derivedStatus !== 'Upcoming') return false;
      if (tab === 'LISTING' && !isListingSoon(i)) return false;
      if (category !== 'ALL' && i.category !== category) return false;
      if (minGmpPct > 0) {
        const est = gmpEstimate(i);
        if (!est || est.percent < minGmpPct) return false;
      }
      if (q && !i.name.toLowerCase().includes(q) && !i.company.toLowerCase().includes(q)) return false;
      return true;
    });
    const statusRank: Record<string, number> = { Open: 0, Upcoming: 1, Closed: 2, Listed: 3, Unknown: 4 };
    list.sort((a, b) => {
      if (sort === 'profit') return (b.profitPerLot ?? -Infinity) - (a.profitPerLot ?? -Infinity);
      if (tab === 'ALL') return (b.openDate || '').localeCompare(a.openDate || '');
      const r = statusRank[a.derivedStatus] - statusRank[b.derivedStatus];
      if (r !== 0) return r;
      const key = (i: Row) => (i.derivedStatus === 'Upcoming' ? i.openDate : i.derivedStatus === 'Open' ? i.closeDate : i.listingDate) || '9999';
      return key(a).localeCompare(key(b));
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tab, category, sort, minGmpPct, watchlist, globalQuery]);

  const best = useMemo(
    () =>
      rows
        .filter((i) => i.derivedStatus === 'Open' && i.profitPerLot != null)
        .sort((a, b) => (b.profitPerLot ?? 0) - (a.profitPerLot ?? 0))[0],
    [rows]
  );

  const handleDelete = async () => {
    if (!confirmDelete) return;
    await deleteIPOIssue(confirmDelete.id);
    setConfirmDelete(null);
    await refresh();
    pushToast(`Deleted IPO "${confirmDelete.name}".`, 'success');
  };

  const setTabAndReset = (t: IPOTab) => {
    setTab(t);
    setLimit(PAGE_SIZE);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live IPOs &amp; GMP</h1>
          <p className="page-subtitle">
            {settings.lastSyncAt
              ? `Updated ${formatTimestamp(settings.lastSyncAt)}`
              : 'Tap Refresh to load live IPOs.'}{' '}
            · GMP is unofficial — profit is only an estimate.{' '}
            <a href={provider.attributionUrl} target="_blank" rel="noreferrer">
              {provider.attributionLabel}
            </a>
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={syncing || !settings.gmpEnabled}
            onClick={syncFromProvider}
          >
            <RefreshCw size={14} className={syncing ? 'spin' : ''} />
            {syncing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            className="icon-btn bordered"
            title="Add IPO manually"
            aria-label="Add IPO manually"
            onClick={() => openModal({ kind: 'ipo' })}
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {apiError && (
        <div className="alert alert-red">
          <AlertTriangle size={16} />
          <span>{apiError}</span>
        </div>
      )}
      {!settings.gmpEnabled && (
        <div className="alert alert-amber">
          <AlertTriangle size={16} />
          <span>Live GMP is turned off in Settings.</span>
        </div>
      )}

      <div className="ipo-summary">
        <button type="button" className="ipo-summary-item" onClick={() => setTabAndReset('Open')}>
          <span>Open now</span>
          <strong>
            {counts.open}
            {counts.closingToday > 0 && (
              <small className="text-red"> {counts.closingToday} close today</small>
            )}
          </strong>
        </button>
        <button type="button" className="ipo-summary-item" onClick={() => setTabAndReset('Upcoming')}>
          <span>Upcoming</span>
          <strong>{counts.upcoming}</strong>
        </button>
        <button type="button" className="ipo-summary-item" onClick={() => setTabAndReset('LISTING')}>
          <span>Listing soon</span>
          <strong>{counts.listing}</strong>
        </button>
        <div className="ipo-summary-item highlight">
          <span>Best open GMP / lot</span>
          {best ? (
            <strong className="text-green">
              {formatINR(best.profitPerLot || 0)}{' '}
              <small>{best.name}</small>
            </strong>
          ) : (
            <strong>—</strong>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs-bar">
          {(
            [
              ['LIVE', 'Open + Upcoming'],
              ['WATCH', `★ Watchlist${watchlist.size ? ` (${watchlist.size})` : ''}`],
              ['Open', 'Open'],
              ['Upcoming', 'Upcoming'],
              ['LISTING', 'Listing soon'],
              ['ALL', 'All'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`tab-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTabAndReset(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="toolbar-group">
          <select
            className="inline-select"
            value={category}
            aria-label="Category"
            onChange={(e) => setCategory(e.target.value as CategoryFilter)}
          >
            <option value="ALL">Mainboard + SME</option>
            <option value="Mainboard">Mainboard</option>
            <option value="SME">SME</option>
          </select>
          <select
            className="inline-select"
            value={sort}
            aria-label="Sort"
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="date">Sort: by date</option>
            <option value="profit">Sort: highest GMP profit</option>
          </select>
        </div>
      </div>

      <div className="gmp-filter" role="group" aria-label="Minimum GMP">
        <span className="gmp-filter-label">GMP</span>
        {GMP_FILTERS.map((pct) => (
          <button
            key={pct}
            type="button"
            className={`gmp-chip ${minGmpPct === pct ? 'active' : ''} ${pct >= 25 ? 'hot' : ''}`}
            aria-pressed={minGmpPct === pct}
            onClick={() => {
              setMinGmpPct(pct);
              setLimit(PAGE_SIZE);
            }}
          >
            {pct === 0 ? 'All' : `> ${pct}%`}
          </button>
        ))}
        <span className="cell-sub">{filtered.length} IPO{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {filtered.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={<Radio size={20} />}
            title={
              ipos.length === 0
                ? 'No IPO data yet'
                : tab === 'WATCH' && watchlist.size === 0
                ? 'Watchlist is empty'
                : 'Nothing here right now'
            }
            description={
              ipos.length === 0
                ? 'Tap Refresh to load live IPOs and GMP.'
                : tab === 'WATCH' && watchlist.size === 0
                ? 'Tap the ★ on any IPO card to keep it here.'
                : minGmpPct > 0
                ? `No IPO in this view has GMP above ${minGmpPct}%.`
                : 'No IPOs match this filter.'
            }
          />
        </section>
      ) : (
        <>
          <div className="ipo-grid">
            {filtered.slice(0, limit).map((i) => (
              <IPOCard
                key={i.id}
                ipo={i}
                today={today}
                showGmp={settings.gmpEnabled}
                starred={watchlist.has(i.id)}
                onToggleStar={() => setWatchlist(toggleWatchlist(i.id))}
                onRecord={() => openModal({ kind: 'application', presetIpoId: i.id })}
                onEdit={() => openModal({ kind: 'ipo', editing: i })}
                onDelete={() => setConfirmDelete(i)}
              />
            ))}
          </div>
          {filtered.length > limit && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                Show more ({filtered.length - limit} left)
              </button>
            </div>
          )}
        </>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete IPO record?"
          message={`Remove "${confirmDelete.name}"? Your applications for it stay in your history.`}
          confirmLabel="Delete IPO"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

function IPOCard({
  ipo: i,
  today,
  showGmp,
  starred,
  onToggleStar,
  onRecord,
  onEdit,
  onDelete,
}: {
  ipo: Row;
  today: string;
  showGmp: boolean;
  starred: boolean;
  onToggleStar: () => void;
  onRecord: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const est = showGmp ? gmpEstimate(i) : null;
  const phase = phaseOf(i, today);
  const canApply = i.derivedStatus === 'Open' || i.derivedStatus === 'Upcoming';
  const profitTone = !est ? 'muted' : est.profit > 0 ? 'up' : est.profit < 0 ? 'down' : 'muted';

  return (
    <article className={`ipo-card phase-${phase.tone}`}>
      <header className="ipo-card-head">
        <div style={{ minWidth: 0 }}>
          <h3 className="ipo-card-name" title={i.name}>{i.name}</h3>
          <div className="ipo-card-badges">
            <span className={`phase-pill ${phase.tone}`}>{phase.label}</span>
            <Badge tone={i.category === 'SME' ? 'violet' : 'default'}>{i.category}</Badge>
            {i.appliedCount > 0 && <Badge tone="green">Applied ×{i.appliedCount}</Badge>}
          </div>
        </div>
        <div className="ipo-card-head-right">
          <span className={`ipo-card-timing ${phase.tone === 'red' ? 'text-red' : ''}`}>{timingLabel(i, today)}</span>
          <button
            type="button"
            className={`star-btn ${starred ? 'on' : ''}`}
            aria-pressed={starred}
            aria-label={starred ? 'Remove from watchlist' : 'Add to watchlist'}
            title={starred ? 'Remove from watchlist' : 'Add to watchlist'}
            onClick={onToggleStar}
          >
            <Star size={16} fill={starred ? 'currentColor' : 'none'} />
          </button>
        </div>
      </header>

      <div className={`ipo-profit ${profitTone}`}>
        <span className="ipo-profit-label">Est. profit / lot</span>
        <strong className="ipo-profit-value">
          {est ? (
            <>
              {est.profit > 0 ? <TrendingUp size={18} /> : est.profit < 0 ? <TrendingDown size={18} /> : null}
              {est.profit < 0 ? '−' : ''}
              {formatINR(Math.abs(est.profit))}
            </>
          ) : (
            'GMP n/a'
          )}
        </strong>
        {est && (
          <span className="ipo-profit-sub">
            GMP ₹{est.perShare} ({est.percent}%) × {est.shares} shares · Est. listing ₹{est.estListingPrice}
          </span>
        )}
      </div>

      <dl className="ipo-facts">
        <div>
          <dt>Price</dt>
          <dd>{i.priceMin && i.priceMin !== i.priceMax ? `₹${i.priceMin}–${i.priceMax}` : `₹${i.priceMax || '—'}`}</dd>
        </div>
        <div>
          <dt>Lot</dt>
          <dd>{i.lotSize || '—'} sh</dd>
        </div>
        <div>
          <dt>Min amount</dt>
          <dd>{i.minRetail > 0 ? formatINR(i.minRetail) : '—'}</dd>
        </div>
        <div>
          <dt>Open – Close</dt>
          <dd>
            {formatShortDate(i.openDate)} – {formatShortDate(i.closeDate)}
          </dd>
        </div>
        <div>
          <dt>Allotment</dt>
          <dd>{formatShortDate(i.allotmentDate)}</dd>
        </div>
        <div>
          <dt>Listing</dt>
          <dd>{formatShortDate(i.listingDate)}</dd>
        </div>
        <div>
          <dt>Subscribed</dt>
          <dd>{i.subscriptionTotal != null ? `${i.subscriptionTotal.toFixed(1)}x` : '—'}</dd>
        </div>
      </dl>

      <footer className="ipo-card-foot">
        {canApply ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={onRecord}>
            <Plus size={13} /> Record application
          </button>
        ) : (
          <span />
        )}
        <div className="flex-row" style={{ gap: 2 }}>
          {i.providerWebUrl && (
            <a className="icon-btn" href={i.providerWebUrl} target="_blank" rel="noreferrer" title="Details on IPO Guru">
              <ExternalLink size={14} />
            </a>
          )}
          <button type="button" className="icon-btn" title="Edit IPO" onClick={onEdit}>
            <Edit3 size={14} />
          </button>
          <button type="button" className="icon-btn danger" title="Delete IPO" onClick={onDelete}>
            <Trash2 size={14} />
          </button>
        </div>
      </footer>
    </article>
  );
}
