import { availableActions, reportAgeHours, toOpenReport } from '../moderation';

describe('moderation', () => {
  it('reads a report row defensively', () => {
    const r = toOpenReport({
      report_id: 'r1', created_at: '2026-12-20T10:00:00Z', reason: 'spam', note: null, reporter_handle: 'ana', reported_user_id: 'u2', reported_handle: 'bob', reported_display_name: 'Bob',
      event_id: 'e1', event_kind: 'workout', event_payload: { name: 'Pierna', calories: 300 }, event_hidden: true, event_reporters: 3, user_reporters: '4', suspended: false,
    });
    expect(r).toMatchObject({ reportId: 'r1', note: '', eventId: 'e1', eventKind: 'workout', eventHidden: true, eventReporters: 3, userReporters: 4 });
    expect(r.eventPayload).toEqual({ name: 'Pierna', durationMin: undefined, exercises: undefined, sets: undefined });
    expect(toOpenReport({ event_id: null, event_kind: null })).toMatchObject({ eventId: null, eventKind: null, eventPayload: null });
  });
  it('offers only actions that make sense', () => {
    expect(availableActions({ eventId: 'e', suspended: false })).toEqual(['dismiss', 'hide', 'suspend']);
    expect(availableActions({ eventId: null, suspended: true })).toEqual(['dismiss']);
  });
  it('measures the age of a report in whole hours', () => {
    expect(reportAgeHours('2026-12-20T10:00:00Z', new Date('2026-12-21T09:59:00Z'))).toBe(23);
    expect(reportAgeHours('bad', new Date())).toBe(0);
  });
});
