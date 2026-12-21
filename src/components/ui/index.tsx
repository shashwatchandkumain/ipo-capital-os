import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <div className="page-eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  tone = 'blue',
  footnote,
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'green' | 'amber' | 'blue' | 'violet' | 'red';
  footnote?: string;
  onClick?: () => void;
}) {
  return (
    <div
      className="metric-card"
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      <div>
        <div className="metric-top">
          <span className="metric-label">{label}</span>
          <span className={`metric-dot ${tone}`} />
        </div>
        <div className="metric-value" style={{ marginTop: 10 }}>
          {value}
        </div>
        {sub && (
          <div className="cell-sub" style={{ marginTop: 4 }}>
            {sub}
          </div>
        )}
      </div>
      {footnote && (
        <div className="metric-foot">
          <span>{footnote}</span>
        </div>
      )}
    </div>
  );
}

export type BadgeTone = 'default' | 'green' | 'amber' | 'blue' | 'violet' | 'red';

export function Badge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span className={tone === 'default' ? 'badge' : `badge badge-${tone}`}>
      {children}
    </span>
  );
}

export function statusBadgeTone(status: string): BadgeTone {
  if (
    status === 'Capital Available' ||
    status === 'Active' ||
    status === 'Fully Released' ||
    status === 'Completed' ||
    status === 'Open' ||
    status === 'Fresh' ||
    status === 'Released'
  ) {
    return 'green';
  }
  if (
    status === 'Funds Blocked' ||
    status === 'UPI Mandate Approved' ||
    status === 'UPI Mandate Pending' ||
    status === 'Refund Pending' ||
    status === 'Partially Released' ||
    status === 'Capital Expected Before Closing' ||
    status === 'Stale' ||
    status === 'Pending' ||
    status === 'Expected'
  ) {
    return 'amber';
  }
  if (
    status === 'Allotted' ||
    status === 'Partially Allotted' ||
    status === 'Allotment Pending'
  ) {
    return 'violet';
  }
  if (
    status === 'Upcoming' ||
    status === 'Recorded – Not Yet Applied' ||
    status === 'Applied Through Broker' ||
    status === 'Listed'
  ) {
    return 'blue';
  }
  if (
    status === 'Not Allotted' ||
    status === 'Inactive' ||
    status === 'Insufficient Capital' ||
    status === 'Refund Confirmation Pending' ||
    status === 'Overdue' ||
    status === 'Account Already Used' ||
    status === 'Manual Verification Required'
  ) {
    return 'red';
  }
  return 'default';
}

export function Modal({
  title,
  eyebrow,
  onClose,
  wide,
  children,
}: {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal-dialog ${wide ? 'wide' : ''}`}>
        <div className="modal-header">
          <div>
            {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
            <h2 className="modal-title">{title}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon}</div>
      <h4>{title}</h4>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} eyebrow="CONFIRMATION REQUIRED" onClose={onCancel}>
      <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 0 }}>
        {message}
      </p>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
