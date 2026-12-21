-- IPO CAPITAL OS — Initial Supabase Postgres Schema
-- Local-first IndexedDB + optional authenticated cloud sync
-- Privacy & Security:
--   * Every table has Row Level Security (RLS) enabled and forced.
--   * Access restricted strictly TO authenticated with (select auth.uid()) = user_id.
--   * UPDATE policies enforce both USING and WITH CHECK so user_id cannot be reassigned.
--   * Zero broker credentials, UPI PINs, OTPs, or full PAN numbers are stored.

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. User Settings (1 row per auth user)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_capital numeric(14, 2) not null default 120000 check (total_capital >= 0),
  currency text not null default 'INR' check (currency in ('INR')),
  date_format text not null default 'DD MMM YYYY' check (date_format in ('DD MMM YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY')),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  worker_url text not null default '',
  gmp_enabled boolean not null default true,
  gmp_legal_acknowledged boolean not null default false,
  gmp_poll_interval_minutes integer not null default 0 check (gmp_poll_interval_minutes >= 0),
  provider_name text not null default 'IPO Guru',
  default_broker text not null default 'Groww',
  default_lots integer not null default 1 check (default_lots >= 1),
  notifications_enabled boolean not null default true,
  backup_reminder_days integer not null default 14 check (backup_reminder_days >= 1),
  last_backup_at timestamptz,
  last_sync_at timestamptz,
  sidebar_collapsed boolean not null default false,
  demo_data_loaded boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Capital Accounts
create table if not exists public.capital_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  balance numeric(14, 2) not null default 0 check (balance >= 0),
  is_primary boolean not null default false,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 3. Demat Account Profiles (masked identifiers only)
create table if not exists public.demat_profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  nickname text not null,
  holder text not null,
  broker text not null,
  masked_pan text not null default '',
  masked_demat_id text not null default '',
  bank_ref text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  notes text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists demat_profiles_user_status_idx
  on public.demat_profiles (user_id, status);

-- 4. IPO Issues
create table if not exists public.ipos (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  company text not null default '',
  exchange text not null default 'NSE / BSE',
  category text not null default 'Mainboard' check (category in ('Mainboard', 'SME')),
  price_min numeric(12, 2),
  price_max numeric(12, 2) not null default 0 check (price_max >= 0),
  lot_size integer not null default 0 check (lot_size >= 0),
  retail_min_lots integer not null default 1 check (retail_min_lots >= 1),
  retail_max_lots integer,
  retail_max_amount numeric(14, 2),
  open_date date,
  close_date date,
  allotment_date date,
  refund_date date,
  listing_date date,
  status text not null default 'Unknown' check (status in ('Open', 'Upcoming', 'Closed', 'Listed', 'Unknown')),
  subscription_retail numeric(10, 2),
  subscription_total numeric(10, 2),
  gmp_price numeric(12, 2),
  gmp_prev_price numeric(12, 2),
  gmp_updated_at timestamptz,
  gmp_freshness text check (gmp_freshness in ('Fresh', 'Stale', 'Unavailable')),
  provider_web_url text,
  source text not null default 'Manual entry',
  is_demo boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists ipos_user_status_close_idx
  on public.ipos (user_id, status, close_date);

-- 5. IPO Applications (Record-only; preserves history even if IPO/profile deleted)
create table if not exists public.applications (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  ipo_id text not null,
  account_id text not null,
  broker text not null default 'Groww',
  application_date date not null,
  retail_category text not null default 'Retail Individual'
    check (retail_category in ('Retail Individual', 'Employee', 'Shareholder', 'Other')),
  lots integer not null default 1 check (lots >= 1),
  issue_price numeric(12, 2) not null default 0 check (issue_price >= 0),
  lot_size integer not null default 0 check (lot_size >= 0),
  calculated_amount numeric(14, 2) not null default 0 check (calculated_amount >= 0),
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  amount_overridden boolean not null default false,
  expected_allotment_date date,
  expected_refund_date date,
  listing_date date,
  submitted_through_broker boolean not null default false,
  upi_mandate_status text not null default 'Pending' check (upi_mandate_status in ('Yes', 'No', 'Pending')),
  upi_mandate_amount numeric(14, 2) not null default 0 check (upi_mandate_amount >= 0),
  application_ref text not null default '',
  status text not null default 'Recorded – Not Yet Applied' check (
    status in (
      'Draft',
      'Recorded – Not Yet Applied',
      'Applied Through Broker',
      'UPI Mandate Pending',
      'UPI Mandate Approved',
      'Funds Blocked',
      'Allotment Pending',
      'Allotted',
      'Partially Allotted',
      'Not Allotted',
      'Refund Pending',
      'Partially Released',
      'Fully Released',
      'Completed'
    )
  ),
  blocked_amount numeric(14, 2) not null default 0 check (blocked_amount >= 0),
  debited_amount numeric(14, 2) not null default 0 check (debited_amount >= 0),
  released_amount numeric(14, 2) not null default 0 check (released_amount >= 0),
  shares_allotted integer not null default 0 check (shares_allotted >= 0),
  listing_sell_price numeric(12, 2),
  realized_pnl numeric(14, 2),
  actual_release_date date,
  notes text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists applications_user_account_idx
  on public.applications (user_id, account_id);
create index if not exists applications_user_ipo_idx
  on public.applications (user_id, ipo_id);
create index if not exists applications_user_status_refund_idx
  on public.applications (user_id, status, expected_refund_date);

-- 6. Capital Transactions Audit Ledger
create table if not exists public.capital_transactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  application_id text,
  type text not null check (
    type in (
      'CAPITAL_SET',
      'MANUAL_ADJUSTMENT',
      'RESERVE',
      'BLOCK',
      'ALLOTMENT_DEBIT',
      'REFUND_RELEASE',
      'RELEASE_RESERVATION',
      'STATUS_UPDATE',
      'REVERSAL'
    )
  ),
  amount numeric(14, 2) not null default 0,
  delta_available numeric(14, 2) not null default 0,
  delta_reserved numeric(14, 2) not null default 0,
  delta_blocked numeric(14, 2) not null default 0,
  delta_debited numeric(14, 2) not null default 0,
  note text not null default '',
  timestamp timestamptz not null default now(),
  idempotency_key text,
  is_demo boolean not null default false,
  primary key (user_id, id)
);

create index if not exists capital_transactions_user_ts_idx
  on public.capital_transactions (user_id, timestamp desc);

-- 7. Refund Events
create table if not exists public.refund_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  application_id text not null,
  ipo_id text not null,
  account_id text not null,
  expected_amount numeric(14, 2) not null default 0 check (expected_amount >= 0),
  actual_amount numeric(14, 2) not null default 0 check (actual_amount >= 0),
  expected_date date,
  actual_date date,
  status text not null default 'Expected'
    check (status in ('Expected', 'Pending', 'Partially Released', 'Released', 'Overdue')),
  notes text not null default '',
  is_demo boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists refund_events_user_app_idx
  on public.refund_events (user_id, application_id);

-- 8. GMP History Snapshots
create table if not exists public.gmp_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  ipo_id text not null,
  price numeric(12, 2) not null,
  prev_price numeric(12, 2),
  provider text not null,
  recorded_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists gmp_history_user_ipo_time_idx
  on public.gmp_history (user_id, ipo_id, recorded_at desc);

-- 9. Activity Logs
create table if not exists public.activity_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  action text not null,
  label text not null,
  detail text not null default '',
  entity_type text,
  entity_id text,
  date timestamptz not null default now(),
  is_demo boolean not null default false,
  primary key (user_id, id)
);

create index if not exists activity_logs_user_date_idx
  on public.activity_logs (user_id, date desc);

-- Updated_at triggers
drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_capital_accounts_updated_at on public.capital_accounts;
create trigger trg_capital_accounts_updated_at
  before update on public.capital_accounts
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_demat_profiles_updated_at on public.demat_profiles;
create trigger trg_demat_profiles_updated_at
  before update on public.demat_profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_ipos_updated_at on public.ipos;
create trigger trg_ipos_updated_at
  before update on public.ipos
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_refund_events_updated_at on public.refund_events;
create trigger trg_refund_events_updated_at
  before update on public.refund_events
  for each row execute function public.handle_updated_at();

-- Explicit least-privilege table grants (no anon access to personal financial tables)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'user_settings',
    'capital_accounts',
    'demat_profiles',
    'ipos',
    'applications',
    'capital_transactions',
    'refund_events',
    'gmp_history',
    'activity_logs'
  ] loop
    execute format('revoke all on table public.%I from anon, public', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', tbl);
    execute format('alter table public.%I enable row level security', tbl);
    execute format('alter table public.%I force row level security', tbl);

    execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
    execute format(
      'create policy %I_select_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      tbl, tbl
    );

    execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
    execute format(
      'create policy %I_insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      tbl, tbl
    );

    execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
    execute format(
      'create policy %I_update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      tbl, tbl
    );

    execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);
    execute format(
      'create policy %I_delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      tbl, tbl
    );
  end loop;
end $$;
