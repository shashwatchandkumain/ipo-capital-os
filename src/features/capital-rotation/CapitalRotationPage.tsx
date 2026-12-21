import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Badge,
  EmptyState,
  MetricCard,
  PageHeader,
  statusBadgeTone,
} from '../../components/ui';
import {
  buildCapitalTimeline,
  buildRotationPlan,
  remainingBlockedForApp,
} from '../../finance';
import { useAppStore } from '../../store/useAppStore';
import { formatCompactINR, formatDate, formatINR, todayISO } from '../../utils/format';

export function CapitalRotationPage() {
  const { balances, ipos, applications, profiles, settings, openModal } =
    useAppStore();
  const [horizon, setHorizon] = useState<30 | 60 | 90>(30);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const today = todayISO();

  const opportunities = useMemo(
    () => buildRotationPlan(balances.total, ipos, applications, profiles, today),
    [balances.total, ipos, applications, profiles, today]
  );

  const filteredOpps = useMemo(
    () =>
      statusFilter === 'ALL'
        ? opportunities
        : opportunities.filter((o) => o.fundingStatus === statusFilter),
    [opportunities, statusFilter]
  );

  const timeline = useMemo(
    () => buildCapitalTimeline(balances.total, applications, ipos, horizon, today),
    [balances.total, applications, ipos, horizon, today]
  );

  const activeBlockedApps = useMemo(() => {
    const ipoMap = new Map(ipos.map((i) => [i.id, i]));
    const accMap = new Map(profiles.map((p) => [p.id, p]));
    return applications
      .filter((a) => remainingBlockedForApp(a) > 0 || a.releasedAmount > 0)
      .map((a) => ({
        app: a,
        ipoName: ipoMap.get(a.ipoId)?.name || 'IPO',
        accName: accMap.get(a.accountId)?.nickname || 'Account',
        remaining: remainingBlockedForApp(a),
      }))
      .sort((a, b) =>
        (a.app.expectedRefundDate || '9999').localeCompare(
          b.app.expectedRefundDate || '9999'
        )
      );
  }, [applications, ipos, profiles]);

  const readyCount = opportunities.filter(
    (o) => o.fundingStatus === 'Capital Available'
  ).length;
  const refundDependentCount = opportunities.filter(
    (o) =>
      o.fundingStatus === 'Capital Expected Before Closing' ||
      o.fundingStatus === 'Refund Confirmation Pending'
  ).length;

  return (
    <div>
      <PageHeader
        eyebrow="CAPITAL ROTATION PLANNER"
        title="What can I apply for next?"
        subtitle="Kitna paisa free hai, kitna block hai, refund kab aayega — aur agle IPO ke liye kaunsa PAN free hai."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openModal({ kind: 'capital' })}
            >
              <SlidersHorizontal size={15} /> Adjust Capital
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

      <div className="alert alert-blue">
        <ShieldCheck size={16} />
        <span>
          <strong>Conservative planning rule:</strong> Expected refunds are{' '}
          <strong>NOT</strong> guaranteed available cash. Only confirmed
          available funds satisfy <em>Capital Available</em>. Always apply
          manually through eligible independent PAN holders.
        </span>
      </div>

      <div className="grid-kpi-5">
        <MetricCard
          label="Confirmed Available"
          value={formatINR(balances.available)}
          sub="Usable today (tracked)"
          tone="green"
        />
        <MetricCard
          label="Reserved Funds"
          value={formatINR(balances.reserved)}
          sub="Awaiting UPI mandate"
          tone="blue"
        />
        <MetricCard
          label="Blocked Funds"
          value={formatINR(balances.blocked)}
          sub="Locked in ASBA mandates"
          tone="amber"
        />
        <MetricCard
          label="Expected Refunds"
          value={formatINR(balances.expectedRefunds)}
          sub="Pending bank confirmation"
          tone="violet"
        />
        <MetricCard
          label="Ready IPOs"
          value={readyCount}
          sub={`${refundDependentCount} awaiting refund timing`}
          tone="green"
        />
      </div>

      {/* 30 / 60 / 90 Day Rotation Timeline */}
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div>
            <h3 className="card-title">
              {horizon}-Day Capital Availability Projection
            </h3>
            <p className="card-desc">
              Solid green line = confirmed tracked capital. Dashed blue =
              projected capital if pending refunds clear on expected dates.
            </p>
          </div>
          <div className="tabs-bar">
            {([30, 60, 90] as const).map((h) => (
              <button
                key={h}
                type="button"
                className={`tab-btn ${horizon === h ? 'active' : ''}`}
                onClick={() => setHorizon(h)}
              >
                {h} days
              </button>
            ))}
          </div>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <AreaChart data={timeline}>
              <defs>
                <linearGradient id="projGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={58}
                tickFormatter={(v) => formatCompactINR(Number(v))}
              />
              <Tooltip formatter={(val: number) => formatINR(val)} />
              <Area
                type="monotone"
                dataKey="projectedWithExpectedRefunds"
                name="Projected (if refunds arrive)"
                stroke="#60a5fa"
                strokeDasharray="4 4"
                strokeWidth={2}
                fill="url(#projGrad)"
              />
              <Area
                type="monotone"
                dataKey="confirmedAvailable"
                name="Confirmed available today"
                stroke="#34d399"
                strokeWidth={2}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Opportunity Matrix */}
      <section className="card card-flush" style={{ marginBottom: 16 }}>
        <div
          className="card-header"
          style={{ padding: '16px 18px 12px', marginBottom: 0, flexWrap: 'wrap' }}
        >
          <div>
            <h3 className="card-title">Open & Upcoming IPO Opportunities</h3>
            <p className="card-desc">
              Evaluated against confirmed balance, refund timing before close,
              and per-account usage.
            </p>
          </div>
          <select
            className="inline-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by funding status"
          >
            <option value="ALL">All statuses</option>
            <option value="Capital Available">Capital Available</option>
            <option value="Capital Expected Before Closing">
              Capital Expected Before Closing
            </option>
            <option value="Refund Confirmation Pending">
              Refund Confirmation Pending
            </option>
            <option value="Insufficient Capital">Insufficient Capital</option>
            <option value="Account Already Used">Account Already Used</option>
            <option value="Manual Verification Required">
              Manual Verification Required
            </option>
          </select>
        </div>

        {filteredOpps.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight size={18} />}
            title="No upcoming IPOs to evaluate"
            description="Add upcoming IPO issues in Live IPOs (or load Demo Data in Dashboard) to see capital rotation recommendations."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPO</th>
                  <th>Closing Date</th>
                  <th className="text-right">Retail Required</th>
                  <th className="text-right">Expected by Close</th>
                  <th>Suggested Account</th>
                  <th>Funding Status</th>
                  <th>Recommendation</th>
                  <th className="text-right">Plan</th>
                </tr>
              </thead>
              <tbody>
                {filteredOpps.map((o) => (
                  <tr key={o.ipo.id}>
                    <td>
                      <span className="cell-primary">{o.ipo.name}</span>
                      <span className="cell-sub">
                        {o.ipo.category} · {o.ipo.retailMinLots || 1} lot min
                      </span>
                    </td>
                    <td>
                      <div>
                        {o.ipo.closeDate
                          ? formatDate(o.ipo.closeDate, settings.dateFormat)
                          : '—'}
                      </div>
                      {Number.isFinite(o.daysToClose) && (
                        <span className="cell-sub">
                          {o.daysToClose === 0
                            ? 'Closes today'
                            : `${o.daysToClose}d left`}
                        </span>
                      )}
                    </td>
                    <td className="text-right tabular">
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {o.requiredAmount > 0 ? formatINR(o.requiredAmount) : '—'}
                      </strong>
                    </td>
                    <td className="text-right tabular">
                      <div>{formatINR(o.expectedByClose)}</div>
                      {o.pendingRefundBeforeClose > 0 && (
                        <span
                          className="cell-sub"
                          style={{ color: 'var(--accent-amber)' }}
                        >
                          +{formatINR(o.pendingRefundBeforeClose)} unconfirmed
                        </span>
                      )}
                    </td>
                    <td>
                      {o.suggestedAccount ? (
                        <>
                          <span className="cell-primary">
                            {o.suggestedAccount.nickname}
                          </span>
                          <span className="cell-sub">
                            {o.suggestedAccount.broker} · {o.eligibleAccountsCount}{' '}
                            eligible
                          </span>
                        </>
                      ) : (
                        <span className="cell-sub">None available</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={statusBadgeTone(o.fundingStatus)}>
                        {o.fundingStatus}
                      </Badge>
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      <div style={{ fontSize: 11.5 }}>{o.recommendation}</div>
                      {o.riskFlags.length > 0 && (
                        <div
                          className="flex-row"
                          style={{
                            marginTop: 4,
                            color: 'var(--accent-amber)',
                            fontSize: 10.5,
                          }}
                        >
                          <AlertTriangle size={12} /> {o.riskFlags[0]}
                        </div>
                      )}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!o.suggestedAccount}
                        onClick={() =>
                          openModal({
                            kind: 'application',
                            presetIpoId: o.ipo.id,
                            presetAccountId: o.suggestedAccount?.id,
                          })
                        }
                      >
                        Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active Capital Lockup Ledger */}
      <section className="card card-flush">
        <div
          className="card-header"
          style={{ padding: '16px 18px 12px', marginBottom: 0 }}
        >
          <div>
            <h3 className="card-title">Existing Application Release Schedule</h3>
            <p className="card-desc">
              Every blocked and released amount feeding the rotation timeline
            </p>
          </div>
        </div>
        {activeBlockedApps.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
            No blocked or released fund entries yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPO</th>
                  <th>Account</th>
                  <th className="text-right">Applied</th>
                  <th>Status</th>
                  <th>Allotment</th>
                  <th>Expected Refund</th>
                  <th className="text-right">Expected Release</th>
                  <th>Actual Release</th>
                </tr>
              </thead>
              <tbody>
                {activeBlockedApps.map((row) => (
                  <tr key={row.app.id}>
                    <td>
                      <span className="cell-primary">{row.ipoName}</span>
                    </td>
                    <td>{row.accName}</td>
                    <td className="text-right tabular">
                      {formatINR(row.app.amount)}
                    </td>
                    <td>
                      <Badge tone={statusBadgeTone(row.app.status)}>
                        {row.app.status}
                      </Badge>
                    </td>
                    <td>
                      {formatDate(
                        row.app.expectedAllotmentDate,
                        settings.dateFormat
                      )}
                    </td>
                    <td>
                      {formatDate(
                        row.app.expectedRefundDate,
                        settings.dateFormat
                      )}
                    </td>
                    <td className="text-right tabular">
                      {formatINR(row.remaining)}
                    </td>
                    <td>
                      {row.app.actualReleaseDate
                        ? `${formatDate(
                            row.app.actualReleaseDate,
                            settings.dateFormat
                          )} · ${formatINR(row.app.releasedAmount)}`
                        : 'Pending'}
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
