import {
  barFractions,
  buildProgressPoints,
  metricSeries,
  metricsFor,
  summarizeProgress,
  type ProgressSetInput,
} from '../progress';

function set(sessionId: string, day: number, patch: Partial<ProgressSetInput>): ProgressSetInput {
  return {
    sessionId,
    sessionStartedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
    setType: 'working',
    weightKg: null,
    reps: null,
    durationSeconds: null,
    ...patch,
  };
}

describe('metricsFor', () => {
  it('maps tracking types to sensible metrics', () => {
    expect(metricsFor('weight_reps')).toEqual(['e1rm', 'topWeight', 'volume']);
    expect(metricsFor('bodyweight_reps')).toEqual(['reps']);
    expect(metricsFor('duration')).toEqual(['duration']);
    expect(metricsFor('distance_duration')).toEqual(['duration']);
  });
});

describe('buildProgressPoints', () => {
  it('aggregates per session, oldest first, ignoring warm-ups', () => {
    const points = buildProgressPoints([
      set('b', 3, { weightKg: 105, reps: 3 }),
      set('a', 1, { weightKg: 60, reps: 10, setType: 'warmup' }),
      set('a', 1, { weightKg: 100, reps: 5 }),
      set('a', 1, { weightKg: 90, reps: 8, setType: 'drop' }),
      set('b', 3, { weightKg: 100, reps: 6 }),
    ]);
    expect(points.map((p) => p.sessionId)).toEqual(['a', 'b']);
    const a = points[0]!;
    expect(a.setCount).toBe(2);
    expect(a.topWeightKg).toBe(100);
    expect(a.volumeKg).toBe(100 * 5 + 90 * 8);
    // Epley: 100 × (1 + 5/30) ≈ 116.67 beats 90 × (1 + 8/30) = 114.
    expect(a.bestE1rmKg).toBeCloseTo(116.667, 2);
    expect(a.bestReps).toBe(8);
    const b = points[1]!;
    expect(b.topWeightKg).toBe(105);
    expect(b.bestE1rmKg).toBeCloseTo(120, 5); // 100 × 1.2 = 120 vs 105 × 1.1 = 115.5
  });

  it('drops sessions with only warm-ups and leaves e1RM null above 12 reps', () => {
    const points = buildProgressPoints([
      set('w', 1, { weightKg: 40, reps: 10, setType: 'warmup' }),
      set('x', 2, { weightKg: 50, reps: 15 }),
    ]);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ sessionId: 'x', bestE1rmKg: null, topWeightKg: 50, volumeKg: 750 });
  });

  it('tracks bodyweight reps and durations', () => {
    const points = buildProgressPoints([
      set('a', 1, { reps: 8 }),
      set('a', 1, { reps: 10 }),
      set('b', 2, { durationSeconds: 60 }),
      set('b', 2, { durationSeconds: 75 }),
    ]);
    expect(points[0]).toMatchObject({ bestReps: 10, topWeightKg: null, volumeKg: 0, bestDurationSeconds: null });
    expect(points[1]).toMatchObject({ bestReps: null, bestDurationSeconds: 75 });
  });

  it('returns nothing for no data', () => {
    expect(buildProgressPoints([])).toEqual([]);
  });
});

describe('metricSeries / summarizeProgress', () => {
  const points = buildProgressPoints([
    set('a', 1, { weightKg: 100, reps: 5 }),
    set('b', 2, { reps: 12 }), // bodyweight-only entry: no weight metric
    set('c', 3, { weightKg: 110, reps: 5 }),
    set('d', 4, { weightKg: 105, reps: 5 }),
  ]);

  it('skips sessions without a value and keeps the last N', () => {
    expect(metricSeries(points, 'topWeight').map((s) => s.value)).toEqual([100, 110, 105]);
    expect(metricSeries(points, 'topWeight', 2).map((s) => s.sessionId)).toEqual(['c', 'd']);
    expect(metricSeries(points, 'reps').map((s) => s.value)).toEqual([5, 12, 5, 5]);
  });

  it('summarizes first, latest, best and change', () => {
    expect(summarizeProgress(points, 'topWeight')).toEqual({
      first: 100,
      latest: 105,
      best: 110,
      change: 5,
      changePct: 5,
      sessions: 3,
    });
    expect(summarizeProgress(points, 'duration')).toBeNull();
  });

  it('reports a decrease as a negative change', () => {
    const s = summarizeProgress(buildProgressPoints([set('a', 1, { durationSeconds: 90 }), set('b', 2, { durationSeconds: 60 })]), 'duration');
    expect(s).toMatchObject({ change: -30, changePct: -33.3 });
  });
});

describe('barFractions', () => {
  it('scales to the max with a visible minimum', () => {
    expect(barFractions([50, 100, 1])).toEqual([0.5, 1, 0.04]);
    expect(barFractions([0, 0])).toEqual([0, 0]);
    expect(barFractions([])).toEqual([]);
  });
});
