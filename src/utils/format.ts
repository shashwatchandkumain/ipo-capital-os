import type { UserSettings } from '../types/domain';

export function uid(prefix?: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}:${raw}` : raw;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T12:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  if (!fromISO || !toISO) return NaN;
  const a = new Date(`${fromISO}T12:00:00`).getTime();
  const b = new Date(`${toISO}T12:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(value: number, showDecimals = false): string {
  const num = Number.isFinite(value) ? value : 0;
  return showDecimals ? inrPreciseFormatter.format(num) : inrFormatter.format(num);
}

export function formatCompactINR(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(2)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}k`;
  return `${sign}₹${abs}`;
}

export function formatDate(
  isoDate?: string,
  format: UserSettings['dateFormat'] = 'DD MMM YYYY'
): string {
  if (!isoDate) return '—';
  const normalized = isoDate.slice(0, 10);
  if (format === 'YYYY-MM-DD') return normalized;
  const dt = new Date(`${normalized}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  if (format === 'DD/MM/YYYY') {
    return `${String(dt.getDate()).padStart(2, '0')}/${String(
      dt.getMonth() + 1
    ).padStart(2, '0')}/${dt.getFullYear()}`;
  }
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const dt = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function formatTimestamp(isoTs?: string): string {
  if (!isoTs) return '—';
  const dt = new Date(isoTs);
  if (Number.isNaN(dt.getTime())) return isoTs;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  return `"${str.replaceAll('"', '""')}"`;
}

export function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function maskIdentifier(value?: string): string {
  const cleaned = (value || '').trim().toUpperCase();
  if (!cleaned) return '';
  if (cleaned.includes('•') || cleaned.includes('*')) return cleaned;
  if (cleaned.length <= 4) return cleaned;
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 3)}••••${cleaned.slice(-1)}`;
  }
  return `${cleaned.slice(0, 2)}••••${cleaned.slice(-4)}`;
}

export function deriveIPOStatus(
  openDate: string,
  closeDate: string,
  listingDate: string,
  referenceDate = todayISO(),
  fallback: 'Open' | 'Upcoming' | 'Closed' | 'Listed' | 'Unknown' = 'Unknown'
): 'Open' | 'Upcoming' | 'Closed' | 'Listed' | 'Unknown' {
  if (listingDate && referenceDate >= listingDate) return 'Listed';
  if (openDate && closeDate) {
    if (referenceDate < openDate) return 'Upcoming';
    if (referenceDate >= openDate && referenceDate <= closeDate) return 'Open';
    if (referenceDate > closeDate) return 'Closed';
  }
  if (openDate && referenceDate < openDate) return 'Upcoming';
  return fallback;
}
