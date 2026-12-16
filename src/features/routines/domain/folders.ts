/**
 * Routine folders. A folder is just a name stored on each routine ('' = no folder),
 * so it syncs with the routine and needs no separate table. Pure.
 */

export const FOLDER_NAME_MAX = 40;

/** Trims, collapses inner whitespace and caps the length. '' = no folder. */
export function normalizeFolderName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, FOLDER_NAME_MAX).trim();
}

/** Same folder regardless of case or accents ("pierna" and "Piérna" are one folder). */
export function folderKey(name: string): string {
  return normalizeFolderName(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase();
}

/** Distinct folder names in use, alphabetical (first spelling seen wins). */
export function folderNames(routines: { folder: string }[], locale?: string): string[] {
  const byKey = new Map<string, string>();
  for (const r of routines) {
    const name = normalizeFolderName(r.folder);
    if (name && !byKey.has(folderKey(name))) byKey.set(folderKey(name), name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, locale, { sensitivity: 'base' }));
}

/** An existing folder's spelling when the typed name matches one, so "pierna" files into "Pierna". */
export function resolveFolderName(typed: string, existing: string[]): string {
  const name = normalizeFolderName(typed);
  if (!name) return '';
  return existing.find((f) => folderKey(f) === folderKey(name)) ?? name;
}

export interface FolderGroup<T> {
  /** '' = routines without a folder (listed last). */
  folder: string;
  routines: T[];
}

/** Routines grouped by folder (alphabetical), keeping the given order inside each group; unfiled last. */
export function groupByFolder<T extends { folder: string }>(routines: T[], locale?: string): FolderGroup<T>[] {
  const names = folderNames(routines, locale);
  const groups: FolderGroup<T>[] = names.map((folder) => ({ folder, routines: [] }));
  const index = new Map(names.map((n, i) => [folderKey(n), i]));
  const unfiled: T[] = [];
  for (const r of routines) {
    const name = normalizeFolderName(r.folder);
    const i = name ? index.get(folderKey(name)) : undefined;
    if (i == null) unfiled.push(r);
    else groups[i]?.routines.push(r);
  }
  if (unfiled.length > 0) groups.push({ folder: '', routines: unfiled });
  return groups;
}
