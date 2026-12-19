import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError, type SupabaseClient } from '@supabase/supabase-js';

import { getExercise } from '@/features/exercises/domain/catalog';

import { coachOutcome, type CoachOutcome } from '../domain/response';

const known = (id: string) => !!getExercise(id);

/** Version of the (draft) AI consent text shown on the Coach screen. Pending legal review. */
export const AI_CONSENT_VERSION = 'draft-2026-12';

type Client = Pick<SupabaseClient, 'from' | 'functions'>;

export interface CoachPayload {
  requestId: string;
  locale: 'es' | 'en';
  messages: { role: 'user' | 'assistant'; text: string }[];
  context: string;
}

/** Sends one message to the coach-chat Edge Function. Never throws. */
export async function sendCoachMessage(client: Client, payload: CoachPayload): Promise<CoachOutcome> {
  try {
    const { data, error } = await client.functions.invoke('coach-chat', { body: payload });
    if (!error) return coachOutcome(200, data, known);
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      return coachOutcome(res.status, body, known);
    }
    if (error instanceof FunctionsRelayError) return { ok: false, error: 'unavailable' };
    if (error instanceof FunctionsFetchError) return { ok: false, error: 'offline' };
    return { ok: false, error: 'unavailable' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

/** Audit-trail entry for giving or withdrawing the AI processing consent ('ai_processing'). */
export async function recordAiConsent(client: Pick<SupabaseClient, 'from'>, granted: boolean): Promise<void> {
  const { error } = await client.from('consents').insert({ consent_type: 'ai_processing', granted, document_version: AI_CONSENT_VERSION });
  if (error) throw new Error(`consents: ${error.code ?? 'error'}`);
}
