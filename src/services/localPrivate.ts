/**
 * Device-only private data: full PAN numbers and the registrar chosen per IPO.
 *
 * Stored in localStorage on purpose, outside IndexedDB, so it is never part of
 * Supabase cloud sync (cloud rows only ever carry the masked PAN) and a cloud
 * pull cannot overwrite it.
 */

const PAN_KEY = 'ipo-os-private-pans';
const REGISTRAR_KEY = 'ipo-os-ipo-registrars';

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function readMap(key: string): Record<string, string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(key: string, map: Record<string, string>) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // storage full or unavailable: ignore, PAN is a convenience only
  }
}

export function normalizePan(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function maskPan(pan: string): string {
  return pan.length === 10 ? `${pan.slice(0, 5)}****${pan.slice(9)}` : pan;
}

export function getPan(profileId: string): string {
  return readMap(PAN_KEY)[profileId] || '';
}

export function setPan(profileId: string, pan: string) {
  const map = readMap(PAN_KEY);
  if (pan) map[profileId] = pan;
  else delete map[profileId];
  writeMap(PAN_KEY, map);
}

export function getRegistrarId(ipoId: string): string {
  return readMap(REGISTRAR_KEY)[ipoId] || '';
}

export function setRegistrarId(ipoId: string, registrarId: string) {
  const map = readMap(REGISTRAR_KEY);
  map[ipoId] = registrarId;
  writeMap(REGISTRAR_KEY, map);
}

export interface AllotmentSite {
  id: string;
  label: string;
  hint: string;
  url: string;
}

/** Official allotment-status pages. Every one asks for PAN and a captcha on its own site. */
export const ALLOTMENT_SITES: AllotmentSite[] = [
  { id: 'kfintech', label: 'KFin Technologies', hint: 'Registrar', url: 'https://ipostatus.kfintech.com/' },
  { id: 'mufg', label: 'MUFG Intime (Link Intime)', hint: 'Registrar', url: 'https://in.mpms.mufg.com/Initial_Offer/public-issues.html' },
  { id: 'bigshare', label: 'Bigshare Services', hint: 'Registrar', url: 'https://ipo.bigshareonline.com/IPO_Status.html' },
  { id: 'cameo', label: 'Cameo Corporate', hint: 'Registrar', url: 'https://ipostatus1.cameoindia.com/' },
  { id: 'skyline', label: 'Skyline Financial', hint: 'Registrar', url: 'https://www.skylinerta.com/ipo.php' },
  { id: 'maashitla', label: 'Maashitla Securities', hint: 'Registrar', url: 'https://maashitla.com/allotment-status/public-issues' },
  { id: 'purva', label: 'Purva Sharegistry', hint: 'Registrar', url: 'https://www.purvashare.com/investor-service/ipo-query' },
  { id: 'bse', label: 'BSE', hint: 'Works for every BSE-listed IPO', url: 'https://www.bseindia.com/investors/appli_check.aspx' },
  { id: 'nse', label: 'NSE', hint: 'Works for every NSE-listed IPO', url: 'https://www.nseindia.com/invest/check-trades-bids-verify-ipo-bids' },
  { id: 'ipocheckr', label: 'IPOCheckr', hint: 'Checks all your saved PANs at once', url: 'https://ipocheckr.in/' },
];

const WATCHLIST_KEY = 'ipo-os-watchlist';

/** Starred IPO ids. Device-only, like the PANs. */
export function getWatchlist(): Set<string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function toggleWatchlist(ipoId: string): Set<string> {
  const next = getWatchlist();
  if (next.has(ipoId)) next.delete(ipoId);
  else next.add(ipoId);
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify([...next]));
  } catch {
    // ignore storage errors
  }
  return next;
}
