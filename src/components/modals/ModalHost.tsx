import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui';
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type DematProfile,
  type IPOApplication,
  type IPOIssue,
  type UPIMandateStatus,
} from '../../types/domain';
import {
  calculatedAmount,
  findDuplicateApplications,
  refundExpected,
} from '../../finance';
import {
  createOrUpdateApplication,
  saveDematProfile,
  saveIPOIssue,
  transitionApplicationStatus,
  updateTotalCapital,
} from '../../services/appService';
import { friendlyStatus, SIMPLE_STEPS, simpleStepOf } from '../../utils/simpleStatus';
import { getPan, normalizePan, PAN_PATTERN, setPan } from '../../services/localPrivate';
import { useAppStore } from '../../store/useAppStore';
import {
  deriveIPOStatus,
  formatINR,
  maskIdentifier,
  todayISO,
} from '../../utils/format';

export function ModalHost() {
  const { activeModal, closeModal } = useAppStore();
  if (!activeModal) return null;

  if (activeModal.kind === 'profile') {
    return <ProfileModal editing={activeModal.editing} onClose={closeModal} />;
  }
  if (activeModal.kind === 'ipo') {
    return <IPOModal editing={activeModal.editing} onClose={closeModal} />;
  }
  if (activeModal.kind === 'application') {
    return (
      <ApplicationModal
        editing={activeModal.editing}
        presetIpoId={activeModal.presetIpoId}
        presetAccountId={activeModal.presetAccountId}
        onClose={closeModal}
      />
    );
  }
  if (activeModal.kind === 'transition') {
    return <TransitionModal app={activeModal.app} onClose={closeModal} />;
  }
  if (activeModal.kind === 'capital') {
    return <CapitalAdjustModal onClose={closeModal} />;
  }
  return null;
}

function ProfileModal({
  editing,
  onClose,
}: {
  editing?: DematProfile;
  onClose: () => void;
}) {
  const { refresh, pushToast, settings } = useAppStore();
  const [nickname, setNickname] = useState(editing?.nickname || '');
  const [holder, setHolder] = useState(editing?.holder || '');
  const [broker, setBroker] = useState(editing?.broker || settings.defaultBroker || 'Groww');
  const [panInput, setPanInput] = useState(
    (editing && getPan(editing.id)) || editing?.maskedPan || ''
  );
  const [maskedDematId, setMaskedDematId] = useState(editing?.maskedDematId || '');
  const [bankRef, setBankRef] = useState(editing?.bankRef || '');
  const [status, setStatus] = useState<'Active' | 'Inactive'>(editing?.status || 'Active');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [error, setError] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || !holder.trim() || !broker.trim()) {
      setError('Nickname, account holder name, and broker are required.');
      return;
    }
    const cleanedPan = normalizePan(panInput);
    const isMasked = /[•*]/.test(cleanedPan);
    if (cleanedPan && !isMasked && !PAN_PATTERN.test(cleanedPan)) {
      setError('PAN should look like ABCDE1234F (5 letters, 4 digits, 1 letter).');
      return;
    }
    const saved = await saveDematProfile({
      id: editing?.id,
      nickname,
      holder,
      broker,
      maskedPan: maskIdentifier(cleanedPan),
      maskedDematId: maskIdentifier(maskedDematId),
      bankRef,
      status,
      notes,
    });
    if (!isMasked) setPan(saved.id, cleanedPan);
    await refresh();
    pushToast(
      editing ? `Updated "${nickname}"` : `Added Demat account "${nickname}"`,
      'success'
    );
    onClose();
  };

  return (
    <Modal
      title={editing ? 'Edit Demat account' : 'Add Demat account'}
      eyebrow="ACCOUNT PROFILE"
      onClose={onClose}
    >
      <div className="alert alert-blue">
        <ShieldCheck size={16} />
        <span>
          Never enter broker passwords, UPI PINs, OTPs, full bank numbers, or
          full PAN credentials. Identifiers are automatically masked on save.
        </span>
      </div>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <div className="field">
            <label className="field-label">Account nickname *</label>
            <input
              className="input"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Primary Groww"
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Status</label>
            <select
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field-label">Account holder name *</label>
            <input
              className="input"
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              placeholder="Eligible individual holder"
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Broker name *</label>
            <input
              className="input"
              list="broker-options"
              value={broker}
              onChange={(e) => setBroker(e.target.value)}
              placeholder="Groww, Zerodha, Upstox..."
              required
            />
            <datalist id="broker-options">
              <option value="Groww" />
              <option value="Zerodha" />
              <option value="Upstox" />
              <option value="Angel One" />
              <option value="INDmoney" />
              <option value="Dhan" />
            </datalist>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field-label">PAN (optional)</label>
            <input
              className="input"
              value={panInput}
              onChange={(e) => setPanInput(e.target.value.toUpperCase())}
              placeholder="ABCDE1234F"
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
            />
            <span className="cell-sub">
              Full PAN stays on this device only (for one-tap copy when checking allotment). Cloud sync gets only the masked PAN.
            </span>
          </div>
          <div className="field">
            <label className="field-label">Masked Demat ID (optional)</label>
            <input
              className="input"
              value={maskedDematId}
              onChange={(e) => setMaskedDematId(e.target.value)}
              placeholder="120816••••1122"
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label">Bank reference (optional)</label>
          <input
            className="input"
            value={bankRef}
            onChange={(e) => setBankRef(e.target.value)}
            placeholder="e.g. HDFC ••4821"
          />
        </div>
        <div className="field">
          <label className="field-label">Notes</label>
          <textarea
            className="textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any personal reminder for this account..."
          />
        </div>
        {error && <div className="field-error">{error}</div>}
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <CheckCircle2 size={15} /> {editing ? 'Save changes' : 'Add account'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function IPOModal({
  editing,
  onClose,
}: {
  editing?: IPOIssue;
  onClose: () => void;
}) {
  const { refresh, pushToast } = useAppStore();
  const [name, setName] = useState(editing?.name || '');
  const [company, setCompany] = useState(editing?.company || '');
  const [exchange, setExchange] = useState(editing?.exchange || 'NSE / BSE');
  const [category, setCategory] = useState<'Mainboard' | 'SME'>(
    editing?.category || 'Mainboard'
  );
  const [priceMin, setPriceMin] = useState(editing?.priceMin ? String(editing.priceMin) : '');
  const [priceMax, setPriceMax] = useState(editing?.priceMax ? String(editing.priceMax) : '');
  const [lotSize, setLotSize] = useState(editing?.lotSize ? String(editing.lotSize) : '');
  const [retailMinLots, setRetailMinLots] = useState(String(editing?.retailMinLots || 1));
  const [retailMaxLots, setRetailMaxLots] = useState(
    editing?.retailMaxLots ? String(editing.retailMaxLots) : ''
  );
  const [openDate, setOpenDate] = useState(editing?.openDate || '');
  const [closeDate, setCloseDate] = useState(editing?.closeDate || '');
  const [allotmentDate, setAllotmentDate] = useState(editing?.allotmentDate || '');
  const [refundDate, setRefundDate] = useState(editing?.refundDate || '');
  const [listingDate, setListingDate] = useState(editing?.listingDate || '');
  const [subscriptionTotal, setSubscriptionTotal] = useState(
    editing?.subscriptionTotal != null ? String(editing.subscriptionTotal) : ''
  );
  const [gmpPrice, setGmpPrice] = useState(
    editing?.gmpPrice != null ? String(editing.gmpPrice) : ''
  );
  const [source, setSource] = useState(editing?.source || 'Manual verified entry');

  const computedMinRetail = calculatedAmount(
    Number(priceMax) || 0,
    Number(lotSize) || 0,
    Number(retailMinLots) || 1
  );

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pMax = Number(priceMax);
    const lSize = Number(lotSize);
    if (!name.trim() || pMax <= 0 || lSize <= 0) {
      pushToast('Enter valid IPO name, upper price band, and lot size.', 'error');
      return;
    }
    const maxLots = retailMaxLots ? Number(retailMaxLots) : undefined;
    await saveIPOIssue({
      id: editing?.id,
      name,
      company: company || name,
      exchange,
      category,
      priceMin: priceMin ? Number(priceMin) : undefined,
      priceMax: pMax,
      lotSize: lSize,
      retailMinLots: Math.max(1, Number(retailMinLots) || 1),
      retailMaxLots: maxLots,
      retailMaxAmount: maxLots ? calculatedAmount(pMax, lSize, maxLots) : undefined,
      openDate,
      closeDate,
      allotmentDate,
      refundDate,
      listingDate,
      status: deriveIPOStatus(openDate, closeDate, listingDate, todayISO(), editing?.status || 'Upcoming'),
      subscriptionTotal: subscriptionTotal ? Number(subscriptionTotal) : undefined,
      gmpPrice: gmpPrice !== '' ? Number(gmpPrice) : undefined,
      gmpFreshness: gmpPrice !== '' ? 'Fresh' : 'Unavailable',
      gmpUpdatedAt: gmpPrice !== '' ? new Date().toISOString() : undefined,
      source,
    });
    await refresh();
    pushToast(editing ? `Updated IPO "${name}"` : `Added IPO "${name}"`, 'success');
    onClose();
  };

  return (
    <Modal
      title={editing ? 'Edit IPO issue data' : 'Add IPO issue data'}
      eyebrow="ISSUE MONITOR · MANUAL VERIFIED DATA"
      onClose={onClose}
      wide
    >
      <div className="alert alert-amber">
        <Info size={16} />
        <span>
          Always verify price bands, lot sizes, retail limits, and dates against
          official NSE/BSE/RHP documents. Do not invent GMP figures.
        </span>
      </div>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <div className="field">
            <label className="field-label">IPO name *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Acme Systems IPO"
            />
          </div>
          <div className="field">
            <label className="field-label">Company name</label>
            <input
              className="input"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Legal company name"
            />
          </div>
        </div>
        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Category</label>
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'Mainboard' | 'SME')}
            >
              <option value="Mainboard">Mainboard</option>
              <option value="SME">SME</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">Exchange</label>
            <input
              className="input"
              value={exchange}
              onChange={(e) => setExchange(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Source *</label>
            <input
              className="input"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="NSE / BSE / RHP"
            />
          </div>
        </div>
        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Lower price (₹)</label>
            <input
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Upper price / cut-off (₹) *</label>
            <input
              className="input"
              type="number"
              min="1"
              step="0.01"
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Lot size (shares) *</label>
            <input
              className="input"
              type="number"
              min="1"
              value={lotSize}
              onChange={(e) => setLotSize(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Retail min lots</label>
            <input
              className="input"
              type="number"
              min="1"
              value={retailMinLots}
              onChange={(e) => setRetailMinLots(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Retail max lots (optional)</label>
            <input
              className="input"
              type="number"
              min="1"
              value={retailMaxLots}
              onChange={(e) => setRetailMaxLots(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Computed min retail</label>
            <div
              className="input tabular"
              style={{
                background: 'var(--bg-muted)',
                fontWeight: 700,
                color: 'var(--accent-green)',
              }}
            >
              {formatINR(computedMinRetail)}
            </div>
          </div>
        </div>
        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Opening date</label>
            <input
              className="input"
              type="date"
              value={openDate}
              onChange={(e) => setOpenDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Closing date</label>
            <input
              className="input"
              type="date"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Allotment date</label>
            <input
              className="input"
              type="date"
              value={allotmentDate}
              onChange={(e) => setAllotmentDate(e.target.value)}
            />
          </div>
        </div>
        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Expected refund / unblock</label>
            <input
              className="input"
              type="date"
              value={refundDate}
              onChange={(e) => setRefundDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Listing date</label>
            <input
              className="input"
              type="date"
              value={listingDate}
              onChange={(e) => setListingDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Total subscription (x)</label>
            <input
              className="input"
              type="number"
              step="0.01"
              min="0"
              value={subscriptionTotal}
              onChange={(e) => setSubscriptionTotal(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label">
            GMP (₹, optional — unofficial & speculative only)
          </label>
          <input
            className="input"
            type="number"
            step="0.5"
            value={gmpPrice}
            onChange={(e) => setGmpPrice(e.target.value)}
            placeholder="Leave blank if unavailable"
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <CheckCircle2 size={15} /> Save IPO issue
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ApplicationModal({
  editing,
  presetIpoId,
  presetAccountId,
  onClose,
}: {
  editing?: IPOApplication;
  presetIpoId?: string;
  presetAccountId?: string;
  onClose: () => void;
}) {
  const { ipos, profiles, applications, balances, settings, refresh, pushToast } =
    useAppStore();

  const [ipoId, setIpoId] = useState(editing?.ipoId || presetIpoId || '');
  const [accountId, setAccountId] = useState(
    editing?.accountId || presetAccountId || ''
  );
  const [broker, setBroker] = useState(editing?.broker || settings.defaultBroker || 'Groww');
  const [applicationDate, setApplicationDate] = useState(
    editing?.applicationDate || todayISO()
  );
  const [retailCategory, setRetailCategory] = useState<
    IPOApplication['retailCategory']
  >(editing?.retailCategory || 'Retail Individual');
  const [lots, setLots] = useState(String(editing?.lots || settings.defaultLots || 1));
  const [issuePrice, setIssuePrice] = useState(
    editing?.issuePrice ? String(editing.issuePrice) : ''
  );
  const [lotSize, setLotSize] = useState(
    editing?.lotSize ? String(editing.lotSize) : ''
  );
  const [manualOverride, setManualOverride] = useState(
    Boolean(editing?.amountOverridden)
  );
  const [overrideAmount, setOverrideAmount] = useState(
    editing?.amountOverridden ? String(editing.amount) : ''
  );
  const [expectedAllotmentDate, setExpectedAllotmentDate] = useState(
    editing?.expectedAllotmentDate || ''
  );
  const [expectedRefundDate, setExpectedRefundDate] = useState(
    editing?.expectedRefundDate || ''
  );
  const [listingDate, setListingDate] = useState(editing?.listingDate || '');
  // New records default to the common case: applied and UPI approved.
  const [submittedThroughBroker, setSubmittedThroughBroker] = useState(
    editing?.submittedThroughBroker ?? true
  );
  const [upiMandateStatus, setUpiMandateStatus] = useState<UPIMandateStatus>(
    editing?.upiMandateStatus || 'Yes'
  );
  const [status, setStatus] = useState<ApplicationStatus>(
    editing?.status || 'Allotment Pending'
  );
  const stageValue =
    status === 'Allotment Pending' || status === 'Funds Blocked' || status === 'UPI Mandate Approved'
      ? 'applied'
      : status === 'UPI Mandate Pending' || status === 'Applied Through Broker'
      ? 'upi'
      : status === 'Draft' || status === 'Recorded – Not Yet Applied'
      ? 'planning'
      : 'other';
  const chooseStage = (stage: string) => {
    if (stage === 'applied') {
      setSubmittedThroughBroker(true);
      setUpiMandateStatus('Yes');
      setStatus('Allotment Pending');
    } else if (stage === 'upi') {
      setSubmittedThroughBroker(true);
      setUpiMandateStatus('Pending');
      setStatus('UPI Mandate Pending');
    } else if (stage === 'planning') {
      setSubmittedThroughBroker(false);
      setUpiMandateStatus('Pending');
      setStatus('Recorded – Not Yet Applied');
    }
  };
  const [applicationRef, setApplicationRef] = useState(
    editing?.applicationRef || ''
  );
  const [notes, setNotes] = useState(editing?.notes || '');
  const [confirmOverride, setConfirmOverride] = useState(false);

  // Sync issue fields when user picks a different IPO
  useEffect(() => {
    if (!ipoId || editing) return;
    const selected = ipos.find((i) => i.id === ipoId);
    if (!selected) return;
    setIssuePrice(String(selected.priceMax || ''));
    setLotSize(String(selected.lotSize || ''));
    setLots(String(selected.retailMinLots || 1));
    setExpectedAllotmentDate(selected.allotmentDate || '');
    setExpectedRefundDate(selected.refundDate || '');
    setListingDate(selected.listingDate || '');
  }, [ipoId, ipos, editing]);

  useEffect(() => {
    if (!accountId || editing) return;
    const acc = profiles.find((p) => p.id === accountId);
    if (acc) setBroker(acc.broker);
  }, [accountId, profiles, editing]);

  const calcAmt = calculatedAmount(
    Number(issuePrice) || 0,
    Number(lotSize) || 0,
    Number(lots) || 0
  );
  const finalAmount =
    manualOverride && overrideAmount !== '' ? Number(overrideAmount) || 0 : calcAmt;

  const duplicates =
    ipoId && accountId
      ? findDuplicateApplications(applications, ipoId, accountId, editing?.id)
      : [];
  const selectedAccount = profiles.find((p) => p.id === accountId);
  const insufficientCapital = !editing && finalAmount > balances.available;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipoId || !accountId) {
      pushToast('Select both an IPO and a Demat account.', 'error');
      return;
    }
    if (finalAmount <= 0) {
      pushToast('Application amount must be greater than ₹0.', 'error');
      return;
    }
    if (manualOverride && !confirmOverride) {
      pushToast('Please confirm the manual amount override checkbox.', 'warning');
      return;
    }

    await createOrUpdateApplication({
      id: editing?.id,
      ipoId,
      accountId,
      broker,
      applicationDate,
      retailCategory,
      lots: Math.max(1, Number(lots) || 1),
      issuePrice: Number(issuePrice) || 0,
      lotSize: Number(lotSize) || 0,
      calculatedAmount: calcAmt,
      amount: finalAmount,
      amountOverridden: manualOverride && overrideAmount !== '',
      expectedAllotmentDate,
      expectedRefundDate,
      listingDate,
      submittedThroughBroker,
      upiMandateStatus,
      upiMandateAmount: finalAmount,
      applicationRef,
      status,
      notes,
    });
    await refresh();
    pushToast(
      editing
        ? 'Updated application record.'
        : 'Recorded application (capital ledger updated).',
      'success'
    );
    onClose();
  };

  return (
    <Modal
      title={editing ? 'Edit application record' : 'Record Application'}
      eyebrow="RECORD ONLY · NO BROKER TRANSACTION"
      onClose={onClose}
      wide
    >
      <div className="alert alert-green">
        <ShieldCheck size={16} />
        <span>
          <strong>Record only:</strong> This form only saves a personal record
          and updates your tracked capital. It NEVER submits an IPO application
          or initiates a UPI mandate.
        </span>
      </div>

      {duplicates.length > 0 && (
        <div className="alert alert-red">
          <AlertTriangle size={16} />
          <span>
            <strong>Duplicate warning:</strong> {selectedAccount?.nickname} already
            has {duplicates.length} active record(s) for this IPO. Do not submit
            duplicate applications under the same PAN.
          </span>
        </div>
      )}

      {selectedAccount?.status === 'Inactive' && (
        <div className="alert alert-amber">
          <AlertTriangle size={16} />
          <span>
            This Demat account is currently marked <strong>Inactive</strong>.
          </span>
        </div>
      )}

      {insufficientCapital && (
        <div className="alert alert-amber">
          <AlertTriangle size={16} />
          <span>
            Amount ({formatINR(finalAmount)}) exceeds current confirmed available
            tracked capital ({formatINR(balances.available)}). You can still save
            as a record, but verify actual bank balance first.
          </span>
        </div>
      )}

      <form onSubmit={onSubmit}>
        <div className="form-row">
          <div className="field">
            <label className="field-label">IPO *</label>
            <select
              className="select"
              value={ipoId}
              onChange={(e) => setIpoId(e.target.value)}
              required
            >
              <option value="">Select IPO...</option>
              {ipos.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.category} · {formatINR(i.priceMax * i.lotSize)})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Demat account *</label>
            <select
              className="select"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
            >
              <option value="">Select account...</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nickname} · {p.holder} ({p.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Broker</label>
            <input
              className="input"
              value={broker}
              onChange={(e) => setBroker(e.target.value)}
              placeholder="Groww, Zerodha..."
            />
          </div>
          <div className="field">
            <label className="field-label">Application date *</label>
            <input
              className="input"
              type="date"
              value={applicationDate}
              onChange={(e) => setApplicationDate(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Category</label>
            <select
              className="select"
              value={retailCategory}
              onChange={(e) =>
                setRetailCategory(
                  e.target.value as IPOApplication['retailCategory']
                )
              }
            >
              <option value="Retail Individual">Retail Individual</option>
              <option value="Employee">Employee</option>
              <option value="Shareholder">Shareholder</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Number of lots *</label>
            <input
              className="input"
              type="number"
              min="1"
              value={lots}
              onChange={(e) => setLots(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Issue price (₹) *</label>
            <input
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={issuePrice}
              onChange={(e) => setIssuePrice(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Lot size *</label>
            <input
              className="input"
              type="number"
              min="1"
              value={lotSize}
              onChange={(e) => setLotSize(e.target.value)}
              required
            />
          </div>
        </div>

        <div
          className="card"
          style={{
            background: 'var(--bg-surface-elevated)',
            padding: 12,
            marginBottom: 12,
          }}
        >
          <div className="flex-between wrap">
            <div>
              <div className="cell-sub">Exact application amount</div>
              <div
                className="tabular"
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: 'var(--accent-green)',
                }}
              >
                {formatINR(finalAmount)}
              </div>
              <div className="cell-sub">
                Auto-calculated: ₹{Number(issuePrice) || 0} ×{' '}
                {Number(lotSize) || 0} × {Number(lots) || 0} ={' '}
                {formatINR(calcAmt)}
              </div>
            </div>
            <label className="flex-row" style={{ fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={manualOverride}
                onChange={(e) => {
                  setManualOverride(e.target.checked);
                  if (e.target.checked && !overrideAmount) {
                    setOverrideAmount(String(calcAmt));
                  }
                }}
              />
              Override amount manually
            </label>
          </div>
          {manualOverride && (
            <div style={{ marginTop: 10 }}>
              <input
                className="input"
                type="number"
                min="1"
                value={overrideAmount}
                onChange={(e) => setOverrideAmount(e.target.value)}
                placeholder="Enter exact amount"
              />
              <label
                className="flex-row"
                style={{
                  marginTop: 8,
                  fontSize: 11.5,
                  color: 'var(--accent-amber)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={confirmOverride}
                  onChange={(e) => setConfirmOverride(e.target.checked)}
                />
                I confirm this manual override matches my actual broker order.
              </label>
            </div>
          )}
        </div>

        <div className="form-row-3">
          <div className="field">
            <label className="field-label">Expected allotment date</label>
            <input
              className="input"
              type="date"
              value={expectedAllotmentDate}
              onChange={(e) => setExpectedAllotmentDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Expected refund / unblock</label>
            <input
              className="input"
              type="date"
              value={expectedRefundDate}
              onChange={(e) => setExpectedRefundDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Listing date</label>
            <input
              className="input"
              type="date"
              value={listingDate}
              onChange={(e) => setListingDate(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label">Where are you?</label>
          <select
            className="select"
            value={stageValue}
            onChange={(e) => chooseStage(e.target.value)}
          >
            <option value="applied">Applied · UPI approved · waiting for allotment</option>
            <option value="upi">Applied · UPI not approved yet</option>
            <option value="planning">Planning · not applied yet</option>
            {stageValue === 'other' && (
              <option value="other">Current: {friendlyStatus(status)}</option>
            )}
          </select>
          <span className="field-hint">
            Later steps (allotted, refund, sold) are one tap from “Status” on the application.
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label className="field-label">
              Application reference (optional, non-sensitive)
            </label>
            <input
              className="input"
              value={applicationRef}
              onChange={(e) => setApplicationRef(e.target.value)}
              placeholder="Broker reference number"
            />
          </div>
          <div className="field">
            <label className="field-label">Notes</label>
            <input
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <CheckCircle2 size={15} />{' '}
            {editing ? 'Update record' : 'Save application record'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TransitionModal({
  app,
  onClose,
}: {
  app: IPOApplication;
  onClose: () => void;
}) {
  const { ipos, profiles, refresh, pushToast } = useAppStore();
  const ipo = ipos.find((i) => i.id === app.ipoId);
  const acc = profiles.find((p) => p.id === app.accountId);

  const [targetStatus, setTargetStatus] = useState<ApplicationStatus>(app.status);
  const [advanced, setAdvanced] = useState(false);
  const [debitedAmount, setDebitedAmount] = useState(
    String(app.debitedAmount || (targetStatus === 'Allotted' ? app.amount : 0))
  );
  const [sharesAllotted, setSharesAllotted] = useState(
    String(app.sharesAllotted || app.lots * app.lotSize)
  );
  const [releasedAmount, setReleasedAmount] = useState(
    String(app.releasedAmount || 0)
  );
  const [actualReleaseDate, setActualReleaseDate] = useState(
    app.actualReleaseDate || todayISO()
  );
  const [listingSellPrice, setListingSellPrice] = useState(
    app.listingSellPrice != null ? String(app.listingSellPrice) : ''
  );

  const showAllotmentFields =
    targetStatus === 'Allotted' ||
    targetStatus === 'Partially Allotted' ||
    (targetStatus === 'Completed' && Number(debitedAmount) > 0);
  const showReleaseFields =
    targetStatus === 'Partially Released' || targetStatus === 'Fully Released';

  const effBlocked = Math.max(app.blockedAmount, app.amount);
  const previewDebit = showAllotmentFields ? Math.min(effBlocked, Math.max(0, Number(debitedAmount) || 0)) : 0;
  const previewRefund = refundExpected(
    effBlocked,
    previewDebit,
    showReleaseFields ? Number(releasedAmount) || 0 : app.releasedAmount
  );

  const chooseStatus = (next: ApplicationStatus) => {
    setTargetStatus(next);
    if (next === 'Allotted') {
      setDebitedAmount(String(app.amount));
      setSharesAllotted(String(app.lots * app.lotSize));
    } else if (next === 'Partially Released') {
      setReleasedAmount(String(Math.max(0, effBlocked - app.debitedAmount)));
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await transitionApplicationStatus(app.id, {
      targetStatus,
      ...(targetStatus === 'Allotment Pending'
        ? { upiMandateStatus: 'Yes' as const, submittedThroughBroker: true }
        : {}),
      debitedAmount: showAllotmentFields ? Number(debitedAmount) || 0 : undefined,
      sharesAllotted: showAllotmentFields ? Number(sharesAllotted) || 0 : undefined,
      releasedAmount:
        targetStatus === 'Partially Released'
          ? Number(releasedAmount) || 0
          : targetStatus === 'Fully Released'
          ? Math.max(0, effBlocked - (showAllotmentFields ? Number(debitedAmount) || 0 : app.debitedAmount))
          : undefined,
      actualReleaseDate:
        showReleaseFields || targetStatus === 'Completed'
          ? actualReleaseDate
          : undefined,
      listingSellPrice:
        listingSellPrice !== '' ? Number(listingSellPrice) : undefined,
    });
    await refresh();
    pushToast(`Status: ${friendlyStatus(targetStatus)}`, 'success');
    onClose();
  };

  return (
    <Modal
      title="What happened?"
      eyebrow={`${ipo?.name || 'IPO'} · ${acc?.nickname || 'Account'}`}
      onClose={onClose}
    >
      <div className="card" style={{ background: 'var(--bg-surface-elevated)', padding: 12, marginBottom: 14 }}>
        <div className="form-row-3">
          <div>
            <div className="cell-sub">Applied amount</div>
            <strong className="tabular">{formatINR(app.amount)}</strong>
          </div>
          <div>
            <div className="cell-sub">Currently blocked</div>
            <strong className="tabular" style={{ color: 'var(--accent-amber)' }}>
              {formatINR(Math.max(0, app.blockedAmount - app.debitedAmount - app.releasedAmount))}
            </strong>
          </div>
          <div>
            <div className="cell-sub">Already debited</div>
            <strong className="tabular" style={{ color: 'var(--accent-violet)' }}>
              {formatINR(app.debitedAmount)}
            </strong>
          </div>
        </div>
      </div>

      <form onSubmit={onSubmit}>
        {!advanced && (
          <div className="step-options" role="radiogroup" aria-label="What happened?">
            {SIMPLE_STEPS.map((step) => (
              <button
                key={step.id}
                type="button"
                role="radio"
                aria-checked={targetStatus === step.target}
                className={`step-option ${
                  simpleStepOf(targetStatus) === step.id ? 'active' : ''
                }`}
                onClick={() => chooseStatus(step.target)}
              >
                <strong>{step.label}</strong>
                <small>{step.hint}</small>
              </button>
            ))}
          </div>
        )}

        {advanced && (
        <div className="field">
          <label className="field-label">New status</label>
          <select
            className="select"
            value={targetStatus}
            onChange={(e) => chooseStatus(e.target.value as ApplicationStatus)}
          >
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        )}

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ marginBottom: 12 }}
          onClick={() => setAdvanced((v) => !v)}
        >
          {advanced ? 'Simple options' : 'Advanced (all statuses, partial allotment)'}
        </button>

        {advanced && showAllotmentFields && (
          <div className="form-row">
            <div className="field">
              <label className="field-label">Actual amount debited (₹)</label>
              <input
                className="input"
                type="number"
                min="0"
                max={effBlocked}
                value={debitedAmount}
                onChange={(e) => setDebitedAmount(e.target.value)}
              />
              <span className="field-hint">
                Remaining expected refund: {formatINR(previewRefund)}
              </span>
            </div>
            <div className="field">
              <label className="field-label">Shares allotted</label>
              <input
                className="input"
                type="number"
                min="0"
                value={sharesAllotted}
                onChange={(e) => setSharesAllotted(e.target.value)}
              />
            </div>
          </div>
        )}

        {showReleaseFields && (
          <div className="form-row">
            {targetStatus === 'Partially Released' && (
              <div className="field">
                <label className="field-label">Confirmed released amount (₹)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max={Math.max(0, effBlocked - app.debitedAmount)}
                  value={releasedAmount}
                  onChange={(e) => setReleasedAmount(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label className="field-label">Actual bank release date</label>
              <input
                className="input"
                type="date"
                value={actualReleaseDate}
                onChange={(e) => setActualReleaseDate(e.target.value)}
              />
            </div>
          </div>
        )}

        {(targetStatus === 'Allotted' ||
          targetStatus === 'Partially Allotted' ||
          targetStatus === 'Completed') && (
          <div className="field">
            <label className="field-label">
              Sell price per share (₹, optional — for your profit)
            </label>
            <input
              className="input"
              type="number"
              min="0"
              step="0.05"
              value={listingSellPrice}
              onChange={(e) => setListingSellPrice(e.target.value)}
              placeholder="Leave blank if holding or unsold"
            />
          </div>
        )}


        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <CheckCircle2 size={15} /> Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CapitalAdjustModal({ onClose }: { onClose: () => void }) {
  const { balances, refresh, pushToast } = useAppStore();
  const [total, setTotal] = useState(String(balances.total));
  const [note, setNote] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(total);
    if (!Number.isFinite(num) || num < 0) {
      pushToast('Enter a valid non-negative capital amount.', 'error');
      return;
    }
    await updateTotalCapital(num, note, 'MANUAL_ADJUSTMENT');
    await refresh();
    pushToast(`Tracked total capital updated to ${formatINR(num)}`, 'success');
    onClose();
  };

  return (
    <Modal
      title="Manual capital adjustment"
      eyebrow="TRACKED CAPITAL LEDGER"
      onClose={onClose}
    >
      <div className="alert alert-amber">
        <Info size={16} />
        <span>
          This adjusts your manually tracked total capital pool and logs an
          auditable ledger transaction. It is not a verified bank balance.
        </span>
      </div>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label className="field-label">New total tracked capital (₹)</label>
          <input
            className="input tabular"
            type="number"
            min="0"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            required
          />
          <span className="field-hint">
            Previous: {formatINR(balances.total)} · Change:{' '}
            {Number(total) - balances.total >= 0 ? '+' : ''}
            {formatINR((Number(total) || 0) - balances.total)}
          </span>
        </div>
        <div className="field">
          <label className="field-label">Reason / audit note</label>
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Added funds / reconciled with bank balance"
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save adjustment
          </button>
        </div>
      </form>
    </Modal>
  );
}
