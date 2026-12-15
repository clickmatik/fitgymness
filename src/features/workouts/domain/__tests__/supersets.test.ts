import { linkWithNext, restAfterSet, supersetBlocks, supersetLabel, supersetPosition, unlink, type SupersetMember } from '../supersets';

const list = (...groups: (string | null)[]): SupersetMember[] => groups.map((g, i) => ({ id: `e${i}`, supersetId: g }));
const ids = () => {
  let n = 0;
  return () => `g${++n}`;
};
const apply = (items: SupersetMember[], changes: { id: string; supersetId: string | null }[]) =>
  items.map((x) => ({ ...x, supersetId: changes.find((c) => c.id === x.id)?.supersetId ?? (changes.some((c) => c.id === x.id) ? null : x.supersetId) }));

describe('supersetBlocks', () => {
  it('groups adjacent runs of ≥2 with the same id and labels them in order', () => {
    const blocks = supersetBlocks(list('a', 'a', null, 'b', 'b', 'b', 'c'));
    expect(blocks.map((b) => [b.supersetIndex, b.items.map((x) => x.id)])).toEqual([
      [0, ['e0', 'e1']],
      [null, ['e2']],
      [1, ['e3', 'e4', 'e5']],
      [null, ['e6']], // a lone id is a plain exercise
    ]);
  });

  it('never joins non-adjacent members of the same id', () => {
    const blocks = supersetBlocks(list('a', null, 'a'));
    expect(blocks.every((b) => b.supersetId === null)).toBe(true);
  });

  it('labels A…Z then A2', () => {
    expect([0, 1, 25, 26, 27].map(supersetLabel)).toEqual(['A', 'B', 'Z', 'A2', 'B2']);
  });
});

describe('linkWithNext', () => {
  it('creates a new group for two plain exercises', () => {
    expect(linkWithNext(list(null, null, null), 'e0', ids())).toEqual([
      { id: 'e0', supersetId: 'g1' },
      { id: 'e1', supersetId: 'g1' },
    ]);
  });

  it('extends an existing superset into a tri-set and merges two supersets', () => {
    expect(linkWithNext(list('a', 'a', null), 'e1', ids())).toEqual([{ id: 'e2', supersetId: 'a' }]);
    expect(linkWithNext(list(null, 'b', 'b'), 'e0', ids())).toEqual([{ id: 'e0', supersetId: 'b' }]);
    expect(linkWithNext(list('a', 'a', 'b', 'b'), 'e1', ids())).toEqual([
      { id: 'e2', supersetId: 'a' },
      { id: 'e3', supersetId: 'a' },
    ]);
  });

  it('ignores a stale lone id and does nothing for the last exercise or inside one superset', () => {
    expect(linkWithNext(list('stale', null), 'e0', ids())).toEqual([
      { id: 'e0', supersetId: 'g1' },
      { id: 'e1', supersetId: 'g1' },
    ]);
    expect(linkWithNext(list(null, null), 'e1', ids())).toEqual([]);
    expect(linkWithNext(list('a', 'a'), 'e0', ids())).toEqual([]);
    expect(linkWithNext(list(null), 'missing', ids())).toEqual([]);
  });
});

describe('unlink', () => {
  it('dissolves a pair', () => {
    expect(unlink(list('a', 'a'), 'e0', ids())).toEqual([
      { id: 'e0', supersetId: null },
      { id: 'e1', supersetId: null },
    ]);
  });

  it('keeps the rest of a tri-set together when an end leaves', () => {
    const items = list('a', 'a', 'a');
    const changes = unlink(items, 'e2', ids());
    expect(changes).toEqual([{ id: 'e2', supersetId: null }]);
    expect(supersetBlocks(apply(items, changes)).map((b) => b.items.length)).toEqual([2, 1]);
  });

  it('splits a superset of 5 when the middle leaves, with a fresh id for the second half', () => {
    const items = list('a', 'a', 'a', 'a', 'a');
    const changes = unlink(items, 'e2', ids());
    const after = apply(items, changes);
    expect(after.map((x) => x.supersetId)).toEqual(['a', 'a', null, 'g1', 'g1']);
  });

  it('frees lone neighbours and ignores plain exercises', () => {
    expect(apply(list('a', 'a', 'a'), unlink(list('a', 'a', 'a'), 'e1', ids())).map((x) => x.supersetId)).toEqual([null, null, null]);
    expect(unlink(list(null, null), 'e0', ids())).toEqual([]);
  });
});

describe('rest inside supersets', () => {
  it('only the last exercise of a superset (or a plain one) starts rest', () => {
    const items = list('a', 'a', 'a', null);
    expect(['e0', 'e1', 'e2', 'e3'].map((id) => restAfterSet(items, id))).toEqual(['next_exercise', 'next_exercise', 'rest', 'rest']);
    expect(supersetPosition(items, 'e1')).toEqual({ supersetIndex: 0, position: 1, size: 3 });
    expect(supersetPosition(items, 'e3')).toBeNull();
  });
});
