/**
 * Routine share codes: "FGR1." + base64url(UTF-8 JSON). Shared as plain text (messaging
 * apps, notes…), no server involved. Imports are untrusted input: size-capped, parsed
 * defensively and clamped to the same limits as the editor.
 */
import { base64UrlDecode, base64UrlEncode } from '@/lib/base64url';
import { utf8Decode, utf8Encode } from '@/lib/encryptedStorage';

import { clampTargetSets, normalizeRepRange, REST_OPTIONS, ROUTINE_NAME_MAX } from './routine';
import type { Routine, RoutineDraft, RoutineExercise } from './types';

export const SHARE_PREFIX = 'FGR1.';
export const SHARE_CODE_MAX = 16_000;
export const SHARE_EXERCISES_MAX = 60;
const NOTE_MAX = 500;
const CODE_PATTERN = /FGR1\.([A-Za-z0-9_-]+)/;

interface SharedExercise {
  x: string;
  s: number;
  r?: [number | null, number | null];
  t?: number;
  g?: number;
  o?: string;
}
interface SharedRoutine {
  n: string;
  e: SharedExercise[];
}

/**
 * Encodes a routine. Only exercises for which `shareable` is true are included (the user's
 * own custom exercises cannot be resolved on another device); `excluded` counts the rest.
 */
export function encodeShareCode(routine: Pick<Routine, 'name' | 'exercises'>, shareable: (exerciseId: string) => boolean): { code: string; excluded: number } {
  const groups = new Map<string, number>();
  const kept = routine.exercises.filter((e) => shareable(e.exerciseId)).slice(0, SHARE_EXERCISES_MAX);
  const payload: SharedRoutine = {
    n: routine.name.slice(0, ROUTINE_NAME_MAX),
    e: kept.map((e) => {
      const item: SharedExercise = { x: e.exerciseId, s: e.targetSets };
      if (e.repMin != null || e.repMax != null) item.r = [e.repMin, e.repMax];
      if (e.restSeconds != null) item.t = e.restSeconds;
      if (e.supersetId) {
        if (!groups.has(e.supersetId)) groups.set(e.supersetId, groups.size + 1);
        item.g = groups.get(e.supersetId);
      }
      if (e.notes.trim()) item.o = e.notes.slice(0, NOTE_MAX);
      return item;
    }),
  };
  return { code: SHARE_PREFIX + base64UrlEncode(utf8Encode(JSON.stringify(payload))), excluded: routine.exercises.length - kept.length };
}

export type ShareDecodeError = 'notFound' | 'invalid' | 'empty';
export type ShareDecodeResult = { ok: true; draft: RoutineDraft; skipped: number } | { ok: false; error: ShareDecodeError };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const cleanText = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
        .trim()
        .slice(0, max)
    : '';

/** Finds a code anywhere in pasted text and turns it into a new routine draft. */
export function decodeShareCode(text: string, opts: { isKnownExercise: (id: string) => boolean; newId: () => string; fallbackName: string }): ShareDecodeResult {
  const match = CODE_PATTERN.exec(text.slice(0, SHARE_CODE_MAX + 200));
  if (!match) return { ok: false, error: 'notFound' };
  const body = match[1] as string;
  if (body.length > SHARE_CODE_MAX) return { ok: false, error: 'invalid' };
  let parsed: unknown;
  try {
    const bytes = base64UrlDecode(body);
    if (!bytes) return { ok: false, error: 'invalid' };
    parsed = JSON.parse(utf8Decode(bytes));
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as SharedRoutine).e)) return { ok: false, error: 'invalid' };
  const raw = parsed as { n?: unknown; e: unknown[] };

  const groups = new Map<number, string>();
  const exercises: RoutineExercise[] = [];
  let skipped = 0;
  for (const item of raw.e.slice(0, SHARE_EXERCISES_MAX)) {
    const e = item as Partial<Record<keyof SharedExercise, unknown>> | null;
    if (!e || typeof e !== 'object' || typeof e.x !== 'string' || e.x.length > 80 || !opts.isKnownExercise(e.x)) {
      skipped++;
      continue;
    }
    const r = Array.isArray(e.r) ? e.r : [];
    const reps = normalizeRepRange(isInt(r[0]) ? r[0] : null, isInt(r[1]) ? r[1] : null);
    let supersetId: string | null = null;
    if (isInt(e.g) && e.g > 0) {
      if (!groups.has(e.g)) groups.set(e.g, opts.newId());
      supersetId = groups.get(e.g) as string;
    }
    exercises.push({
      id: opts.newId(),
      exerciseId: e.x,
      position: exercises.length,
      targetSets: clampTargetSets(isInt(e.s) ? e.s : 3),
      repMin: reps.repMin,
      repMax: reps.repMax,
      restSeconds: isInt(e.t) && (REST_OPTIONS as readonly number[]).includes(e.t) ? e.t : null,
      notes: cleanText(e.o, NOTE_MAX),
      supersetId,
    });
  }
  skipped += Math.max(0, raw.e.length - SHARE_EXERCISES_MAX);
  // A superset needs at least two adjacent members; anything else is a plain exercise.
  const fixed = exercises.map((ex, i) => {
    if (!ex.supersetId) return ex;
    const linked = exercises[i - 1]?.supersetId === ex.supersetId || exercises[i + 1]?.supersetId === ex.supersetId;
    return linked ? ex : { ...ex, supersetId: null };
  });
  if (fixed.length === 0) return { ok: false, error: 'empty' };
  return {
    ok: true,
    draft: { id: null, name: cleanText(raw.n, ROUTINE_NAME_MAX) || opts.fallbackName, notes: '', weekdays: 0, folder: '', exercises: fixed },
    skipped,
  };
}
