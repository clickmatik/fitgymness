/**
 * Report moderation (founder decision 2026-12-20): admins review open reports and dismiss them,
 * hide the post or suspend the person from Friends. Pure TypeScript.
 */
import { readPayload, type ActivityKind, type ActivityPayload } from '@/features/social/domain/social';

export type ModerationAction = 'dismiss' | 'hide' | 'suspend';

export interface OpenReport {
  reportId: string;
  createdAt: string;
  reason: string;
  note: string;
  reporterHandle: string;
  reportedUserId: string;
  reportedHandle: string;
  reportedDisplayName: string;
  eventId: string | null;
  eventKind: ActivityKind | null;
  eventPayload: ActivityPayload | null;
  eventHidden: boolean;
  /** Different people who reported the same post / the same person. */
  eventReporters: number;
  userReporters: number;
  suspended: boolean;
}

/** Turns a server row into an OpenReport (defensive: it comes from the network). */
export function toOpenReport(r: Record<string, unknown>): OpenReport {
  const txt = (v: unknown) => (typeof v === 'string' ? v : '');
  const kind = typeof r.event_kind === 'string' ? (r.event_kind as ActivityKind) : null;
  return {
    reportId: txt(r.report_id),
    createdAt: txt(r.created_at),
    reason: txt(r.reason),
    note: txt(r.note),
    reporterHandle: txt(r.reporter_handle),
    reportedUserId: txt(r.reported_user_id),
    reportedHandle: txt(r.reported_handle),
    reportedDisplayName: txt(r.reported_display_name),
    eventId: typeof r.event_id === 'string' ? r.event_id : null,
    eventKind: kind,
    eventPayload: kind ? readPayload(kind, r.event_payload) : null,
    eventHidden: r.event_hidden === true,
    eventReporters: Number(r.event_reporters) || 0,
    userReporters: Number(r.user_reporters) || 0,
    suspended: r.suspended === true,
  };
}

/** Actions that make sense for a report: hiding needs a post; suspending an already suspended person does nothing. */
export function availableActions(r: Pick<OpenReport, 'eventId' | 'suspended'>): ModerationAction[] {
  const out: ModerationAction[] = ['dismiss'];
  if (r.eventId) out.push('hide');
  if (!r.suspended) out.push('suspend');
  return out;
}

/** Hours since the report: Apple expects reports to be acted on within 24 h. */
export function reportAgeHours(createdAt: string, now: Date): number {
  const ms = now.getTime() - Date.parse(createdAt);
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 3_600_000)) : 0;
}

export const REVIEW_DEADLINE_HOURS = 24;
