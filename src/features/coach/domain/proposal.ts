/**
 * Routine proposals from the coach (FITGYMNESS_MASTER §5.7: important changes are proposals the
 * user accepts, edits or rejects). Pure. The server already validates proposals; the app checks
 * the shape again and only keeps exercises it knows, so nothing unexpected reaches the editor.
 */
import { clampTargetSets, isValidRestSeconds, normalizeRepRange, ROUTINE_NAME_MAX } from '@/features/routines/domain/routine';
import type { Routine, RoutineDraft } from '@/features/routines/domain/types';

export const PROPOSAL_EXERCISES_MAX = 12;
const NOTE_MAX = 500;

export interface CoachProposalExercise {
  exerciseId: string;
  sets: number;
  repMin: number | null;
  repMax: number | null;
  restSeconds: number | null;
  notes: string;
}

export interface CoachProposal {
  name: string;
  notes: string;
  exercises: CoachProposalExercise[];
  /** Reference (R1…) of the saved routine this proposal changes, as sent in the data summary. */
  replacesRoutine?: string;
}

/** The saved routine a proposal changes, resolved on the device when the reply arrives. */
export interface ProposalTarget {
  routineId: string;
  name: string;
}

const ROUTINE_REF = /^R(?:[1-9]|1[0-2])$/;

/** pending = not decided; edited = opened in the editor (saving it is the user's choice there). */
export type ProposalStatus = 'pending' | 'accepted' | 'edited' | 'rejected';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Parses a proposal from the server; `known` says which exercise ids exist in this app. */
export function parseProposal(raw: unknown, known: (exerciseId: string) => boolean): CoachProposal | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const name = str(b.name, ROUTINE_NAME_MAX);
  if (!name || !Array.isArray(b.exercises)) return null;
  const exercises: CoachProposalExercise[] = [];
  for (const item of b.exercises) {
    if (exercises.length >= PROPOSAL_EXERCISES_MAX) break;
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.exerciseId !== 'string' || !known(e.exerciseId)) continue;
    const { repMin, repMax } = normalizeRepRange(num(e.repMin), num(e.repMax));
    const rest = num(e.restSeconds);
    exercises.push({
      exerciseId: e.exerciseId,
      sets: clampTargetSets(num(e.sets) ?? 3),
      repMin,
      repMax,
      restSeconds: isValidRestSeconds(rest) ? rest : null,
      notes: str(e.notes, NOTE_MAX),
    });
  }
  if (!exercises.length) return null;
  const proposal: CoachProposal = { name, notes: str(b.notes, NOTE_MAX), exercises };
  if (typeof b.replacesRoutine === 'string' && ROUTINE_REF.test(b.replacesRoutine)) proposal.replacesRoutine = b.replacesRoutine;
  return proposal;
}

/** A new, unsaved routine built from the proposal (ids injected for testability). */
export function proposalToDraft(p: CoachProposal, newId: () => string): RoutineDraft {
  return {
    id: null,
    name: p.name,
    notes: p.notes,
    weekdays: 0,
    folder: '',
    exercises: p.exercises.map((e, position) => ({
      id: newId(),
      exerciseId: e.exerciseId,
      position,
      targetSets: e.sets,
      repMin: e.repMin,
      repMax: e.repMax,
      restSeconds: e.restSeconds,
      notes: e.notes,
      supersetId: null,
    })),
  };
}

/** Editable copy of a saved routine (used to undo applied changes). */
export function routineToDraft(r: Routine): RoutineDraft {
  return { id: r.id, name: r.name, notes: r.notes, weekdays: r.weekdays, folder: r.folder, exercises: r.exercises.map((e) => ({ ...e })) };
}

/**
 * The saved routine with the proposal applied: its name, planned days and folder stay; the
 * exercises become the proposed ones. Rows of the same exercise keep their ids (fewer changes to
 * sync); supersets are not kept because the coach does not propose them.
 */
export function proposalToRoutineUpdate(p: CoachProposal, current: Routine, newId: () => string): RoutineDraft {
  const free = [...current.exercises];
  return {
    id: current.id,
    name: current.name,
    notes: p.notes || current.notes,
    weekdays: current.weekdays,
    folder: current.folder,
    exercises: p.exercises.map((e, position) => {
      const i = free.findIndex((row) => row.exerciseId === e.exerciseId);
      const reuse = i >= 0 ? free.splice(i, 1)[0] : undefined;
      return { id: reuse?.id ?? newId(), exerciseId: e.exerciseId, position, targetSets: e.sets, repMin: e.repMin, repMax: e.repMax, restSeconds: e.restSeconds, notes: e.notes, supersetId: null };
    }),
  };
}

/** "3×8–12" / "3 series" style summary used for the coach's memory of the proposal. */
function exerciseSummary(e: CoachProposalExercise): string {
  const reps = e.repMin != null ? (e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}-${e.repMax}`) : null;
  return `${e.exerciseId} ${e.sets}${reps ? `x${reps}` : ' sets'}`;
}

/**
 * Text the coach gets back in later turns, so it remembers what it proposed and what the user
 * decided (the model never sees the card itself).
 */
export function proposalMemory(p: CoachProposal, status: ProposalStatus, target?: ProposalTarget): string {
  const decision = target
    ? { pending: 'not decided yet', accepted: 'user applied the changes', edited: 'user opened it to edit', rejected: 'user rejected the changes' }[status]
    : { pending: 'not decided yet', accepted: 'user accepted and saved it', edited: 'user opened it to edit', rejected: 'user rejected it' }[status];
  const what = target ? `Changes proposed to routine "${target.name}"` : `Routine proposed: "${p.name}"`;
  return `[${what} — ${p.exercises.map(exerciseSummary).join(', ')} — ${decision}]`;
}
