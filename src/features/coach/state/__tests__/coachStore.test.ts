import type { CoachOutcome } from '../../domain/response';
import { useCoachStore } from '../coachStore';

const mockSend = jest.fn<Promise<CoachOutcome>, [unknown, { messages: { role: string; text: string }[]; context: string }]>();
const mockConsent = jest.fn<Promise<void>, [unknown, boolean]>();

jest.mock('@/lib/kvStorage', () => ({
  syncKvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
}));
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) } },
}));
jest.mock('@/lib/id', () => {
  let n = 0;
  return { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
});
jest.mock('../../data/coachRemote', () => ({
  sendCoachMessage: (...args: [unknown, { messages: { role: string; text: string }[]; context: string }]) => mockSend(...args),
  recordAiConsent: (...args: [unknown, boolean]) => mockConsent(...args),
}));

describe('coachStore', () => {
  beforeEach(() => {
    mockSend.mockReset();
    mockConsent.mockReset();
    useCoachStore.setState({ messages: [], consentAt: '2026-12-18T10:00:00Z', ownerId: 'u1', error: null, sending: false, remaining: null, plan: null });
  });

  it('sends the turns and the context, then stores the reply', async () => {
    mockSend.mockResolvedValue({ ok: true, reply: 'Vamos', simulated: true, plan: 'free', remaining: { today: 4, month: 9 }, proposal: null });
    expect(await useCoachStore.getState().send(' hola ', 'es', 'ctx')).toBe(true);
    expect(mockSend.mock.calls[0]?.[1]).toMatchObject({ messages: [{ role: 'user', text: 'hola' }], context: 'ctx' });
    const s = useCoachStore.getState();
    expect(s.messages.map((m) => [m.role, m.text, !!m.simulated])).toEqual([
      ['user', 'hola', false],
      ['assistant', 'Vamos', true],
    ]);
    expect(s.remaining).toEqual({ today: 4, month: 9 });
  });

  it('keeps the message on failure and asks for consent again when the server has none', async () => {
    mockSend.mockResolvedValue({ ok: false, error: 'noConsent' });
    expect(await useCoachStore.getState().send('hola', 'es', '')).toBe(false);
    const s = useCoachStore.getState();
    expect(s.error).toBe('noConsent');
    expect(s.consentAt).toBeNull();
    expect(s.messages).toHaveLength(1);
  });

  it('stores a proposal as pending and records the decision', async () => {
    const proposal = { name: 'Pierna', notes: '', exercises: [{ exerciseId: 'back_squat', sets: 3, repMin: 8, repMax: 10, restSeconds: 120, notes: '' }] };
    mockSend.mockResolvedValue({ ok: true, reply: 'Toma', simulated: false, plan: 'free', remaining: null, proposal });
    await useCoachStore.getState().send('rutina', 'es', '');
    const reply = useCoachStore.getState().messages[1]!;
    expect(reply).toMatchObject({ proposal, proposalStatus: 'pending' });
    useCoachStore.getState().setProposalStatus(reply.id, 'accepted', 'routine-1');
    expect(useCoachStore.getState().messages[1]).toMatchObject({ proposalStatus: 'accepted', routineId: 'routine-1' });
    useCoachStore.getState().setProposalStatus(useCoachStore.getState().messages[0]!.id, 'rejected');
    expect(useCoachStore.getState().messages[0]?.proposalStatus).toBeUndefined();
  });

  it('does not send empty messages', async () => {
    expect(await useCoachStore.getState().send('   ', 'es', '')).toBe(false);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('records consent before enabling the coach and keeps it off when that fails', async () => {
    useCoachStore.setState({ consentAt: null });
    mockConsent.mockRejectedValueOnce(new Error('offline'));
    expect(await useCoachStore.getState().giveConsent()).toBe(false);
    expect(useCoachStore.getState().consentAt).toBeNull();
    mockConsent.mockResolvedValueOnce();
    expect(await useCoachStore.getState().giveConsent()).toBe(true);
    expect(mockConsent).toHaveBeenLastCalledWith(expect.anything(), true);
    expect(useCoachStore.getState().consentAt).not.toBeNull();
  });

  it('starts clean for another account on this device', () => {
    useCoachStore.setState({ messages: [{ id: 'x', role: 'user', text: 'a', createdAt: '' }] });
    useCoachStore.getState().bindUser('u1');
    expect(useCoachStore.getState().messages).toHaveLength(1);
    useCoachStore.getState().bindUser('u2');
    expect(useCoachStore.getState()).toMatchObject({ ownerId: 'u2', messages: [], consentAt: null });
  });
});
