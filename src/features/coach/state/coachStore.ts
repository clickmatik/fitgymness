import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { newId } from '@/lib/id';
import { syncKvStorage } from '@/lib/kvStorage';
import { supabase } from '@/lib/supabase';

import { recordAiConsent, sendCoachMessage } from '../data/coachRemote';
import { appendMessages, turnsForRequest, validateDraft, type CoachMessage } from '../domain/conversation';
import type { RoutineDraft } from '@/features/routines/domain/types';

import type { ProposalStatus, ProposalTarget } from '../domain/proposal';
import type { CoachErrorKind, CoachPlanName, CoachRemaining } from '../domain/response';

interface CoachState {
  /** Conversation, oldest first. Stored on this device only (never synced). */
  messages: CoachMessage[];
  /** When the user agreed to AI processing on this device (recorded on the server too); null = not given. */
  consentAt: string | null;
  /** Whether the summary of the user's data goes with each message (default on, switchable). */
  shareData: boolean;
  remaining: CoachRemaining | null;
  plan: CoachPlanName | null;
  /** Account the stored conversation and consent belong to. */
  ownerId: string | null;
  /** Transient (not persisted). */
  sending: boolean;
  error: CoachErrorKind | null;
  consentBusy: boolean;
  consentError: boolean;
  setShareData: (on: boolean) => void;
  /** Called with the signed-in user: another account on this device starts with a clean slate. */
  bindUser: (userId: string) => void;
  giveConsent: () => Promise<boolean>;
  withdrawConsent: () => Promise<boolean>;
  /**
   * Sends a message. `context` is the data summary ('' when not shared); `routineRefs` maps the
   * references in it (R1…) to the routines they stand for. Returns true when a reply arrived.
   */
  send: (text: string, locale: 'es' | 'en', context: string, routineRefs?: Readonly<Record<string, ProposalTarget>>) => Promise<boolean>;
  /** Records what the user did with a proposal (routineId when accepted; previousRoutine to undo applied changes). */
  setProposalStatus: (messageId: string, status: ProposalStatus, extra?: { routineId?: string; previousRoutine?: RoutineDraft | null }) => void;
  clearConversation: () => void;
  dismissError: () => void;
}

export const useCoachStore = create<CoachState>()(
  persist(
    (set, get) => ({
      messages: [],
      consentAt: null,
      shareData: true,
      remaining: null,
      plan: null,
      ownerId: null,
      sending: false,
      error: null,
      consentBusy: false,
      consentError: false,
      setShareData: (shareData) => set({ shareData }),
      bindUser: (userId) => {
        if (get().ownerId === userId) return;
        set({ ownerId: userId, messages: [], consentAt: null, remaining: null, plan: null, error: null });
      },
      giveConsent: async () => {
        if (!supabase) return false;
        set({ consentBusy: true, consentError: false });
        try {
          await recordAiConsent(supabase, true);
          set({ consentAt: new Date().toISOString(), consentBusy: false, error: null });
          return true;
        } catch {
          set({ consentBusy: false, consentError: true });
          return false;
        }
      },
      withdrawConsent: async () => {
        if (!supabase) return false;
        set({ consentBusy: true, consentError: false });
        try {
          await recordAiConsent(supabase, false);
          set({ consentAt: null, consentBusy: false });
          return true;
        } catch {
          set({ consentBusy: false, consentError: true });
          return false;
        }
      },
      send: async (text, locale, context, routineRefs = {}) => {
        if (get().sending || validateDraft(text)) return false;
        if (!supabase) {
          set({ error: 'notConfigured' });
          return false;
        }
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          set({ error: 'signedOut' });
          return false;
        }
        const userMessage: CoachMessage = { id: newId(), role: 'user', text: text.trim(), createdAt: new Date().toISOString() };
        const turns = turnsForRequest(get().messages, userMessage.text);
        set((s) => ({ messages: appendMessages(s.messages, userMessage), sending: true, error: null }));
        const outcome = await sendCoachMessage(supabase, { requestId: newId(), locale, messages: turns, context });
        if (outcome.ok) {
          const reply: CoachMessage = { id: newId(), role: 'assistant', text: outcome.reply, createdAt: new Date().toISOString(), simulated: outcome.simulated || undefined };
          if (outcome.proposal) {
            const { replacesRoutine, ...proposal } = outcome.proposal;
            // A reference we did not send (or no data shared) becomes a new routine instead.
            const target = replacesRoutine ? routineRefs[replacesRoutine] : undefined;
            reply.proposal = proposal;
            reply.proposalStatus = 'pending';
            if (target) reply.target = target;
          }
          set((s) => ({ messages: appendMessages(s.messages, reply), sending: false, remaining: outcome.remaining, plan: outcome.plan }));
          return true;
        }
        set((s) => ({
          sending: false,
          error: outcome.error,
          remaining: outcome.remaining ?? s.remaining,
          plan: outcome.plan ?? s.plan,
          // The server has no consent on record (e.g. withdrawn on another device): ask again.
          consentAt: outcome.error === 'noConsent' ? null : s.consentAt,
        }));
        return false;
      },
      setProposalStatus: (messageId, status, extra = {}) =>
        set((s) => ({
          messages: s.messages.map((m) => {
            if (m.id !== messageId || !m.proposal) return m;
            const next: CoachMessage = { ...m, proposalStatus: status, routineId: extra.routineId ?? m.routineId };
            if (extra.previousRoutine === null) delete next.previousRoutine;
            else if (extra.previousRoutine) next.previousRoutine = extra.previousRoutine;
            return next;
          }),
        })),
      clearConversation: () => set({ messages: [], error: null }),
      dismissError: () => set({ error: null }),
    }),
    {
      name: 'fitgymness.coach',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
      partialize: (s) => ({ ownerId: s.ownerId, messages: s.messages, consentAt: s.consentAt, shareData: s.shareData, remaining: s.remaining, plan: s.plan }),
    },
  ),
);
