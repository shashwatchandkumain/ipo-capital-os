import type { ApplicationStatus } from '../types/domain';

/**
 * The ledger keeps 14 precise statuses; people only need five steps.
 * This maps between the two without changing how capital is calculated.
 */
export type SimpleStep = 'waiting' | 'allotted' | 'not_allotted' | 'refunded' | 'sold';

export interface SimpleStepOption {
  id: SimpleStep;
  label: string;
  hint: string;
  target: ApplicationStatus;
}

export const SIMPLE_STEPS: SimpleStepOption[] = [
  { id: 'waiting', label: 'Applied · waiting for allotment', hint: 'UPI approved, money blocked', target: 'Allotment Pending' },
  { id: 'allotted', label: 'Allotted 🎉', hint: 'Shares received, money debited', target: 'Allotted' },
  { id: 'not_allotted', label: 'Not allotted', hint: 'Refund on the way', target: 'Not Allotted' },
  { id: 'refunded', label: 'Refund received', hint: 'Blocked money is back in the bank', target: 'Fully Released' },
  { id: 'sold', label: 'Sold / done', hint: 'Shares sold on listing, close it out', target: 'Completed' },
];

const FRIENDLY: Record<ApplicationStatus, string> = {
  Draft: 'Planned · not applied',
  'Recorded – Not Yet Applied': 'Planned · not applied',
  'Applied Through Broker': 'Applied · UPI pending',
  'UPI Mandate Pending': 'Applied · UPI pending',
  'UPI Mandate Approved': 'Waiting for allotment',
  'Funds Blocked': 'Waiting for allotment',
  'Allotment Pending': 'Waiting for allotment',
  Allotted: 'Allotted 🎉',
  'Partially Allotted': 'Partly allotted',
  'Not Allotted': 'Not allotted · refund pending',
  'Refund Pending': 'Not allotted · refund pending',
  'Partially Released': 'Refund partly received',
  'Fully Released': 'Refund received',
  Completed: 'Done',
};

export function friendlyStatus(status: ApplicationStatus): string {
  return FRIENDLY[status] || status;
}

/** Which simple step a precise status belongs to (undefined = still planning / UPI pending). */
export function simpleStepOf(status: ApplicationStatus): SimpleStep | undefined {
  return SIMPLE_STEPS.find((s) => friendlyStatus(s.target) === friendlyStatus(status))?.id;
}
