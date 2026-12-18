import type { ProgressSetInput } from '../progress';
import { personalBests, recentRecords, recordTimeline } from '../records';

const set = (session: string, day: number, weightKg: number | null, reps: number | null, extra: Partial<ProgressSetInput> = {}): ProgressSetInput => ({
  sessionId: session,
  sessionStartedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  setType: 'working',
  weightKg,
  reps,
  durationSeconds: null,
  ...extra,
});

const bench: ProgressSetInput[] = [
  set('s1', 1, 80, 5),
  set('s1', 1, 80, 5),
  set('s1', 1, 100, 1, { setType: 'warmup' }), // warm-ups never count
  set('s2', 3, 82.5, 5),
  set('s2', 3, 80, 7),
  set('s3', 5, 82.5, 4), // nothing new
  set('s4', 8, 85, 3),
];

describe('recordTimeline', () => {
  it('replays sessions in order with the end-of-workout rules (first session is a first mark)', () => {
    const tl = recordTimeline('barbell_bench_press', 'weight_reps', [...bench].reverse());
    expect(tl.map((r) => [r.sessionId, r.type, r.newValue, r.previousValue])).toEqual([
      ['s1', 'max_weight', 80, 0], // first mark: warm-up 100 kg ignored
      ['s2', 'max_weight', 82.5, 80],
      ['s2', 'reps_at_weight', 7, 5],
      ['s2', 'estimated_1rm', 98.67, 93.33], // 80 kg × 7 (Epley)
      ['s4', 'max_weight', 85, 82.5],
    ]);
    expect(tl[0]?.firstTime).toBe(true);
    expect(tl[1]?.firstTime).toBeUndefined();
    expect(tl[1]?.date).toBe('2026-12-03T10:00:00.000Z');
  });

  it('gives only the first mark for one session, nothing without sets', () => {
    expect(recordTimeline('x', 'weight_reps', bench.filter((s) => s.sessionId === 's1')).map((r) => [r.type, r.newValue, r.delta, r.firstTime])).toEqual([['max_weight', 80, 0, true]]);
    expect(recordTimeline('x', 'weight_reps', [set('w', 1, 100, 1, { setType: 'warmup' })])).toEqual([]);
    expect(recordTimeline('x', 'weight_reps', [])).toEqual([]);
  });

  it('changes when a workout is deleted (derived, never stored)', () => {
    const withoutS2 = bench.filter((s) => s.sessionId !== 's2');
    expect(recordTimeline('b', 'weight_reps', withoutS2).map((r) => [r.sessionId, r.type, r.newValue])).toEqual([
      ['s1', 'max_weight', 80],
      ['s3', 'max_weight', 82.5],
      ['s3', 'estimated_1rm', 93.5],
      ['s4', 'max_weight', 85], // 85 × 3 ties the 93.5 estimate: not a record
    ]);
  });

  it('handles bodyweight reps and duration', () => {
    const pushups = [set('a', 1, null, 10), set('b', 2, null, 12), set('c', 3, null, 11)];
    expect(recordTimeline('push_up', 'bodyweight_reps', pushups).map((r) => [r.sessionId, r.type, r.newValue, r.delta])).toEqual([
      ['a', 'max_reps', 10, 0],
      ['b', 'max_reps', 12, 2],
    ]);
    const plank = [set('a', 1, null, null, { durationSeconds: 60 }), set('b', 2, null, null, { durationSeconds: 75 })];
    expect(recordTimeline('plank', 'duration', plank).map((r) => [r.type, r.newValue])).toEqual([
      ['max_duration', 60],
      ['max_duration', 75],
    ]);
  });
});

describe('personalBests', () => {
  it('reports the best values with the session that first reached them, ignoring warm-ups', () => {
    const bests = personalBests('weight_reps', bench);
    expect(bests.map((b) => [b.type, b.value, b.reps, b.sessionId])).toEqual([
      ['max_weight', 85, 3, 's4'],
      ['estimated_1rm', 98.67, 7, 's2'],
    ]);
    // A later equal value does not move the date.
    const tie = personalBests('weight_reps', [...bench, set('s5', 9, 85, 2)]);
    expect(tie[0]?.sessionId).toBe('s4');
  });

  it('covers bodyweight and duration; none for distance or without data', () => {
    expect(personalBests('bodyweight_reps', [set('a', 1, null, 10), set('b', 2, null, 12)]).map((b) => [b.type, b.value])).toEqual([['max_reps', 12]]);
    expect(personalBests('duration', [set('a', 1, null, null, { durationSeconds: 90 })]).map((b) => [b.type, b.value])).toEqual([['max_duration', 90]]);
    expect(personalBests('distance_duration', [set('a', 1, null, null, { durationSeconds: 900 })])).toEqual([]);
    expect(personalBests('weight_reps', [])).toEqual([]);
  });
});

describe('recentRecords', () => {
  it('merges exercises newest first, skipping exercises whose tracking is unknown', () => {
    const pushups = [set('p1', 2, null, 10), set('p2', 6, null, 12)];
    const recent = recentRecords(
      [
        { exerciseId: 'barbell_bench_press', tracking: 'weight_reps', sets: bench },
        { exerciseId: 'push_up', tracking: 'bodyweight_reps', sets: pushups },
        { exerciseId: 'custom_unknown', tracking: null, sets: pushups },
      ],
      3,
    );
    expect(recent.map((r) => [r.exerciseId, r.type, r.sessionId])).toEqual([
      ['barbell_bench_press', 'max_weight', 's4'],
      ['push_up', 'max_reps', 'p2'],
      ['barbell_bench_press', 'max_weight', 's2'],
    ]);
  });
});
