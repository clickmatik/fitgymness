import en from '../locales/en';
import es from '../locales/es';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

describe('locales', () => {
  it('es and en have identical keys', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort());
  });
  it('have no empty strings except intentional set-type blanks', () => {
    const empty = keys(es).filter((k) => {
      const v = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], es);
      return v === '';
    });
    expect(empty).toEqual(['workout.setTypes.working']);
  });
});
