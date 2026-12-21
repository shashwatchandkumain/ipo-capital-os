-- Server-side cache table for third-party IPO/GMP provider responses (e.g. IPO Guru)
-- Prevents exhausting free-plan rate limits (10 requests/day, 1 request/minute).
-- Strictly private: RLS enabled & forced, zero anon/authenticated grants.
-- Accessed only by Edge Functions using the backend secret/service role key.

create table if not exists public.ipo_feed_cache (
  provider text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);

revoke all on table public.ipo_feed_cache from anon, authenticated, public;
alter table public.ipo_feed_cache enable row level security;
alter table public.ipo_feed_cache force row level security;
