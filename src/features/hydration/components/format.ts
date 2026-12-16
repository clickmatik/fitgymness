import { litres } from '../domain/hydration';

/** "1,25 L" (es) / "1.25 L" (en). */
export function formatLitres(ml: number, language: string): string {
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(litres(ml))} L`;
}

/** "250 ml". */
export function formatMl(ml: number, language: string): string {
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(ml)} ml`;
}
