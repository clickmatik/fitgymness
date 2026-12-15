/**
 * Spreadsheet (CSV) exports derived from the JSON export document. Pure.
 *
 * Format follows the user's spreadsheet conventions: Spanish Excel expects ';'
 * between columns and a decimal comma; English uses ',' and a decimal point.
 * Files start with a UTF-8 BOM so accents open correctly in Excel.
 */
import type { FitgymnessExport } from './exportData';

export interface CsvFormat {
  separator: ',' | ';';
  decimal: '.' | ',';
}

/** Spanish (and other decimal-comma languages we support) → ';' and ','. */
export function csvFormatFor(language: string): CsvFormat {
  return language.toLowerCase().startsWith('es') ? { separator: ';', decimal: ',' } : { separator: ',', decimal: '.' };
}

export type CsvCell = string | number | boolean | null;

/**
 * Text cells that start with = + - @ (or tab/CR) are prefixed with ' so a
 * spreadsheet never runs them as formulas (CSV injection). Food names can come
 * from Open Food Facts, so this matters.
 */
function safeText(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function formatCell(cell: CsvCell, fmt: CsvFormat, yes: string, no: string): string {
  if (cell == null) return '';
  let out: string;
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    // Up to 2 decimals, no float noise, no thousands separator.
    out = String(Math.round(cell * 100) / 100);
    if (fmt.decimal === ',') out = out.replace('.', ',');
  } else if (typeof cell === 'boolean') {
    out = cell ? yes : no;
  } else {
    out = safeText(cell);
  }
  return /["\n\r]/.test(out) || out.includes(fmt.separator) ? `"${out.replace(/"/g, '""')}"` : out;
}

export interface CsvLabels {
  yes: string;
  no: string;
}

/** Header + rows → CSV text with BOM and CRLF line ends (RFC 4180). */
export function toCsv(header: readonly string[], rows: readonly (readonly CsvCell[])[], fmt: CsvFormat, labels: CsvLabels): string {
  const line = (cells: readonly CsvCell[]) => cells.map((c) => formatCell(c, fmt, labels.yes, labels.no)).join(fmt.separator);
  return `﻿${[line(header), ...rows.map(line)].join('\r\n')}\r\n`;
}

export const SET_COLUMNS = [
  'date',
  'startedAt',
  'workout',
  'exercise',
  'exerciseId',
  'setNumber',
  'setType',
  'weightKg',
  'reps',
  'durationSeconds',
  'distanceMeters',
  'rir',
  'rpe',
  'side',
  'completed',
] as const;

export const DIARY_COLUMNS = ['date', 'meal', 'food', 'amountG', 'kcal', 'proteinG', 'carbsG', 'fatG', 'source', 'openFoodFactsCode', 'ciqualCode'] as const;

export interface CsvTranslations extends CsvLabels {
  /** Column titles in the user's language. */
  setHeader: Record<(typeof SET_COLUMNS)[number], string>;
  diaryHeader: Record<(typeof DIARY_COLUMNS)[number], string>;
  setType: (type: string) => string;
  /** Left/right in the user's language. */
  side: (side: string) => string;
  meal: (meal: string) => string;
  source: (source: string) => string;
  /** Local calendar date (YYYY-MM-DD) of an ISO timestamp. */
  localDate: (iso: string) => string;
}

export interface CsvResult {
  text: string;
  rows: number;
}

/** One row per set, oldest workout first; discarded workouts are left out. */
export function workoutSetsCsv(data: FitgymnessExport, fmt: CsvFormat, tr: CsvTranslations): CsvResult {
  const rows: CsvCell[][] = [];
  for (const w of data.workouts) {
    if (w.status === 'discarded') continue;
    for (const e of w.exercises) {
      for (const s of e.sets) {
        rows.push([
          tr.localDate(w.startedAt),
          w.startedAt,
          w.name,
          e.exerciseName ?? e.exerciseId,
          e.exerciseId,
          s.position + 1,
          tr.setType(s.type),
          s.weightKg,
          s.reps,
          s.durationSeconds,
          s.distanceMeters,
          s.rir,
          s.rpe,
          s.side == null ? null : tr.side(s.side),
          s.completed,
        ]);
      }
    }
  }
  return { text: toCsv(SET_COLUMNS.map((c) => tr.setHeader[c]), rows, fmt, tr), rows: rows.length };
}

/** One row per diary food, by date then time added. Unknown values stay empty, never 0. */
export function diaryCsv(data: FitgymnessExport, fmt: CsvFormat, tr: CsvTranslations): CsvResult {
  const rows: CsvCell[][] = data.nutritionDiary.map((d) => [
    d.date,
    tr.meal(d.meal),
    d.name,
    d.amountG,
    d.kcal,
    d.proteinG,
    d.carbsG,
    d.fatG,
    tr.source(d.source),
    d.openFoodFactsCode,
    d.ciqualCode,
  ]);
  return { text: toCsv(DIARY_COLUMNS.map((c) => tr.diaryHeader[c]), rows, fmt, tr), rows: rows.length };
}

export type ExportKind = 'json' | 'workoutsCsv' | 'diaryCsv';

/** `fitgymness-<kind>-YYYY-MM-DD.<ext>` using the device's local date. */
export function exportFileNameFor(kind: ExportKind, date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (kind === 'workoutsCsv') return `fitgymness-workouts-${day}.csv`;
  if (kind === 'diaryCsv') return `fitgymness-diary-${day}.csv`;
  return `fitgymness-export-${day}.json`;
}
