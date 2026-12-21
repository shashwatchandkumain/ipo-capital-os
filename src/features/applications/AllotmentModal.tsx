import { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { Badge, Modal, statusBadgeTone } from '../../components/ui';
import { transitionApplicationStatus } from '../../services/appService';
import {
  ALLOTMENT_SITES,
  getPan,
  getRegistrarId,
  setRegistrarId,
} from '../../services/localPrivate';
import { useAppStore } from '../../store/useAppStore';
import type { DematProfile, IPOApplication, IPOIssue } from '../../types/domain';
import { gmpEstimate } from '../../utils/gmp';
import { friendlyStatus } from '../../utils/simpleStatus';
import { formatINR, formatShortDate } from '../../utils/format';

const DONE_STATUSES = new Set([
  'Allotted',
  'Partially Allotted',
  'Not Allotted',
  'Refund Pending',
  'Partially Released',
  'Fully Released',
  'Completed',
]);

export function AllotmentModal({
  ipo,
  apps,
  accMap,
  onClose,
}: {
  ipo: IPOIssue | undefined;
  apps: IPOApplication[];
  accMap: Map<string, DematProfile>;
  onClose: () => void;
}) {
  const { refresh, pushToast } = useAppStore();
  const ipoId = apps[0]?.ipoId || '';
  const [registrar, setRegistrar] = useState(() => getRegistrarId(ipoId));
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const sites = [...ALLOTMENT_SITES].sort(
    (a, b) => Number(b.id === registrar) - Number(a.id === registrar)
  );

  const openSite = (id: string, url: string) => {
    setRegistrar(id);
    setRegistrarId(ipoId, id);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const copyPan = async (appId: string, pan: string) => {
    try {
      await navigator.clipboard.writeText(pan);
      setCopied(appId);
      window.setTimeout(() => setCopied((c) => (c === appId ? null : c)), 1500);
    } catch {
      pushToast('Could not copy. Select the PAN and copy it manually.', 'warning');
    }
  };

  const mark = async (app: IPOApplication, allotted: boolean) => {
    setBusy(app.id);
    try {
      await transitionApplicationStatus(app.id, {
        targetStatus: allotted ? 'Allotted' : 'Not Allotted',
      });
      await refresh();
      const who = accMap.get(app.accountId)?.nickname || 'Account';
      pushToast(
        allotted
          ? `${who}: Allotted 🎉 — amount moved to debited.`
          : `${who}: Not allotted — refund is now expected.`,
        allotted ? 'success' : 'info'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={`Check allotment · ${ipo?.name || 'IPO'}`} eyebrow="ALLOTMENT" onClose={onClose} wide>
      <p className="muted-note" style={{ marginTop: 0 }}>
        Allotment date: <strong>{formatShortDate(ipo?.allotmentDate)}</strong> · Listing:{' '}
        <strong>{formatShortDate(ipo?.listingDate)}</strong>
      </p>

      <div className="allot-step">
        <div className="allot-step-title">1. Open the allotment site (copy the PAN below, paste it there)</div>
        <div className="allot-sites">
          {sites.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`allot-site ${s.id === registrar ? 'active' : ''}`}
              onClick={() => openSite(s.id, s.url)}
              title={s.hint}
            >
              <span>{s.label}</span>
              <small>{s.id === registrar ? 'Last used for this IPO' : s.hint}</small>
              <ExternalLink size={12} className="allot-site-icon" />
            </button>
          ))}
        </div>
        {ipo?.providerWebUrl && (
          <a className="muted-note" href={ipo.providerWebUrl} target="_blank" rel="noreferrer">
            Registrar pata nahi? IPO page par dekho <ExternalLink size={11} style={{ display: 'inline' }} />
          </a>
        )}
      </div>

      <div className="allot-step">
        <div className="allot-step-title">2. Mark the result for each PAN</div>
        <div className="allot-list">
          {apps.map((a) => {
            const acc = accMap.get(a.accountId);
            const pan = getPan(a.accountId);
            const done = DONE_STATUSES.has(a.status);
            const est = ipo ? gmpEstimate(ipo, a.lots * a.lotSize) : null;
            return (
              <div key={a.id} className={`allot-row ${done ? 'done' : ''}`}>
                <div className="allot-who">
                  <strong>{acc?.nickname || 'Removed account'}</strong>
                  {pan ? (
                    <button type="button" className="pan-chip" onClick={() => copyPan(a.id, pan)} title="Copy PAN">
                      <code>{pan}</code>
                      {copied === a.id ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  ) : (
                    <span className="cell-sub">
                      {acc?.maskedPan || 'No PAN'} · add full PAN in PANs / Demat to copy
                    </span>
                  )}
                </div>
                <div className="allot-meta">
                  <span className="tabular">{formatINR(a.amount)}</span>
                  {est && (
                    <span className={`tabular ${est.profit >= 0 ? 'text-green' : ''}`}>
                      GMP est. {formatINR(est.profit)}
                    </span>
                  )}
                </div>
                <div className="allot-actions">
                  {done ? (
                    <Badge tone={statusBadgeTone(a.status)}>{friendlyStatus(a.status)}</Badge>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy === a.id}
                        onClick={() => mark(a, true)}
                      >
                        <Check size={13} /> Allotted
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy === a.id}
                        onClick={() => mark(a, false)}
                      >
                        <X size={13} /> Not allotted
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="muted-note" style={{ marginBottom: 0 }}>
          Partial allotment, refund dates and listing sell price: use the <strong>Status</strong> button on the
          application.
        </p>
      </div>
    </Modal>
  );
}
