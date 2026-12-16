import { entriesToCopy } from '../copyMeal';
import type { DiaryEntry } from '../types';

const e = (id: string, over: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id,
  date: '2026-12-15',
  meal: 'breakfast',
  name: id,
  amountG: null,
  kcal: null,
  proteinG: null,
  carbsG: null,
  fatG: null,
  source: 'manual',
  externalId: null,
  createdAt: 'x',
  ...over,
});

describe('entriesToCopy', () => {
  it('copies only the selected foods, in order, into the target meal with their source', () => {
    const out = entriesToCopy([e('a', { kcal: 100 }), e('b'), e('c', { source: 'open_food_facts', externalId: '3017620422003', amountG: 15 })], new Set(['c', 'a']), 'dinner');
    expect(out).toEqual([
      { entry: { name: 'a', meal: 'dinner', amountG: null, kcal: 100, proteinG: null, carbsG: null, fatG: null }, origin: { source: 'manual' } },
      { entry: { name: 'c', meal: 'dinner', amountG: 15, kcal: null, proteinG: null, carbsG: null, fatG: null }, origin: { source: 'open_food_facts', externalId: '3017620422003' } },
    ]);
    expect(entriesToCopy([e('a')], new Set(), 'lunch')).toEqual([]);
  });
});
