/**
 * Coach conversation rules. Pure. The conversation is stored on this device only; each request
 * sends the most recent turns (the server rejects more than COACH_MAX_TURNS or longer texts).
 */

import type { RoutineDraft } from '@/features/routines/domain/types';

import { proposalMemory, type CoachProposal, type ProposalStatus, type ProposalTarget } from './proposal';

/** Mirrors COACH_LIMITS in supabase/functions/_shared/coach.ts. */
export const COACH_MAX_TURNS = 20;
export const COACH_MAX_MESSAGE_CHARS = 2000;
/** Messages kept on the device; older ones are dropped. */
export const COACH_MAX_STORED = 100;

export type CoachRole = 'user' | 'assistant';

export interface CoachMessage {
  id: string;
  role: CoachRole;
  text: string;
  createdAt: string;
  /** True for development replies made without a real AI (no provider key on the server). */
  simulated?: boolean;
  /** A routine the coach proposed with this reply, and what the user did with it. */
  proposal?: CoachProposal;
  proposalStatus?: ProposalStatus;
  /** Routine created (or changed) when the user accepted the proposal. */
  routineId?: string;
  /** Saved routine the proposal changes (null/absent = a new routine). */
  target?: ProposalTarget;
  /** The routine as it was before the changes were applied, to undo them. */
  previousRoutine?: RoutineDraft;
}

export type DraftError = 'empty' | 'tooLong';

export function validateDraft(text: string): DraftError | null {
  const t = text.trim();
  if (!t) return 'empty';
  if (t.length > COACH_MAX_MESSAGE_CHARS) return 'tooLong';
  return null;
}

/**
 * The turns to send: the stored conversation plus the new user text, keeping only the latest
 * turns so that they alternate user / assistant, start with the user and end with the new text.
 * Simulated replies are never sent back as if a real coach had said them.
 */
export function turnsForRequest(history: readonly CoachMessage[], newText: string): { role: CoachRole; text: string }[] {
  const turns: { role: CoachRole; text: string }[] = [];
  for (const m of history) {
    if (m.simulated) continue;
    const memory = m.role === 'assistant' && m.proposal ? `\n${proposalMemory(m.proposal, m.proposalStatus ?? 'pending', m.target)}` : '';
    const text = `${m.text.trim()}${memory}`.trim().slice(0, COACH_MAX_MESSAGE_CHARS);
    if (!text) continue;
    const last = turns[turns.length - 1];
    // Two user messages in a row (an earlier send failed): keep the latest only.
    if (last && last.role === m.role) turns[turns.length - 1] = { role: m.role, text };
    else turns.push({ role: m.role, text });
  }
  if (turns[turns.length - 1]?.role === 'user') turns.pop();
  turns.push({ role: 'user', text: newText.trim() });
  let out = turns.slice(-COACH_MAX_TURNS);
  while (out.length && out[0]?.role !== 'user') out = out.slice(1);
  return out;
}

/** Appends and trims to COACH_MAX_STORED (oldest dropped first). */
export function appendMessages(history: readonly CoachMessage[], ...added: CoachMessage[]): CoachMessage[] {
  const all = [...history, ...added];
  return all.length > COACH_MAX_STORED ? all.slice(all.length - COACH_MAX_STORED) : all;
}
