import { bodyChanges, EMPTY_BODY_VALUES, latestPerDate, loggedFields, validateBodyEntry, type BodyLog } from '../body';

const log = (date: string, values: Partial<BodyLog>, updatedAt = `${date}T08:00:00.000Z`, id = `id-${date}`): BodyLog => ({
  ...EMPTY_BODY_VALUES,
  id,
  date,
  updatedAt,
  ...values,
});

describe('validateBodyEntry', () => {
  it('accepts weight alone with a comma, in kg', () => {
    expect(validateBodyEntry({ weight: '82,5' }, 'kg')).toEqual({ ok: true, values: { ...EMPTY_BODY_VALUES, weight: 82.5 } });
  });

  it('converts pounds to kg with 2 decimals', () => {
    const r = validateBodyEntry({ weight: '180' }, 'lb');
    expect(r).toEqual({ ok: true, values: { ...EMPTY_BODY_VALUES, weight: 81.65 } });
  });

  it('accepts measurements only and rounds cm to 1 decimal', () => {
    expect(validateBodyEntry({ weight: '', waist: '84.26', arm: '35' }, 'kg')).toEqual({
      ok: true,
      values: { ...EMPTY_BODY_VALUES, waist: 84.3, arm: 35 },
    });
  });

  it('requires at least one value', () => {
    expect(validateBodyEntry({ weight: ' ', waist: '' }, 'kg')).toEqual({ ok: false, errors: { empty: true } });
  });

  it('flags text and implausible values per field', () => {
    expect(validateBodyEntry({ weight: '8,25', waist: 'abc', hip: '400', chest: '95' }, 'kg')).toEqual({
      ok: false,
      errors: { weight: 'range', waist: 'invalid', hip: 'range' },
    });
    expect(validateBodyEntry({ weight: '900' }, 'lb')).toEqual({ ok: false, errors: { weight: 'range' } });
    expect(validateBodyEntry({ weight: '-80' }, 'kg')).toEqual({ ok: false, errors: { weight: 'invalid' } });
  });
});

describe('latestPerDate', () => {
  it('keeps the latest update per date, newest date first, ties by id', () => {
    const rows = [
      log('2026-12-10', { weight: 80 }, '2026-12-10T08:00:00.000Z', 'a'),
      log('2026-12-10', { weight: 81 }, '2026-12-10T09:00:00.000Z', 'b'),
      log('2026-12-12', { weight: 79 }, 't', 'c'),
      log('2026-12-12', { weight: 78 }, 't', 'd'),
    ];
    expect(latestPerDate(rows).map((l) => l.id)).toEqual(['d', 'b']);
  });
});

describe('bodyChanges', () => {
  it('compares the first and latest logged value of each field and skips unlogged fields', () => {
    const changes = bodyChanges([
      log('2026-12-15', { weight: 81.2, waist: 85 }),
      log('2026-12-01', { weight: 82.5 }),
      log('2026-12-08', { waist: 86.5, weight: null }),
    ]);
    expect(changes).toEqual([
      { field: 'weight', first: { date: '2026-12-01', value: 82.5 }, last: { date: '2026-12-15', value: 81.2 }, change: -1.3, entries: 2 },
      { field: 'waist', first: { date: '2026-12-08', value: 86.5 }, last: { date: '2026-12-15', value: 85 }, change: -1.5, entries: 2 },
    ]);
  });

  it('shows no change with one entry and nothing with no entries', () => {
    expect(bodyChanges([log('2026-12-01', { thigh: 55 })])).toEqual([
      { field: 'thigh', first: { date: '2026-12-01', value: 55 }, last: { date: '2026-12-01', value: 55 }, change: 0, entries: 1 },
    ]);
    expect(bodyChanges([])).toEqual([]);
  });

  it('uses only the latest entry of a date logged twice', () => {
    const changes = bodyChanges([
      log('2026-12-01', { weight: 80 }, '2026-12-01T08:00:00.000Z', 'a'),
      log('2026-12-01', { weight: 90 }, '2026-12-01T07:00:00.000Z', 'b'),
      log('2026-12-02', { weight: 81 }),
    ]);
    expect(changes[0]).toMatchObject({ first: { value: 80 }, change: 1, entries: 2 });
  });
});

describe('loggedFields', () => {
  it('lists measured fields in order', () => {
    expect(loggedFields({ ...EMPTY_BODY_VALUES, thigh: 50, weight: 70 })).toEqual(['weight', 'thigh']);
  });
});

describe('validateBodyEntry with inches', () => {
  it('converts inches to cm with 1 decimal', () => {
    expect(validateBodyEntry({ waist: '32,5' }, 'kg', 'in')).toEqual({ ok: true, values: { ...EMPTY_BODY_VALUES, waist: 82.6 } });
  });

  it('checks the range in cm', () => {
    expect(validateBodyEntry({ waist: '3' }, 'kg', 'in')).toEqual({ ok: false, errors: { waist: 'range' } });
    expect(validateBodyEntry({ waist: '118' }, 'kg', 'in')).toEqual({ ok: true, values: { ...EMPTY_BODY_VALUES, waist: 299.7 } });
    expect(validateBodyEntry({ waist: '119' }, 'kg', 'in')).toEqual({ ok: false, errors: { waist: 'range' } });
  });
});
