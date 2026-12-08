import {
  commitWholeNumberText as commitWholeNumberBase,
  parseWholeNumberOrNull,
  sanitizeWholeNumberText,
} from './numericInput.ts';

export const MIN_ADULTS = 1;
export const MAX_ADULTS = 20;
export const MIN_CHILDREN = 0;
export const MAX_CHILDREN = 15;
export const MAX_TOTAL_TRAVELLERS = 30;

export const DEFAULT_ADULTS_COUNT = 1;
export const DEFAULT_CHILDREN_COUNT = 0;

export { sanitizeWholeNumberText, parseWholeNumberOrNull };

export function commitWholeNumberText(
  raw: string,
  min: number,
  max: number,
  fallback: number
): { text: string; value: number } {
  const committed = commitWholeNumberBase(raw, { min, max, fallback, allowEmpty: false, maxDigits: 3 });
  return {
    text: committed.text,
    value: committed.value ?? fallback,
  };
}

export interface TravellerValidationResult {
  valid: boolean;
  adultsError: string | null;
  childrenError: string | null;
  totalError: string | null;
}

export function validateTravellerTextInputs(
  adultsText: string,
  childrenText: string
): TravellerValidationResult {
  const adultsParsed = parseWholeNumberOrNull(adultsText, 3);
  const childrenParsed = parseWholeNumberOrNull(childrenText, 3);

  let adultsError: string | null = null;
  if (adultsParsed !== null) {
    if (adultsParsed < MIN_ADULTS) {
      adultsError = `At least ${MIN_ADULTS} adult is required.`;
    } else if (adultsParsed > MAX_ADULTS) {
      adultsError = `Maximum ${MAX_ADULTS} adults per trip.`;
    }
  }

  let childrenError: string | null = null;
  if (childrenParsed !== null && childrenParsed > MAX_CHILDREN) {
    childrenError = `Maximum ${MAX_CHILDREN} children per trip.`;
  }

  const effectiveAdults = adultsParsed ?? DEFAULT_ADULTS_COUNT;
  const effectiveChildren = childrenParsed ?? DEFAULT_CHILDREN_COUNT;
  let totalError: string | null = null;
  if (!adultsError && !childrenError && effectiveAdults + effectiveChildren > MAX_TOTAL_TRAVELLERS) {
    totalError = `Total travellers cannot exceed ${MAX_TOTAL_TRAVELLERS}.`;
  }

  return {
    valid: !adultsError && !childrenError && !totalError,
    adultsError,
    childrenError,
    totalError,
  };
}
