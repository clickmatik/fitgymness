/**
 * Friends push notifications (session 71): pure formatting + Expo push response handling.
 * Jest-tested; the Edge Function `push-notify` only does I/O. Who gets what is decided in SQL
 * (`push_plan`), which checks preferences, blocks, mutes and suspensions.
 * Lock-screen text carries only the friend's display name: never weights, workouts or health data.
 */

export type PushKind = 'friend_request' | 'friend_accepted' | 'support' | 'rivalry';
export interface PlannedPush {
  token: string;
  kind: PushKind;
  language: 'es' | 'en';
  actor_name: string;
}
export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  data: { kind: PushKind; url: string };
}

const TEXT: Record<'es' | 'en', Record<PushKind, { title: string; body: string }>> = {
  es: {
    friend_request: { title: 'Nueva solicitud de amistad', body: '{name} te ha enviado una solicitud de amistad.' },
    friend_accepted: { title: 'Solicitud aceptada', body: '{name} ha aceptado tu solicitud. Ya sois amigos.' },
    support: { title: '¡Ánimo!', body: '{name} te ha dado ánimo.' },
    rivalry: { title: 'Pique amistoso', body: '{name} te ha picado. Abre Amigos para verlo.' },
  },
  en: {
    friend_request: { title: 'New friend request', body: '{name} sent you a friend request.' },
    friend_accepted: { title: 'Request accepted', body: '{name} accepted your request. You are now friends.' },
    support: { title: 'Cheers!', body: '{name} cheered you on.' },
    rivalry: { title: 'Friendly rivalry', body: '{name} teased you. Open Friends to see it.' },
  },
};

const KINDS: readonly PushKind[] = ['friend_request', 'friend_accepted', 'support', 'rivalry'];

/** Builds Expo messages from push_plan rows, skipping anything malformed. */
export function buildMessages(rows: readonly Record<string, unknown>[]): ExpoMessage[] {
  const out: ExpoMessage[] = [];
  for (const r of rows) {
    const kind = r.kind as PushKind;
    if (typeof r.token !== 'string' || !KINDS.includes(kind)) continue;
    const lang = r.language === 'en' ? 'en' : 'es';
    const name = typeof r.actor_name === 'string' && r.actor_name.trim() ? r.actor_name.trim().slice(0, 40) : lang === 'es' ? 'Un amigo' : 'A friend';
    const t = TEXT[lang][kind];
    out.push({ to: r.token, title: t.title, body: t.body.replace('{name}', name), sound: 'default', data: { kind, url: '/social' } });
  }
  return out;
}

/** Splits into Expo's maximum batch size (100 messages per request). */
export function chunk<T>(items: readonly T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Tokens Expo reports as no longer valid (to delete), from a send response and its batch. */
export function deadTokens(batch: readonly ExpoMessage[], response: unknown): string[] {
  const data = (response as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const dead: string[] = [];
  data.forEach((ticket, i) => {
    const t = ticket as { status?: string; details?: { error?: string } };
    if (t?.status === 'error' && t.details?.error === 'DeviceNotRegistered' && batch[i]) dead.push(batch[i].to);
  });
  return dead;
}

/** Webhook tables this function handles. */
export function isPushTable(table: unknown): table is 'friendships' | 'supports' | 'rivalry_events' {
  return table === 'friendships' || table === 'supports' || table === 'rivalry_events';
}
