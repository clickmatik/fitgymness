import { ageOn, checkBirthDate, composeIsoDate, parseIsoDate, toggleGoal } from '../profile';

const today = new Date(Date.UTC(2026, 11, 13)); // 13 Dec 2026

describe('birth date & adult eligibility', () => {
  it('parses strict ISO dates', () => {
    expect(parseIsoDate('2000-02-29')).not.toBeNull();
    expect(parseIsoDate('2001-02-29')).toBeNull();
    expect(parseIsoDate('2001-13-01')).toBeNull();
    expect(parseIsoDate('01-01-2001')).toBeNull();
  });
  it('composes from day/month/year inputs', () => {
    expect(composeIsoDate('5', '3', '1990')).toBe('1990-03-05');
    expect(composeIsoDate('31', '2', '1990')).toBeNull();
    expect(composeIsoDate('5', '3', '90')).toBeNull();
  });
  it('computes age on birthdays exactly', () => {
    expect(ageOn('2008-12-13', today)).toBe(18);
    expect(ageOn('2008-12-14', today)).toBe(17);
  });
  it('accepts adults only', () => {
    expect(checkBirthDate('2008-12-13', today)).toBe('ok');
    expect(checkBirthDate('2008-12-14', today)).toBe('underage');
    expect(checkBirthDate('2030-01-01', today)).toBe('invalid');
    expect(checkBirthDate('1900-01-01', today)).toBe('implausible');
    expect(checkBirthDate(null, today)).toBe('invalid');
  });
  it('toggles goals', () => {
    expect(toggleGoal(['strength'], 'muscle')).toEqual(['strength', 'muscle']);
    expect(toggleGoal(['strength', 'muscle'], 'strength')).toEqual(['muscle']);
  });
});
