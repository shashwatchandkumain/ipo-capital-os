import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const IPO_GURU_BASE = "https://www.ipoguru.in/api/v2";
const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours to protect free-plan 10 req/day limit

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function parseKeyDict(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return Object.values(parsed).filter((v): v is string => typeof v === "string" && v.length > 0);
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const publishableKeys = parseKeyDict(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
  const secretKeys = parseKeyDict(Deno.env.get("SUPABASE_SECRET_KEYS"));
  const legacyAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const legacyServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const adminKey = secretKeys[0] || legacyServiceKey;
  const authCheckKey = publishableKeys[0] || legacyAnonKey || adminKey;
  const ipoGuruKey = Deno.env.get("IPOGURU_API_KEY") ?? "";

  // Enforce handler-level auth when verify_jwt = false
  // Supports modern publishable keys (`apikey` header) and signed-in user JWTs
  const reqApiKey = (req.headers.get("apikey") ?? "").trim();
  const authHeader = req.headers.get("authorization") ?? "";

  let authorized =
    (reqApiKey.length > 0 && publishableKeys.includes(reqApiKey)) ||
    (legacyAnonKey.length > 0 && reqApiKey === legacyAnonKey);

  if (!authorized && authHeader.toLowerCase().startsWith("bearer ") && supabaseUrl && authCheckKey) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const authClient = createClient(supabaseUrl, authCheckKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data } = await authClient.auth.getUser(token);
      if (data?.user) authorized = true;
    }
  }

  if (!authorized) {
    return jsonResponse(
      { success: false, error: "Unauthorized request. Missing valid apikey or user session." },
      401
    );
  }

  if (!ipoGuruKey) {
    return jsonResponse(
      {
        success: false,
        error:
          "IPOGURU_API_KEY secret is not configured in Supabase Edge Functions yet. Add your free key from ipoguru.in in Supabase Secrets.",
      },
      503
    );
  }

  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("force") === "true";

  const admin =
    supabaseUrl && adminKey
      ? createClient(supabaseUrl, adminKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  // 1. Check Postgres cache first (always enforce 60s safety cooldown for 1 req/min free limit)
  if (admin) {
    const { data: cached } = await admin
      .from("ipo_feed_cache")
      .select("payload, fetched_at, expires_at")
      .eq("provider", "ipoguru")
      .maybeSingle();

    if (cached) {
      const fetchedMs = Date.parse(cached.fetched_at);
      const expiresMs = Date.parse(cached.expires_at);
      const ageMs = Date.now() - fetchedMs;

      if ((!forceRefresh && Date.now() < expiresMs) || (forceRefresh && ageMs < 60_000)) {
        return jsonResponse({
          ...(cached.payload as Record<string, unknown>),
          _cache: {
            hit: true,
            fetched_at: cached.fetched_at,
            expires_at: cached.expires_at,
          },
        });
      }
    }
  }

  // 2. Fetch fresh data from IPO Guru v2 API
  const upstream = await fetch(`${IPO_GURU_BASE}/ipos?months=0`, {
    headers: {
      "X-API-KEY": ipoGuruKey,
      Accept: "application/json",
    },
  });

  if (upstream.status === 429) {
    return jsonResponse(
      {
        success: false,
        error:
          "IPO Guru rate limit reached (free plan: 1 req/min, 10 req/day). Please wait and retry later.",
      },
      429
    );
  }

  if (!upstream.ok) {
    return jsonResponse(
      {
        success: false,
        error: `IPO Guru API returned HTTP ${upstream.status}. Verify IPOGURU_API_KEY secret and plan quota.`,
      },
      upstream.status
    );
  }

  const payload = await upstream.json();
  const fetchedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + CACHE_TTL_MS).toISOString();

  // 3. Persist cache in Postgres
  if (admin && payload && payload.success && Array.isArray(payload.data)) {
    await admin.from("ipo_feed_cache").upsert(
      {
        provider: "ipoguru",
        payload,
        fetched_at: fetchedAt,
        expires_at: expiresAt,
      },
      { onConflict: "provider" }
    );
  }

  return jsonResponse({
    ...payload,
    _cache: {
      hit: false,
      fetched_at: fetchedAt,
      expires_at: expiresAt,
    },
  });
});
