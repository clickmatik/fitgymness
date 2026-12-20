import { parseRecipients, planReportAlert } from '../reportAlert';

const insert = (record: Record<string, unknown>) => ({ type: 'INSERT', table: 'reports', schema: 'public', record });

describe('planReportAlert', () => {
  it('builds a notice without personal data for a new post report', () => {
    const plan = planReportAlert(insert({ id: 'r1', status: 'open', reason: 'harassment', event_id: 'e1', note: 'texto privado', reporter_id: 'u1' }), 3);
    expect(plan).toMatchObject({ action: 'send', reportId: 'r1', subject: expect.stringContaining('denuncia') });
    if (plan.action !== 'send') throw new Error('expected send');
    expect(plan.text).toContain('una publicación por acoso');
    expect(plan.text).toContain('pendientes en total: 3');
    expect(plan.text).not.toContain('texto privado');
    expect(plan.text).not.toContain('u1');
  });

  it('reports on a person, unknown reason falls back, no count', () => {
    const plan = planReportAlert(insert({ id: 'r2', reason: 'weird', event_id: null }), null);
    expect(plan.action === 'send' && plan.text).toMatch(/^Han denunciado una persona por otro motivo\.\n/);
  });

  it('ignores anything that is not a new open report', () => {
    expect(planReportAlert({ type: 'UPDATE', table: 'reports', schema: 'public', record: { id: 'r' } }, 1)).toEqual({ action: 'ignore', reason: 'not_report_insert' });
    expect(planReportAlert({ type: 'INSERT', table: 'supports', schema: 'public', record: { id: 'r' } }, 1).action).toBe('ignore');
    expect(planReportAlert({ type: 'INSERT', table: 'reports', schema: 'public', record: null }, 1).action).toBe('ignore');
    expect(planReportAlert(insert({ id: 'r3', status: 'reviewed', reason: 'spam' }), 1)).toEqual({ action: 'ignore', reason: 'not_open' });
  });
});

describe('parseRecipients', () => {
  it('keeps valid addresses, max 5', () => {
    expect(parseRecipients(' a@b.co, nope ,c@d.es,')).toEqual(['a@b.co', 'c@d.es']);
    expect(parseRecipients(undefined)).toEqual([]);
    expect(parseRecipients(Array.from({ length: 7 }, (_, i) => `x${i}@y.io`).join(','))).toHaveLength(5);
  });
});
