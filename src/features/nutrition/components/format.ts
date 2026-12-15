/** Locale-aware number with at most one decimal ("233,4" in Spanish). */
export function formatAmount(value: number, language: string, maxDecimals = 1): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: maxDecimals }).format(value);
}
