# IPO Guru Cloudflare Worker proxy

1. Create a free API key at https://www.ipoguru.in/ipo-gmp-details-developer-api.
2. From this directory, install Wrangler if needed and run `npx wrangler login`.
3. Set the key as a Worker secret: `npx wrangler secret put IPOGURU_API_KEY` (paste it only into the CLI prompt).
4. Deploy with `npx wrangler deploy`.
5. Paste the deployed Worker URL into IPO CAPITAL OS → Settings → IPO Guru live data.

The Worker uses one `/api/v2/ipos?months=0` call and caches successful responses for 15 minutes. The API key is never sent to the browser. The Worker returns the IPO Guru response; the app maps issue terms and GMP into its local display records. The free plan limit is 10 requests/day and 1 request/minute, so use the refresh button sparingly. IPO Guru attribution is displayed on the Live IPOs page.

Set `ALLOWED_ORIGIN` in `wrangler.toml` to the exact deployed app origin for tighter browser access. `*` is the default to make local development easy. This CORS setting is not authentication; keep the upstream key in Worker secrets.
