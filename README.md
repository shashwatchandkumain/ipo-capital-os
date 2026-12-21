# IPO CAPITAL OS

Private, local-first **Personal IPO Intelligence, Portfolio & Capital Rotation Management System**.

> **Important:** This is a **RECORD-ONLY** tracking dashboard. It never submits IPO applications, accesses broker credentials, initiates UPI mandates, transfers money, or performs financial transactions. Always apply manually through Groww or your broker as an eligible individual account holder.

## Features

- **Portfolio Overview Dashboard**: Total tracked capital, available, reserved, actually blocked, expected refunds, confirmed refunds, active applications, Demat account count, upcoming allotments & listings, capital distribution donut chart, 30/60-day availability timeline, upcoming fund releases with quick confirm-release, and recent activity log.
- **Capital Rotation Planner ("What Can I Apply For Next?")**: 30/60/90-day capital projection separating confirmed available cash from unconfirmed expected refunds, evaluating every Open/Upcoming IPO with funding status, risk flags, and suggested unused eligible Demat account.
- **Record-Only Application Tracker**: Full 14-state lifecycle (`Draft` through `Completed`), auto-calculated exact lot amount with confirmation-gated manual override, duplicate PAN/account warnings, idempotent status transitions, partial allotment tracking, listing sell price / realized P&L tracking, and CSV export.
- **Demat Account Management**: Unlimited account profiles with masked PAN / Demat / bank references only, active/inactive toggle, delete confirmation, account-wise metrics, and filtered history.
- **Live IPO Tracker & GMP Adapter**: Open / Upcoming / Closed / Listed / Mainboard / SME tabs, search & investment filters, modular provider adapter (`src/services/gmpProvider.ts`) connected to Cloudflare Worker proxy (`workers/gmp-proxy`), freshness indicators, rate-limit protection, visible attribution, and legal disable toggle.
- **IPO Calendar**: Monthly grid, Weekly cards, Timeline, and Upcoming list with click-to-open records.
- **Analytics & Reports**: Capital utilization, allotment history, monthly movement, account-wise usage charts, realized P&L (never hypothetical GMP), filters, and full auditable capital transaction ledger.
- **Local-First Storage & Backups**: IndexedDB via Dexie.js v2 with schema migration from v1 across 11 entities (`settings`, `capitalAccounts`, `profiles`, `ipos`, `applications`, `capitalTransactions`, `refundEvents`, `calendarEvents`, `gmpHistory`, `notifications`, `activities`). Full JSON backup/restore, CSV exports, and one-click `DEMO DATA` loader/remover.

## Quick Start

```bash
npm install
npm run dev
```

Run tests:

```bash
npm test
```

Production build:

```bash
npm run build
```

## Architecture

```text
src/
  components/
    modals/ModalHost.tsx        # Record Application, Demat Profile, IPO, Status Transition, Capital Adjust
    ui/index.tsx                # Accessible UI primitives (PageHeader, MetricCard, Badge, Modal, ConfirmDialog)
  database/db.ts                # Dexie v2 schema, v1->v2 migration, JSON backup/restore
  features/
    dashboard/DashboardPage.tsx
    capital-rotation/CapitalRotationPage.tsx
    applications/ApplicationsPage.tsx
    demat/DematAccountsPage.tsx
    ipo-tracker/LiveIPOsPage.tsx
    calendar/CalendarPage.tsx
    analytics/AnalyticsPage.tsx
    settings/SettingsPage.tsx
  layouts/AppLayout.tsx         # Collapsible sidebar, topbar, global search, reminders popover, theme toggle
  services/
    appService.ts               # Idempotent DB mutations, refund sync, transaction ledger
    demoData.ts                 # Clearly labeled DEMO DATA loader/remover
    gmpProvider.ts              # Modular normalized provider adapter
  store/useAppStore.ts          # Zustand store
  styles/                       # Semantic dark/light design tokens, layout, components
  types/domain.ts               # Full TypeScript domain model
  utils/format.ts               # INR formatting, date utils, CSV escaping, masking
  finance.ts                    # Pure calculation, transition, planner, timeline & notification engines
  __tests__/finance.test.ts     # Vitest unit tests
workers/gmp-proxy/              # Optional Cloudflare Worker proxy for IPO Guru API
.github/workflows/deploy.yml    # GitHub Pages deployment workflow
```

## GitHub Pages Deployment

1. Push this repository to GitHub on branch `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` builds with `GITHUB_PAGES=true` (setting Vite base to `/ipo-capital-os/`). Update `vite.config.ts` if your repository name differs.
4. Routing uses `HashRouter` so direct page reloads work cleanly on GitHub Pages.

## Supabase Cloud Sync (Optional)

The app works completely offline using IndexedDB. To enable cross-device sync and auth:

1. Schema migration is in `supabase/migrations/20261221000000_init_ipo_capital_os.sql` (all 9 tables have forced Row Level Security restricted `TO authenticated` with `(select auth.uid()) = user_id`).
2. Copy `.env.example` to `.env.local` and set:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` (modern publishable key — **never** use a `service_role`/secret key in frontend code)
3. For GitHub Pages builds, add those same two variables as repository **Settings → Secrets and variables → Actions** secrets.
4. Open **Settings → Supabase Cloud Sync**, sign in (email/password or magic link), and click **Sync Now**. Demo records (`isDemo: true`) are skipped automatically so sample data never pollutes your cloud database.

## Live IPO / GMP Proxy (Optional Cloudflare Worker)

Never put API keys in Vite environment variables or frontend code.

1. Follow `workers/gmp-proxy/README.md` to configure the `IPOGURU_API_KEY` Worker secret and deploy.
2. Paste your deployed Worker URL into **Settings → GMP & Live IPO Provider Proxy**.
3. Respect the provider's free-plan rate limit (10 requests/day, 1 request/minute) and keep visible attribution enabled.
4. If GMP display is restricted in your jurisdiction, toggle it off in **Settings**.

## Data Privacy & Disclaimer

- Data stored in IndexedDB stays strictly in this browser profile on this device and is **not** automatically synced across devices.
- Export regular JSON backups in **Settings** and **never** commit backup files or secrets to GitHub.
- All capital figures are labeled as **Tracked Capital** — not verified bank balances.
- GMP is unofficial and speculative and never guaranteed listing profit.
