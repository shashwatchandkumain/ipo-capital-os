import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Database,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  EmptyState,
  MetricCard,
  PageHeader,
  statusBadgeTone,
} from '../../components/ui';
import {
  buildCalendarEvents,
  buildCapitalTimeline,
  remainingBlockedForApp,
} from '../../finance';
import { quickConfirmRefund } from '../../services/appService';
import { loadDemoData, removeDemoData } from '../../services/demoData';
import { useAppStore } from '../../store/useAppStore';
import {
  formatCompactINR,
  formatDate,
  formatINR,
  formatTimestamp,
  todayISO,
} from '../../utils/format';

export function DashboardPage() {
  const {
    balances,
    applications,
    profiles,
    ipos,
    activities,
    settings,
    openModal,
    refresh,
    pushToast,
  } = useAppStore();
  const navigate = useNavigate();
  const [horizon, setHorizon] = useState<30 | 60>(30);

  const today = todayISO();

  const activeApps = useMemo(
    () =>
      applications.filter(
        (a) => a.status !== 'Completed' && a.status !== 'Fully Released'
      ),
    [applications]
  );

  const upcomingAllotments = useMemo(
    () => ipos.filter((i) => i.allotmentDate && i.allotmentDate >= today).length,
    [ipos, today]
  );

  const upcomingListings = useMemo(
    () => ipos.filter((i) => i.listingDate && i.listingDate >= today).length,
    [ipos, today]
  );

  const pieData = useMemo(
    () =>
      [
        { name: 'Available', value: balances.available, color: '#34d399' },
        { name: 'Reserved', value: balances.reserved, color: '#60a5fa' },
        { name: 'Blocked', value: balances.blocked, color: '#f5b041' },
        { name: 'Allotment Debited', value: balances.debited, color: '#a78bfa' },
      ].filter((d) => d.value > 0),
    [balances]
  );

  const timelineData = useMemo(
    () => buildCapitalTimeline(balances.total, applications, ipos, horizon, today),
    [balances.total, applications, ipos, horizon, today]
  );

  const upcomingEvents = useMemo(
    () =>
      buildCalendarEvents(ipos, applications, profiles)
        .filter((e) => e.date >= today)
        .slice(0, 6),
    [ipos, applications, profiles, today]
  );

  const upcomingFundReleases = useMemo(() => {
    const ipoMap = new Map(ipos.map((i) => [i.id, i]));
    const accMap = new Map(profiles.map((p) => [p.id, p]));
    return applications
      .filter((a) => remainingBlockedForApp(a) > 0)
      .map((a) => ({
        app: a,
        ipoName: ipoMap.get(a.ipoId)?.name || 'IPO',
        accName: accMap.get(a.accountId)?.nickname || 'Account',
        expectedAmount: remainingBlockedForApp(a),
        expectedDate: a.expectedRefundDate || ipoMap.get(a.ipoId)?.refundDate || '',
        overdue: Boolean(
          (a.expectedRefundDate || ipoMap.get(a.ipoId)?.refundDate || '') &&
            (a.expectedRefundDate || ipoMap.get(a.ipoId)?.refundDate || '') < today
        ),
      }))
      .sort((a, b) => (a.expectedDate || '9999').localeCompare(b.expectedDate || '9999'));
  }, [applications, ipos, profiles, today]);

  const hasDemoRecords =
    settings.demoDataLoaded ||
    profiles.some((p) => p.isDemo) ||
    ipos.some((i) => i.isDemo) ||
    applications.some((a) => a.isDemo);

  const handleLoadDemo = async () => {
    await loadDemoData();
    await refresh();
    pushToast('Loaded DEMO DATA sample portfolio.', 'info');
  };

  const handleRemoveDemo = async () => {
    await removeDemoData();
    await refresh();
    pushToast('Removed all DEMO DATA records.', 'success');
  };

  const handleQuickRelease = async (appId: string, amount: number, ipoName: string) => {
    await quickConfirmRefund(appId, amount, today);
    await refresh();
    pushToast(`Confirmed refund release of ${formatINR(amount)} for ${ipoName}.`, 'success');
  };

  return (
    <div>
      <PageHeader
        eyebrow="COMMAND CENTER · TRACKED CAPITAL OVERVIEW"
        title="Portfolio Overview"
        subtitle="Real-time view of tracked capital, blocked mandates, expected releases, and upcoming IPO milestones. Figures are locally tracked, not bank-verified balances."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openModal({ kind: 'capital' })}
            >
              <SlidersHorizontal size={14} /> Adjust Capital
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

      {hasDemoRecords && (
        <div className="alert alert-amber">
          <Sparkles size={16} />
          <div style={{ flex: 1 }}>
            <strong>DEMO DATA active:</strong> Sample accounts, IPOs, and
            applications are clearly labeled with <code>DEMO</code>. Remove them
            anytime before tracking your personal portfolio.
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRemoveDemo}
          >
            Remove Demo Data
          </button>
        </div>
      )}

      {!hasDemoRecords && profiles.length === 0 && ipos.length === 0 && (
        <div className="alert alert-blue">
          <Database size={16} />
          <div style={{ flex: 1 }}>
            <strong>Welcome to IPO CAPITAL OS.</strong> Start by adding your
            Demat accounts and IPO data, or load clearly labeled{' '}
            <strong>DEMO DATA</strong> to preview the Capital Rotation Planner
            and charts.
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLoadDemo}
          >
            Load Demo Data
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid-kpi-5">
        <MetricCard
          label="Total Tracked Capital"
          value={formatINR(balances.total)}
          sub="Manual capital pool"
          tone="blue"
          footnote="Click to adjust"
          onClick={() => openModal({ kind: 'capital' })}
        />
        <MetricCard
          label="Available Capital"
          value={formatINR(balances.available)}
          sub="Confirmed & ready"
          tone="green"
          footnote="Excludes expected refunds"
          onClick={() => navigate('/rotation')}
        />
        <MetricCard
          label="Reserved Capital"
          value={formatINR(balances.reserved)}
          sub="Pre-mandate recorded"
          tone="blue"
          footnote="Not yet bank-blocked"
          onClick={() => navigate('/applications')}
        />
        <MetricCard
          label="Actually Blocked"
          value={formatINR(balances.blocked)}
          sub="Mandates approved"
          tone="amber"
          footnote="Locked in bank ASBA"
          onClick={() => navigate('/applications')}
        />
        <MetricCard
          label="Expected Refunds"
          value={formatINR(balances.expectedRefunds)}
          sub={`Released history: ${formatINR(balances.confirmedReleased)}`}
          tone="violet"
          footnote="Not counted as available"
          onClick={() => navigate('/applications')}
        />
      </div>

      {/* Secondary Operational Metrics */}
      <div className="grid-kpi-5">
        <MetricCard
          label="Confirmed Refunds"
          value={formatINR(balances.confirmedReleased)}
          sub="Cumulative released"
          tone="green"
        />
        <MetricCard
          label="Active Applications"
          value={activeApps.length}
          sub={`${applications.length} total recorded`}
          tone="amber"
          onClick={() => navigate('/applications')}
        />
        <MetricCard
          label="Demat Accounts"
          value={profiles.filter((p) => p.status === 'Active').length}
          sub={`${profiles.length} total profiles`}
          tone="blue"
          onClick={() => navigate('/accounts')}
        />
        <MetricCard
          label="Upcoming Allotments"
          value={upcomingAllotments}
          sub="Scheduled basis dates"
          tone="violet"
          onClick={() => navigate('/calendar')}
        />
        <MetricCard
          label="Upcoming Listings"
          value={upcomingListings}
          sub="Scheduled exchange debuts"
          tone="green"
          onClick={() => navigate('/calendar')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid-2-asym">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Capital Availability Timeline</h3>
              <p className="card-desc">
                Confirmed funds (solid green) vs projected if expected refunds
                release on schedule (dashed blue).
              </p>
            </div>
            <div className="tabs-bar">
              <button
                type="button"
                className={`tab-btn ${horizon === 30 ? 'active' : ''}`}
                onClick={() => setHorizon(30)}
              >
                30d
              </button>
              <button
                type="button"
                className={`tab-btn ${horizon === 60 ? 'active' : ''}`}
                onClick={() => setHorizon(60)}
              >
                60d
              </button>
            </div>
          </div>
          <div style={{ width: '100%', height: 245 }}>
            <ResponsiveContainer>
              <AreaChart data={timelineData}>
                <defs>
                  <linearGradient id="availGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Area
                  type="monotone"
                  dataKey="projectedWithExpectedRefunds"
                  name="Projected (incl. expected refunds)"
                  stroke="#60a5fa"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="confirmedAvailable"
                  name="Confirmed available"
                  stroke="#34d399"
                  strokeWidth={2}
                  fill="url(#availGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Capital Distribution</h3>
              <p className="card-desc">Current tracked allocation breakdown</p>
            </div>
            <Badge tone="green">LIVE LEDGER</Badge>
          </div>
          <div
            className="flex-row wrap"
            style={{ justifyContent: 'space-around', minHeight: 220 }}
          >
            <div className="donut-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      pieData.length
                        ? pieData
                        : [{ name: 'Available', value: 1, color: '#34d399' }]
                    }
                    dataKey="value"
                    innerRadius={64}
                    outerRadius={88}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {(pieData.length
                      ? pieData
                      : [{ name: 'Available', value: 1, color: '#34d399' }]
                    ).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center">
                <strong className="tabular" style={{ fontSize: 16 }}>
                  {formatCompactINR(balances.total)}
                </strong>
                <span className="cell-sub">Tracked Pool</span>
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 160 }}>
              {pieData.length === 0 ? (
                <p className="muted-note">No tracked capital allocated yet.</p>
              ) : (
                pieData.map((item) => (
                  <div
                    key={item.name}
                    className="flex-between"
                    style={{
                      padding: '9px 0',
                      borderBottom: '1px solid var(--border-subtle)',
                      fontSize: 12,
                    }}
                  >
                    <span className="flex-row">
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: item.color,
                        }}
                      />
                      {item.name}
                    </span>
                    <strong className="tabular" style={{ color: 'var(--text-primary)' }}>
                      {formatINR(item.value)}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Upcoming Fund Releases */}
      <section className="card card-flush" style={{ marginBottom: 16 }}>
        <div
          className="card-header"
          style={{ padding: '16px 18px 12px', marginBottom: 0 }}
        >
          <div>
            <h3 className="card-title">Upcoming Fund Releases</h3>
            <p className="card-desc">
              Blocked funds and expected refunds awaiting confirmed bank unblock
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/rotation')}
          >
            Open Rotation Planner <ArrowRight size={13} />
          </button>
        </div>
        {upcomingFundReleases.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
            No funds currently blocked or awaiting refund release.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPO</th>
                  <th>Demat Account</th>
                  <th className="text-right">Expected Release</th>
                  <th>Expected Date</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {upcomingFundReleases.map((row) => (
                  <tr key={row.app.id}>
                    <td>
                      <span className="cell-primary">{row.ipoName}</span>
                      <span className="cell-sub">{row.app.broker}</span>
                    </td>
                    <td>{row.accName}</td>
                    <td className="text-right tabular">
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatINR(row.expectedAmount)}
                      </strong>
                    </td>
                    <td>
                      {row.expectedDate
                        ? formatDate(row.expectedDate, settings.dateFormat)
                        : '—'}
                      {row.overdue && (
                        <span className="cell-sub" style={{ color: 'var(--accent-red)' }}>
                          Overdue — check bank
                        </span>
                      )}
                    </td>
                    <td>
                      <Badge
                        tone={row.overdue ? 'red' : statusBadgeTone(row.app.status)}
                      >
                        {row.overdue ? 'Overdue' : row.app.status}
                      </Badge>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          handleQuickRelease(
                            row.app.id,
                            row.app.releasedAmount + row.expectedAmount,
                            row.ipoName
                          )
                        }
                      >
                        <CheckCircle2 size={13} /> Confirm Release
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bottom Row: Upcoming Events + Recent Activity */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Upcoming Events</h3>
              <p className="card-desc">Dates from your IPO & application records</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/calendar')}
            >
              Calendar <ArrowRight size={13} />
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={18} />}
              title="No upcoming dates"
              description="Add IPO dates or record an application to populate your schedule."
            />
          ) : (
            upcomingEvents.map((ev) => (
              <div key={ev.id} className="list-row">
                <div
                  className={`row-icon ${
                    ev.type === 'IPO_OPEN'
                      ? 'blue'
                      : ev.type === 'IPO_CLOSE' || ev.type === 'REFUND_EXPECTED'
                      ? 'amber'
                      : ev.type === 'ALLOTMENT'
                      ? 'violet'
                      : 'green'
                  }`}
                >
                  {ev.type === 'LISTING' ? (
                    <TrendingUp size={15} />
                  ) : ev.type.startsWith('REFUND') ? (
                    <RefreshCw size={14} />
                  ) : (
                    <Clock3 size={15} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="cell-primary">{ev.title}</span>
                  <span className="cell-sub">{ev.subtitle}</span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="tabular" style={{ fontSize: 12, fontWeight: 600 }}>
                    {formatDate(ev.date, settings.dateFormat)}
                  </div>
                  {ev.amount != null && ev.amount > 0 && (
                    <span className="cell-sub tabular">{formatINR(ev.amount)}</span>
                  )}
                </div>
              </div>
            ))
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Activity</h3>
              <p className="card-desc">Latest auditable changes in IndexedDB</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/analytics')}
            >
              Ledger <ArrowRight size={13} />
            </button>
          </div>
          {activities.length === 0 ? (
            <EmptyState
              icon={<Clock3 size={18} />}
              title="No activity yet"
              description="Recording applications, updating statuses, or adjusting capital will appear here."
            />
          ) : (
            activities.slice(0, 7).map((act) => (
              <div key={act.id} className="list-row">
                <div
                  className={`row-icon ${
                    act.entityType === 'capital'
                      ? 'green'
                      : act.entityType === 'sync'
                      ? 'blue'
                      : 'violet'
                  }`}
                >
                  <Clock3 size={14} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="cell-primary">{act.label}</span>
                  {act.detail && <span className="cell-sub">{act.detail}</span>}
                </div>
                <span className="cell-sub" style={{ whiteSpace: 'nowrap' }}>
                  {formatTimestamp(act.date)}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
