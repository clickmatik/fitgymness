import { EMPTY_BODY_VALUES, type BodyLog } from '../body';
import { bodySeries, chartScale, daysBetween, plotPoints, seriesExtent } from '../bodyChart';

const log = (date: string, values: Partial<BodyLog>, updatedAt = `${date}T08:00:00.000Z`, id = `id-${date}`): BodyLog => ({
  ...EMPTY_BODY_VALUES,
  id,
  date,
  updatedAt,
  ...values,
});

describe('bodySeries', () => {
  it('returns one value per date, oldest first, skipping days without that field', () => {
    const logs = [
      log('2026-12-10', { weight: 82 }),
      log('2026-12-01', { weight: 83, waist: 90 }),
      log('2026-12-05', { waist: 89 }),
      log('2026-12-10', { weight: 81.5 }, '2026-12-10T09:00:00.000Z', 'id-later'),
    ];
    expect(bodySeries(logs, 'weight')).toEqual([
      { date: '2026-12-01', value: 83 },
      { date: '2026-12-10', value: 81.5 },
    ]);
    expect(bodySeries(logs, 'waist')).toEqual([
      { date: '2026-12-01', value: 90 },
      { date: '2026-12-05', value: 89 },
    ]);
    expect(bodySeries(logs, 'arm')).toEqual([]);
  });
});

describe('daysBetween', () => {
  it('counts calendar days across months and DST changes', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-12-17', '2026-12-17')).toBe(0);
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2);
  });
});

describe('chartScale', () => {
  it('pads a narrow range to at least the minimum span, in whole units', () => {
    expect(chartScale([82.4, 82.6])).toEqual({ lo: 81, hi: 84 });
  });

  it('adds room around a wide range', () => {
    expect(chartScale([80, 90])).toEqual({ lo: 79, hi: 91 });
  });

  it('handles one value and never goes below zero', () => {
    expect(chartScale([82])).toEqual({ lo: 81, hi: 83 });
    expect(chartScale([0.2])).toEqual({ lo: 0, hi: 2 });
  });

  it('has a default for no values', () => {
    expect(chartScale([])).toEqual({ lo: 0, hi: 2 });
  });
});

describe('plotPoints', () => {
  const scale = { lo: 80, hi: 90 };
  it('places points by date and value', () => {
    const pts = plotPoints(
      [
        { date: '2026-12-01', value: 80 },
        { date: '2026-12-06', value: 85 },
        { date: '2026-12-11', value: 90 },
      ],
      '2026-12-01',
      '2026-12-11',
      scale,
    );
    expect(pts.map((p) => [p.x, p.y])).toEqual([
      [0, 0],
      [0.5, 0.5],
      [1, 1],
    ]);
  });

  it('clamps points outside the range and centres a one-day range', () => {
    expect(plotPoints([{ date: '2026-11-20', value: 95 }], '2026-12-01', '2026-12-11', scale)[0]).toMatchObject({ x: 0, y: 1 });
    expect(plotPoints([{ date: '2026-12-01', value: 85 }], '2026-12-01', '2026-12-01', scale)[0]).toMatchObject({ x: 0.5, y: 0.5 });
  });
});

describe('seriesExtent', () => {
  it('finds the first smallest and largest value', () => {
    expect(
      seriesExtent([
        { date: 'a', value: 82 },
        { date: 'b', value: 80 },
        { date: 'c', value: 84 },
        { date: 'd', value: 80 },
      ]),
    ).toEqual({ min: { date: 'b', value: 80 }, max: { date: 'c', value: 84 } });
    expect(seriesExtent([])).toBeNull();
  });
});
