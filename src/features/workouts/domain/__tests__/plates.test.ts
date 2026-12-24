import { groupPlates, PLATES, platesFor } from '../plates';

describe('platesFor', () => {
  it('loads the exact weight with the heaviest plates first', () => {
    const r = platesFor(102.5, 20, PLATES.kg);
    expect(r.perSide).toEqual([25, 15, 1.25]);
    expect(r.loaded).toBe(102.5);
    expect(r.missing).toBe(0);
    expect(groupPlates([20, 20, 5, 2.5])).toEqual([{ plate: 20, count: 2 }, { plate: 5, count: 1 }, { plate: 2.5, count: 1 }]);
  });

  it('reports what cannot be made with the plates available', () => {
    const r = platesFor(61, 20, PLATES.kg);
    expect(r.perSide).toEqual([20]);
    expect(r.loaded).toBe(60);
    expect(r.missing).toBe(1);
    const noSmall = platesFor(62.5, 20, [20, 10, 5]);
    expect(noSmall.loaded).toBe(60);
    expect(noSmall.missing).toBe(2.5);
  });

  it('handles the bar alone, lighter targets and lb plates', () => {
    expect(platesFor(20, 20, PLATES.kg)).toEqual({ perSide: [], loaded: 20, missing: 0, belowBar: false });
    expect(platesFor(15, 20, PLATES.kg).belowBar).toBe(true);
    expect(platesFor(225, 45, PLATES.lb).perSide).toEqual([45, 45]);
    expect(platesFor(0, 20, PLATES.kg).perSide).toEqual([]);
  });
});
