import type { GMPEntry, IPOIssue, IPOStatus } from '../types/domain';
import { deriveIPOStatus, uid } from '../utils/format';
import {
  isSupabaseConfigured,
  supabase,
  supabaseProjectUrl,
} from './supabaseClient';

export interface ProviderIPO {
  slug: string;
  name: string;
  display_name?: string;
  type: string;
  status: string;
  open_date?: string | null;
  close_date?: string | null;
  allotment_date?: string | null;
  refund_date?: string | null;
  listing_date?: string | null;
  price_min?: number | null;
  price_max?: number | null;
  lot_size?: number | null;
  subscription_total?: number | null;
  subscription_retail?: number | null;
  gmp?: {
    price?: string | number | null;
    prev_price?: string | number | null;
    updated_at?: string | null;
    updated_at_label?: string | null;
  } | null;
  web_url?: string;
}

export interface IPOProviderAdapter {
  id: string;
  name: string;
  attributionLabel: string;
  attributionUrl: string;
  fetchIPOs(config: { workerUrl: string; force?: boolean }): Promise<{
    ipos: IPOIssue[];
    gmpEntries: GMPEntry[];
    fetchedAt: string;
    cacheHit?: boolean;
    proxyLabel: string;
  }>;
}

function normalizeStatus(
  raw: string,
  open: string,
  close: string,
  listing: string
): IPOStatus {
  const s = (raw || '').toLowerCase();
  if (s.includes('open') || s.includes('live')) return 'Open';
  if (s.includes('upcoming') || s.includes('announce')) return 'Upcoming';
  if (s.includes('list')) return 'Listed';
  if (s.includes('close') || s.includes('allot')) return 'Closed';
  return deriveIPOStatus(open, close, listing);
}

function computeFreshness(
  updatedAt?: string | null
): 'Fresh' | 'Stale' | 'Unavailable' {
  if (!updatedAt) return 'Unavailable';
  const parsed = Date.parse(updatedAt);
  if (Number.isNaN(parsed)) return 'Fresh';
  const ageHours = (Date.now() - parsed) / 3_600_000;
  return ageHours > 24 ? 'Stale' : 'Fresh';
}

function normalizePayload(
  data: ProviderIPO[],
  fetchedAt: string
): { ipos: IPOIssue[]; gmpEntries: GMPEntry[] } {
  const gmpEntries: GMPEntry[] = [];

  const ipos: IPOIssue[] = data.map((x: ProviderIPO) => {
    const id = `ipoguru:${x.slug}`;
    const openDate = x.open_date || '';
    const closeDate = x.close_date || '';
    const listingDate = x.listing_date || '';
    const gmpPrice =
      x.gmp?.price !== null && x.gmp?.price !== undefined && x.gmp?.price !== ''
        ? Number(x.gmp.price)
        : undefined;
    const gmpPrevPrice =
      x.gmp?.prev_price !== null &&
      x.gmp?.prev_price !== undefined &&
      x.gmp?.prev_price !== ''
        ? Number(x.gmp.prev_price)
        : undefined;
    const validGmp = Number.isFinite(gmpPrice) ? gmpPrice : undefined;
    const gmpUpdatedAt =
      x.gmp?.updated_at || (validGmp !== undefined ? fetchedAt : undefined);

    if (validGmp !== undefined) {
      gmpEntries.push({
        id: uid('gmp'),
        ipoId: id,
        price: validGmp,
        prevPrice: Number.isFinite(gmpPrevPrice) ? gmpPrevPrice : undefined,
        provider: 'IPO Guru',
        recordedAt: fetchedAt,
      });
    }

    return {
      id,
      name: x.display_name || x.name,
      company: x.name,
      exchange: 'NSE / BSE',
      category: x.type === 'SME' ? 'SME' : 'Mainboard',
      priceMin: x.price_min != null ? Number(x.price_min) : undefined,
      priceMax: Number(x.price_max) || 0,
      lotSize: Number(x.lot_size) || 0,
      retailMinLots: 1,
      openDate,
      closeDate,
      allotmentDate: x.allotment_date || '',
      refundDate: x.refund_date || '',
      listingDate,
      status: normalizeStatus(x.status, openDate, closeDate, listingDate),
      subscriptionRetail:
        x.subscription_retail != null ? Number(x.subscription_retail) : undefined,
      subscriptionTotal:
        x.subscription_total != null ? Number(x.subscription_total) : undefined,
      gmpPrice: validGmp,
      gmpPrevPrice: Number.isFinite(gmpPrevPrice) ? gmpPrevPrice : undefined,
      gmpUpdatedAt,
      gmpFreshness:
        validGmp !== undefined
          ? computeFreshness(x.gmp?.updated_at || fetchedAt)
          : 'Unavailable',
      providerWebUrl: x.web_url,
      source: x.gmp?.updated_at_label
        ? `IPO Guru · GMP ${x.gmp.updated_at_label}`
        : 'IPO Guru API',
      updatedAt: fetchedAt,
    };
  });

  return { ipos, gmpEntries };
}

export const ipoGuruAdapter: IPOProviderAdapter = {
  id: 'ipoguru',
  name: 'IPO Guru',
  attributionLabel: 'Data by IPO Guru',
  attributionUrl: 'https://www.ipoguru.in/',
  async fetchIPOs({ workerUrl, force }) {
    const cleanWorkerUrl = workerUrl.trim().replace(/\/$/, '');

    // Priority 1: Custom Cloudflare Worker URL if user explicitly entered one in Settings
    // Priority 2: Built-in Supabase Edge Function proxy (`ipo-guru-proxy`)
    let endpoint = '';
    let headers: Record<string, string> = { Accept: 'application/json' };
    let proxyLabel = 'Cloudflare Worker';

    if (cleanWorkerUrl) {
      if (!/^https?:\/\//i.test(cleanWorkerUrl)) {
        throw new Error(
          'Worker URL must start with https:// (or http:// for local dev).'
        );
      }
      endpoint = `${cleanWorkerUrl}/ipo-data`;
    } else if (isSupabaseConfigured && supabaseProjectUrl) {
      proxyLabel = 'Supabase Edge Function';
      const pubKey = (
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        import.meta.env.VITE_SUPABASE_ANON_KEY ||
        ''
      ).trim();
      endpoint = `${supabaseProjectUrl.replace(/\/$/, '')}/functions/v1/ipo-guru-proxy${
        force ? '?force=true' : ''
      }`;
      headers.apikey = pubKey;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
      }
    } else {
      throw new Error(
        'No live proxy configured. Configure Supabase env vars or paste a Cloudflare Worker URL in Settings.'
      );
    }

    const res = await fetch(endpoint, { headers });
    const body = await res.json().catch(() => null);

    if (res.status === 429) {
      throw new Error(
        body?.error ||
          'Provider rate limit reached (free plan: 1 req/min, 10 req/day). Wait and try again.'
      );
    }
    if (!res.ok) {
      throw new Error(
        body?.error ||
          `IPO data request failed (HTTP ${res.status}). Check ${proxyLabel} setup and IPOGURU_API_KEY secret.`
      );
    }

    if (!body || !body.success || !Array.isArray(body.data)) {
      throw new Error(
        body?.error || 'Provider returned an unexpected response format.'
      );
    }

    const fetchedAt = body._cache?.fetched_at || new Date().toISOString();
    const { ipos, gmpEntries } = normalizePayload(body.data, fetchedAt);

    return {
      ipos,
      gmpEntries,
      fetchedAt,
      cacheHit: Boolean(body._cache?.hit),
      proxyLabel,
    };
  },
};

export function getActiveProvider(): IPOProviderAdapter {
  return ipoGuruAdapter;
}
