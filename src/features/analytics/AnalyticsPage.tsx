import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartNoAxesCombined, Info } from 'lucide-react';
import {
  Badge,
  EmptyState,
  MetricCard,
  PageHeader,
} from '../../components/ui';
import {
  buildAccountSummaries,
  calculateCapitalBalances,
  remainingBlockedForApp,
} from '../../finance';
import { useAppStore } from '../../store/useAppStore';
import { APPLICATION_STATUSES } from '../../types/domain';
import {
  formatCompactINR,
  formatINR,
  formatTimestamp,
} from '../../utils/format';

export function AnalyticsPage() {
  const { balances, applications, profiles, ipos, transactions, settings } =
    useAppStore();

  const [accountFilter, setAccountFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Mainboard' | 'SME'>(
    'ALL'
  );
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const ipoMap = useMemo(() => new Map(ipos.map((i) => [i.id, i])), [ipos]);

  const filteredApps = useMemo(
    () =>
      applications.filter((a) => {
        if (accountFilter !== 'ALL' && a.accountId !== accountFilter) return false;
        if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
        const cat = ipoMap.get(a.ipoId)?.category;
        if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
        if (fromDate && a.applicationDate < fromDate) return false;
        if (toDate && a.applicationDate > toDate) return false;
        return true;
      }),
    [applications, accountFilter, categoryFilter, statusFilter, fromDate, toDate, ipoMap]
  );

  const filteredBalances = useMemo(
    () => calculateCapitalBalances(settings.totalCapital, filteredApps),
    [settings.totalCapital, filteredApps]
  );

  const accountSummaries = useMemo(
    () => buildAccountSummaries(profiles, filteredApps),
    [profiles, filteredApps]
  );

  const allottedCount = filteredApps.filter(
    (a) =>
      a.status === 'Allotted' ||
      a.status === 'Partially Allotted' ||
      (a.sharesAllotted > 0 && a.status === 'Completed')
  ).length;
  const notAllottedCount = filteredApps.filter(
    (a) =>
      a.status === 'Not Allotted' ||
      a.status === 'Refund Pending' ||
      (a.sharesAllotted === 0 &&
        (a.status === 'Fully Released' || a.status === 'Completed'))
  ).length;
  const totalRealizedPnL = filteredApps.reduce(
    (s, a) => s + (a.realizedPnL || 0),
    0
  );

  const utilizationPie = [
    { name: 'Available', value: balances.available, color: '#34d399' },
    { name: 'Reserved', value: balances.reserved, color: '#60a5fa' },
    { name: 'Blocked', value: balances.blocked, color: '#f5b041' },
    { name: 'Debited', value: balances.debited, color: '#a78bfa' },
  ].filter((d) => d.value > 0);

  const monthlyData = useMemo(() => {
    const map = new Map<string, { month: string; applied: number; debited: number; released: number }>();
    for (const a of filteredApps) {
      const month = (a.applicationDate || '').slice(0, 7) || 'Unknown';
      const entry = map.get(month) || { month, applied: 0, debited: 0, released: 0 };
      entry.applied += a.amount;
      entry.debited += a.debitedAmount;
      entry.released += a.releasedAmount;
      map.set(month, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredApps]);

  const accountChartData = accountSummaries.map((s) => ({
    name: s.profile.nickname,
    applied: s.totalAppliedCapital,
    blocked: s.currentlyBlocked,
  }));

  const allotmentChartData = [
    { name: 'Allotted / Partial', value: allottedCount, color: '#34d399' },
    { name: 'Not Allotted', value: notAllottedCount, color: '#f87171' },
    {
      name: 'Pending / Other',
      value: Math.max(0, filteredApps.length - allottedCount - notAllottedCount),
      color: '#60a5fa',
    },
  ].filter((x) => x.value > 0);

  return (
    <div>
      <PageHeader
        eyebrow="PORTFOLIO REPORTS & AUDIT LEDGER"
        title="Analytics & Reports"
        subtitle="Capital utilization, monthly movement, account-wise activity, allotment outcomes, and manually entered realized P&L."
      />

      <div className="alert alert-blue">
        <Info size={16} />
        <span>
          <strong>Reporting integrity:</strong> GMP-based hypothetical gains are
          never presented as realized profit. Realized P&amp;L reflects only
          shares allotted and manual listing sell prices you record.
        </span>
      </div>

      {/* Filters */}
      <div className="toolbar">
        <div className="toolbar-group">
          <select
            className="inline-select"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
          >
            <option value="ALL">All accounts</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname}
              </option>
            ))}
          </select>
          <select
            className="inline-select"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | 'Mainboard' | 'SME')
            }
          >
            <option value="ALL">Mainboard & SME</option>
            <option value="Mainboard">Mainboard</option>
            <option value="SME">SME</option>
          </select>
          <select
            className="inline-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All statuses</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            className="inline-select"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
          />
          <input
            className="inline-select"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
          />
        </div>
      </div>

      <div className="grid-kpi-5">
        <MetricCard
          label="Total Capital Used"
          value={formatINR(filteredBalances.debited + filteredBalances.blocked + filteredBalances.reserved)}
          sub="Reserved + Blocked + Debited"
          tone="blue"
        />
        <MetricCard
          label="Currently Blocked"
          value={formatINR(filteredBalances.blocked)}
          sub="In filtered records"
          tone="amber"
        />
        <MetricCard
          label="Applications"
          value={filteredApps.length}
          sub={`${allottedCount} allotted · ${notAllottedCount} not allotted`}
          tone="violet"
        />
        <MetricCard
          label="Debited on Allotment"
          value={formatINR(filteredBalances.debited)}
          sub="Permanent cost basis"
          tone="violet"
        />
        <MetricCard
          label="Realized P&L"
          value={`${totalRealizedPnL >= 0 ? '+' : ''}${formatINR(totalRealizedPnL)}`}
          sub="From manual sell prices"
          tone={totalRealizedPnL >= 0 ? 'green' : 'red'}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Capital Utilization</h3>
              <p className="card-desc">Total portfolio allocation</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={
                    utilizationPie.length
                      ? utilizationPie
                      : [{ name: 'Available', value: 1, color: '#34d399' }]
                  }
                  dataKey="value"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                  stroke="none"
                >
                  {(utilizationPie.length
                    ? utilizationPie
                    : [{ name: 'Available', value: 1, color: '#34d399' }]
                  ).map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatINR(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Allotment History</h3>
              <p className="card-desc">Outcome distribution of filtered applications</p>
            </div>
          </div>
          {allotmentChartData.length === 0 ? (
            <EmptyState
              icon={<ChartNoAxesCombined size={18} />}
              title="No application data"
              description="Record applications to inspect allotment ratios."
            />
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={allotmentChartData}
                    dataKey="value"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {allotmentChartData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Monthly Capital Movement</h3>
              <p className="card-desc">Applied vs debited vs released by month</p>
            </div>
          </div>
          {monthlyData.length === 0 ? (
            <EmptyState
              icon={<ChartNoAxesCombined size={18} />}
              title="No monthly history"
              description="Data appears once applications are recorded."
            />
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Line
                    type="monotone"
                    dataKey="applied"
                    name="Applied"
                    stroke="#60a5fa"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="released"
                    name="Released"
                    stroke="#34d399"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="debited"
                    name="Debited"
                    stroke="#a78bfa"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Account-Wise Capital Usage</h3>
              <p className="card-desc">Total applied vs currently blocked per account</p>
            </div>
          </div>
          {accountChartData.length === 0 ? (
            <EmptyState
              icon={<ChartNoAxesCombined size={18} />}
              title="No accounts yet"
              description="Add Demat accounts to compare usage."
            />
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={accountChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Bar
                    dataKey="applied"
                    name="Applied Capital"
                    fill="#60a5fa"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="blocked"
                    name="Currently Blocked"
                    fill="#f5b041"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Auditable Transaction Ledger */}
      <section className="card card-flush" style={{ marginTop: 14 }}>
        <div
          className="card-header"
          style={{ padding: '16px 18px 12px', marginBottom: 0 }}
        >
          <div>
            <h3 className="card-title">Capital Transaction Audit Ledger</h3>
            <p className="card-desc">
              Every financial calculation traces back to a recorded ledger entry
            </p>
          </div>
          <Badge>{transactions.length} entries</Badge>
        </div>
        {transactions.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
            No capital ledger transactions yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Type</th>
                  <th>Note</th>
                  <th className="text-right">Δ Available</th>
                  <th className="text-right">Δ Reserved</th>
                  <th className="text-right">Δ Blocked</th>
                  <th className="text-right">Δ Debited</th>
                </tr>
              </thead>
              <tbody>
                {transactions.slice(0, 40).map((t) => (
                  <tr key={t.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {formatTimestamp(t.timestamp)}
                    </td>
                    <td>
                      <Badge>{t.type}</Badge>
                    </td>
                    <td>{t.note}</td>
                    <td
                      className="text-right tabular"
                      style={{
                        color:
                          t.deltaAvailable > 0
                            ? 'var(--accent-green)'
                            : t.deltaAvailable < 0
                            ? 'var(--accent-red)'
                            : undefined,
                      }}
                    >
                      {t.deltaAvailable === 0
                        ? '—'
                        : `${t.deltaAvailable > 0 ? '+' : ''}${formatINR(t.deltaAvailable)}`}
                    </td>
                    <td className="text-right tabular">
                      {t.deltaReserved === 0
                        ? '—'
                        : `${t.deltaReserved > 0 ? '+' : ''}${formatINR(t.deltaReserved)}`}
                    </td>
                    <td className="text-right tabular">
                      {t.deltaBlocked === 0
                        ? '—'
                        : `${t.deltaBlocked > 0 ? '+' : ''}${formatINR(t.deltaBlocked)}`}
                    </td>
                    <td className="text-right tabular">
                      {t.deltaDebited === 0
                        ? '—'
                        : `${t.deltaDebited > 0 ? '+' : ''}${formatINR(t.deltaDebited)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
