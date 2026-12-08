import React, { useEffect, useRef, useState } from 'react';
import {
  commitWholeNumberText,
  parseWholeNumberOrNull,
  sanitizeWholeNumberText,
} from '../utils/numericInput.ts';

export interface NumericInputProps {
  id?: string;
  value: number | null;
  min?: number;
  max?: number;
  fallback?: number;
  maxDigits?: number;
  allowEmpty?: boolean;
  commitEmptyAsZero?: boolean;
  selectOnFocus?: boolean;
  onValueChange: (value: number | null, rawText: string) => void;
  onRawTextChange?: (rawText: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const BLOCKED_KEYS = new Set(['-', '+', '.', ',', 'e', 'E']);

export const NumericInput: React.FC<NumericInputProps> = ({
  id,
  value,
  min = 0,
  max = 100_000_000,
  fallback,
  maxDigits = 9,
  allowEmpty = false,
  commitEmptyAsZero = false,
  selectOnFocus = true,
  onValueChange,
  onRawTextChange,
  placeholder,
  className = '',
  required,
  disabled,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}) => {
  const safeFallback = fallback ?? min;
  const formatProp = (val: number | null): string =>
    val === null || !Number.isFinite(val) ? '' : String(Math.trunc(val));

  const [textValue, setTextValue] = useState<string>(() => formatProp(value));
  const [blurSyncTick, setBlurSyncTick] = useState(0);
  const isFocusedRef = useRef(false);
  const justFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setTextValue(formatProp(value));
    }
  }, [value, blurSyncTick]);

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      required={required}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      value={textValue}
      onFocus={(e) => {
        isFocusedRef.current = true;
        if (!selectOnFocus) return;
        justFocusedRef.current = true;
        const el = e.currentTarget;
        const initialVal = el.value;
        el.select();
        window.requestAnimationFrame(() => {
          if (document.activeElement === el && el.value === initialVal) {
            el.select();
          }
        });
      }}
      onMouseUp={(e) => {
        if (justFocusedRef.current) {
          e.preventDefault();
          justFocusedRef.current = false;
        }
      }}
      onKeyDown={(e) => {
        if (BLOCKED_KEYS.has(e.key)) {
          e.preventDefault();
        }
      }}
      onChange={(e) => {
        justFocusedRef.current = false;
        const cleaned = sanitizeWholeNumberText(e.target.value, maxDigits);
        setTextValue(cleaned);
        onRawTextChange?.(cleaned);

        if (cleaned === '') {
          if (allowEmpty) {
            onValueChange(null, '');
          } else if (commitEmptyAsZero) {
            onValueChange(0, '');
          }
          return;
        }

        const parsed = parseWholeNumberOrNull(cleaned, maxDigits);
        if (parsed !== null && parsed >= min && parsed <= max) {
          onValueChange(parsed, cleaned);
        }
      }}
      onBlur={(e) => {
        isFocusedRef.current = false;
        justFocusedRef.current = false;
        const committed = commitWholeNumberText(e.currentTarget.value, {
          min,
          max,
          fallback: safeFallback,
          allowEmpty,
          maxDigits,
        });
        setTextValue(committed.text);
        onRawTextChange?.(committed.text);
        onValueChange(committed.value, committed.text);
        setBlurSyncTick((t) => t + 1);
      }}
      className={className}
    />
  );
};
