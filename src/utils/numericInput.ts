/**
 * Shared utilities for editable whole-number inputs across TravelMind AI.
 *
 * Prevents common controlled <input type="number"> bugs:
 * - Never forces empty string "" back to default/min while the user is typing
 * - Strips invalid non-digit characters (letters, signs, decimals, scientific 'e')
 * - Collapses accidental leading zeros (e.g. "02" -> "2", "00" -> "0")
 * - Commits defaults and min/max clamping safely on blur or form submission
 */

export function sanitizeWholeNumberText(raw: string, maxDigits = 9): string {
  const digitsOnly = String(raw ?? '').replace(/\D+/g, '');
  if (!digitsOnly) return '';
  const collapsed = digitsOnly.replace(/^0+(?=\d)/, '');
  return collapsed.slice(0, maxDigits);
}

export function parseWholeNumberOrNull(raw: string, maxDigits = 9): number | null {
  const sanitized = sanitizeWholeNumberText(raw, maxDigits);
  if (!sanitized) return null;
  const parsed = Number.parseInt(sanitized, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

export interface CommitWholeNumberOptions {
  min: number;
  max: number;
  fallback: number;
  allowEmpty?: boolean;
  maxDigits?: number;
}

export function commitWholeNumberText(
  raw: string,
  options: CommitWholeNumberOptions
): { text: string; value: number | null } {
  const { min, max, fallback, allowEmpty = false, maxDigits = 9 } = options;
  const parsed = parseWholeNumberOrNull(raw, maxDigits);
  if (parsed === null) {
    if (allowEmpty) {
      return { text: '', value: null };
    }
    const safeFallback = Math.min(max, Math.max(min, fallback));
    return { text: String(safeFallback), value: safeFallback };
  }
  const clamped = Math.min(max, Math.max(min, parsed));
  return { text: String(clamped), value: clamped };
}

export const MIN_TOTAL_BUDGET = 50;
export const MAX_TOTAL_BUDGET = 100_000_000;
export const DEFAULT_TOTAL_BUDGET = 2400;

export function validateBudgetTextInput(budgetText: string): string | null {
  const parsed = parseWholeNumberOrNull(budgetText, 9);
  if (parsed === null) {
    return null;
  }
  if (parsed < MIN_TOTAL_BUDGET) {
    return `Minimum budget is ${MIN_TOTAL_BUDGET}.`;
  }
  if (parsed > MAX_TOTAL_BUDGET) {
    return `Maximum budget is ${MAX_TOTAL_BUDGET.toLocaleString()}.`;
  }
  return null;
}
