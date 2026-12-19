/**
 * Progress photos (FITGYMNESS_MASTER §5.8): private by default, on this device only.
 * Pure TS. No scores, no body-fat guesses, no judgement: just your photos by date.
 */
import { daysUntil } from '@/features/nutrition/domain/pantry';

export const PHOTO_POSES = ['front', 'side', 'back', 'other'] as const;
export type PhotoPose = (typeof PHOTO_POSES)[number];
export const PHOTO_NOTE_MAX = 200;
export const PHOTOS_MAX = 500;

export const isPhotoPose = (v: unknown): v is PhotoPose => PHOTO_POSES.includes(v as PhotoPose);

export interface ProgressPhoto {
  id: string;
  /** Local date (YYYY-MM-DD). */
  takenOn: string;
  pose: PhotoPose;
  fileName: string;
  note: string | null;
  createdAt: string;
}

/** Trimmed note (blank → null), or an error when too long. */
export function cleanPhotoNote(raw: string): { ok: true; note: string | null } | { ok: false } {
  const note = raw.trim();
  if (note.length > PHOTO_NOTE_MAX) return { ok: false };
  return { ok: true, note: note || null };
}

/** Photos grouped by date, newest date first; inside a day in pose order. */
export function photosByDate(photos: readonly ProgressPhoto[]): { date: string; photos: ProgressPhoto[] }[] {
  const map = new Map<string, ProgressPhoto[]>();
  for (const p of photos) {
    const list = map.get(p.takenOn);
    if (list) list.push(p);
    else map.set(p.takenOn, [p]);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([date, list]) => ({ date, photos: [...list].sort((a, b) => PHOTO_POSES.indexOf(a.pose) - PHOTO_POSES.indexOf(b.pose) || a.createdAt.localeCompare(b.createdAt)) }));
}

/** Two photos to compare, oldest on the left, and the days between them. */
export function comparePair(a: ProgressPhoto, b: ProgressPhoto): { before: ProgressPhoto; after: ProgressPhoto; days: number } {
  const [before, after] = a.takenOn < b.takenOn || (a.takenOn === b.takenOn && a.createdAt <= b.createdAt) ? [a, b] : [b, a];
  return { before, after, days: daysUntil(before.takenOn, after.takenOn) };
}

/** Toggles a photo in a selection of at most two (a third replaces the oldest pick). */
export function toggleSelection(selected: readonly string[], id: string): string[] {
  if (selected.includes(id)) return selected.filter((s) => s !== id);
  return [...selected, id].slice(-2);
}
