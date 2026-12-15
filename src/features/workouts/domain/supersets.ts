/**
 * Supersets: exercises done back to back, resting only after the last one.
 * A superset is a run of ADJACENT exercises (by position) sharing the same
 * non-null supersetId. A group id left on a single exercise (after a move,
 * a removal, or a routine built from a partial workout) is just a plain
 * exercise, so the stored data can never describe an impossible superset.
 */

export interface SupersetMember {
  id: string;
  supersetId: string | null;
}

export interface ExerciseBlock<T extends SupersetMember> {
  /** null for a plain exercise. */
  supersetId: string | null;
  /** 0-based index among the supersets of the list (for the "A", "B"… label); null for plain exercises. */
  supersetIndex: number | null;
  items: T[];
}

export interface SupersetChange {
  id: string;
  supersetId: string | null;
}

/** Groups an ordered list into plain exercises and supersets (runs of ≥2). */
export function supersetBlocks<T extends SupersetMember>(items: readonly T[]): ExerciseBlock<T>[] {
  const runs: T[][] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    const prev = last?.[last.length - 1];
    if (last && prev && item.supersetId != null && prev.supersetId === item.supersetId) last.push(item);
    else runs.push([item]);
  }
  let index = 0;
  return runs.map((run) =>
    run.length >= 2
      ? { supersetId: run[0]?.supersetId ?? null, supersetIndex: index++, items: run }
      : { supersetId: null, supersetIndex: null, items: run },
  );
}

/** Where an exercise sits in its superset, or null if it is a plain exercise. */
export function supersetPosition(
  items: readonly SupersetMember[],
  id: string,
): { supersetIndex: number; position: number; size: number } | null {
  for (const block of supersetBlocks(items)) {
    const position = block.items.findIndex((i) => i.id === id);
    if (position >= 0) {
      return block.supersetIndex == null ? null : { supersetIndex: block.supersetIndex, position, size: block.items.length };
    }
  }
  return null;
}

/** Label for the n-th superset: A, B, … Z, then A2, B2… */
export function supersetLabel(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  const round = Math.floor(index / 26);
  return round === 0 ? letter : `${letter}${round + 1}`;
}

/**
 * Joins the exercise with the next one. If either is already in a superset the
 * two supersets merge (e.g. a tri-set); otherwise a new group id is used.
 * Returns only the rows whose group changes; [] if there is no next exercise.
 */
export function linkWithNext(items: readonly SupersetMember[], id: string, newGroupId: () => string): SupersetChange[] {
  const i = items.findIndex((x) => x.id === id);
  const next = items[i + 1];
  if (i < 0 || !next) return [];
  const blocks = supersetBlocks(items);
  const blockOf = (memberId: string) => blocks.find((b) => b.items.some((x) => x.id === memberId));
  const mine = blockOf(id);
  const theirs = blockOf(next.id);
  if (!mine || !theirs) return [];
  if (mine === theirs) return [];
  const target = mine.supersetId ?? theirs.supersetId ?? newGroupId();
  return [...mine.items, ...theirs.items].filter((x) => x.supersetId !== target).map((x) => ({ id: x.id, supersetId: target }));
}

/**
 * Takes the exercise out of its superset. Removing it from the middle splits
 * the superset in two: the part after it gets a new group id so it does not
 * silently re-join the part before it if exercises are later reordered.
 */
export function unlink(items: readonly SupersetMember[], id: string, newGroupId: () => string): SupersetChange[] {
  const block = supersetBlocks(items).find((b) => b.items.some((x) => x.id === id));
  if (!block || block.supersetId == null) return [];
  const at = block.items.findIndex((x) => x.id === id);
  const before = block.items.slice(0, at);
  const after = block.items.slice(at + 1);
  const changes: SupersetChange[] = [{ id, supersetId: null }];
  // A lone neighbour left behind becomes a plain exercise.
  if (before.length === 1 && before[0]) changes.push({ id: before[0].id, supersetId: null });
  if (after.length === 1 && after[0]) changes.push({ id: after[0].id, supersetId: null });
  else if (after.length >= 2 && before.length >= 2) {
    const fresh = newGroupId();
    for (const x of after) changes.push({ id: x.id, supersetId: fresh });
  }
  return changes;
}

/**
 * After completing a set: rest, or go straight to the next exercise of the
 * superset. Only the last exercise of a superset (or a plain one) starts rest.
 */
export function restAfterSet(items: readonly SupersetMember[], id: string): 'rest' | 'next_exercise' {
  const pos = supersetPosition(items, id);
  return pos && pos.position < pos.size - 1 ? 'next_exercise' : 'rest';
}
