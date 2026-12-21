import { describe, expect, it } from 'vitest';
import { APPLICATION_STATUSES } from '../types/domain';
import { friendlyStatus, SIMPLE_STEPS, simpleStepOf } from '../utils/simpleStatus';

describe('simple status mapping', () => {
  it('gives every ledger status a friendly label', () => {
    for (const s of APPLICATION_STATUSES) expect(friendlyStatus(s)).not.toBe('');
  });

  it('maps ledger statuses to the five steps', () => {
    expect(simpleStepOf('Funds Blocked')).toBe('waiting');
    expect(simpleStepOf('Allotment Pending')).toBe('waiting');
    expect(simpleStepOf('Allotted')).toBe('allotted');
    expect(simpleStepOf('Refund Pending')).toBe('not_allotted');
    expect(simpleStepOf('Fully Released')).toBe('refunded');
    expect(simpleStepOf('Completed')).toBe('sold');
    expect(simpleStepOf('Recorded – Not Yet Applied')).toBeUndefined();
  });

  it('each step targets a status that maps back to itself', () => {
    for (const step of SIMPLE_STEPS) expect(simpleStepOf(step.target)).toBe(step.id);
  });
});
