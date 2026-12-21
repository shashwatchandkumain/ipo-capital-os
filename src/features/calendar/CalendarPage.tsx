import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { Badge, EmptyState, PageHeader } from '../../components/ui';
import { buildCalendarEvents } from '../../finance';
import { useAppStore } from '../../store/useAppStore';
import type { CalendarEvent } from '../../types/domain';
import {
  addDaysISO,
  formatDate,
  formatINR,
  todayISO,
} from '../../utils/format';

type CalView = 'month' | 'week' | 'timeline' | 'upcoming';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const { ipos, applications, profiles, settings, openModal } = useAppStore();
  const [view, setView] = useState<CalView>('month');
  const [cursorDate, setCursorDate] = useState(todayISO());

  const today = todayISO();
  const events = useMemo(
    () => buildCalendarEvents(ipos, applications, profiles),
    [ipos, applications, profiles]
  );

  const openEventRecord = (ev: CalendarEvent) => {
    if (ev.applicationId) {
      const app = applications.find((a) => a.id === ev.applicationId);
      if (app) {
        openModal({ kind: 'transition', app });
        return;
      }
    }
    if (ev.ipoId) {
      const ipo = ipos.find((i) => i.id === ev.ipoId);
      if (ipo) openModal({ kind: 'ipo', editing: ipo });
    }
  };

  // Monthly grid computation
  const monthCells = useMemo(() => {
    const dt = new Date(`${cursorDate}T12:00:00`);
    const year = dt.getFullYear();
    const month = dt.getMonth();
    const firstDay = new Date(year, month, 1, 12);
    const startOffset = firstDay.getDay();
    const startISO = addDaysISO(
      `${year}-${String(month + 1).padStart(2, '0')}-01`,
      -startOffset
    );
    return Array.from({ length: 42 }, (_, idx) => {
      const iso = addDaysISO(startISO, idx);
      const cellDate = new Date(`${iso}T12:00:00`);
      return {
        iso,
        day: cellDate.getDate(),
        inMonth: cellDate.getMonth() === month,
        isToday: iso === today,
        events: events.filter((e) => e.date === iso),
      };
    });
  }, [cursorDate, events, today]);

  // Weekly computation
  const weekDays = useMemo(() => {
    const dt = new Date(`${cursorDate}T12:00:00`);
    const startISO = addDaysISO(cursorDate, -dt.getDay());
    return Array.from({ length: 7 }, (_, idx) => {
      const iso = addDaysISO(startISO, idx);
      return {
        iso,
        dayName: DAY_NAMES[idx],
        isToday: iso === today,
        events: events.filter((e) => e.date === iso),
      };
    });
  }, [cursorDate, events, today]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(`${cursorDate}T12:00:00`);
    dt.setMonth(dt.getMonth() + delta);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    setCursorDate(`${y}-${m}-01`);
  };

  const monthLabel = new Date(`${cursorDate}T12:00:00`).toLocaleDateString(
    'en-IN',
    { month: 'long', year: 'numeric' }
  );

  const upcomingEvents = events.filter((e) => e.date >= today);

  const eventLabel = (type: CalendarEvent['type']) => {
    switch (type) {
      case 'IPO_OPEN':
        return { label: 'IPO Open', tone: 'blue' as const };
      case 'IPO_CLOSE':
        return { label: 'IPO Close', tone: 'amber' as const };
      case 'ALLOTMENT':
        return { label: 'Allotment', tone: 'violet' as const };
      case 'REFUND_EXPECTED':
        return { label: 'Refund Exp.', tone: 'amber' as const };
      case 'REFUND_ACTUAL':
        return { label: 'Released', tone: 'green' as const };
      case 'LISTING':
        return { label: 'Listing', tone: 'green' as const };
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="EVENT SCHEDULE"
        title="IPO Calendar"
        subtitle="Opening, closing, allotment, expected refund unblock, actual release, and listing milestones across your portfolio."
        actions={
          <div className="tabs-bar">
            {(
              [
                ['month', 'Monthly'],
                ['week', 'Weekly'],
                ['timeline', 'Timeline'],
                ['upcoming', 'Upcoming'],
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
        }
      />

      <div className="flex-row wrap" style={{ gap: 8, marginBottom: 14 }}>
        <Badge tone="blue">IPO Opening</Badge>
        <Badge tone="amber">IPO Closing / Expected Refund</Badge>
        <Badge tone="violet">Allotment</Badge>
        <Badge tone="green">Listing / Actual Release</Badge>
      </div>

      {view === 'month' && (
        <section className="card card-flush">
          <div
            className="flex-between"
            style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}
          >
            <strong style={{ fontSize: 15 }}>{monthLabel}</strong>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCursorDate(today)}
              >
                Today
              </button>
              <button
                type="button"
                className="icon-btn bordered"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="icon-btn bordered"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <div className="cal-grid" style={{ minWidth: 700 }}>
              {DAY_NAMES.map((d) => (
                <div key={d} className="cal-day-head">
                  {d}
                </div>
              ))}
              {monthCells.map((cell) => (
                <div
                  key={cell.iso}
                  className={`cal-cell ${cell.inMonth ? '' : 'muted'} ${
                    cell.isToday ? 'today' : ''
                  }`}
                >
                  <div className="cal-date-num">{cell.day}</div>
                  {cell.events.slice(0, 3).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      className={`cal-event-chip ${ev.type.toLowerCase()}`}
                      title={`${ev.title} (${ev.subtitle})`}
                      onClick={() => openEventRecord(ev)}
                    >
                      {ev.title}
                    </button>
                  ))}
                  {cell.events.length > 3 && (
                    <span className="cell-sub" style={{ fontSize: 10 }}>
                      +{cell.events.length - 3} more
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {view === 'week' && (
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              Week of {formatDate(weekDays[0].iso, settings.dateFormat)}
            </h3>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCursorDate(today)}
              >
                This Week
              </button>
              <button
                type="button"
                className="icon-btn bordered"
                onClick={() => setCursorDate(addDaysISO(cursorDate, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="icon-btn bordered"
                onClick={() => setCursorDate(addDaysISO(cursorDate, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="grid-kpi" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            {weekDays.map((d) => (
              <div
                key={d.iso}
                className="card"
                style={{
                  padding: 12,
                  borderColor: d.isToday ? 'var(--accent-green)' : undefined,
                  background: 'var(--bg-surface-elevated)',
                }}
              >
                <div className="flex-between" style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 12 }}>{d.dayName}</strong>
                  <span className="cell-sub">
                    {formatDate(d.iso, settings.dateFormat)}
                  </span>
                </div>
                {d.events.length === 0 ? (
                  <span className="cell-sub">No events</span>
                ) : (
                  <div className="stack-sm">
                    {d.events.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        className={`cal-event-chip ${ev.type.toLowerCase()}`}
                        onClick={() => openEventRecord(ev)}
                        style={{ whiteSpace: 'normal', padding: '5px 7px' }}
                      >
                        <div>{ev.title}</div>
                        {ev.amount ? (
                          <div className="tabular" style={{ opacity: 0.8 }}>
                            {formatINR(ev.amount)}
                          </div>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {(view === 'timeline' || view === 'upcoming') && (
        <section className="card">
          {(view === 'upcoming' ? upcomingEvents : events).length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={20} />}
              title="No scheduled events"
              description="Add IPO dates or record applications to see opening, allotment, refund, and listing milestones."
            />
          ) : (
            (view === 'upcoming' ? upcomingEvents : events).map((ev) => {
              const info = eventLabel(ev.type);
              return (
                <div
                  key={ev.id}
                  className="list-row"
                  style={{ cursor: 'pointer' }}
                  onClick={() => openEventRecord(ev)}
                >
                  <div className={`row-icon ${info.tone}`}>
                    {ev.type === 'LISTING' ? (
                      <TrendingUp size={15} />
                    ) : ev.type.startsWith('REFUND') ? (
                      <RefreshCw size={14} />
                    ) : (
                      <Clock3 size={15} />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="flex-row wrap">
                      <span className="cell-primary">{ev.title}</span>
                      <Badge tone={info.tone}>{info.label}</Badge>
                    </div>
                    <span className="cell-sub">{ev.subtitle}</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: 12.5 }}>
                      {formatDate(ev.date, settings.dateFormat)}
                    </div>
                    {ev.amount ? (
                      <span className="cell-sub tabular">{formatINR(ev.amount)}</span>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
