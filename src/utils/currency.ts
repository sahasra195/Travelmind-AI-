import type { ExchangeRatesData, SupportedCurrency } from '../types/travel.ts';

export const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'A$',
};

export function getCurrencySymbol(currency: string): string {
  const upper = currency.toUpperCase() as SupportedCurrency;
  return CURRENCY_SYMBOLS[upper] || `${currency} `;
}

export function formatMoney(amount: number, currency: string): string {
  const rounded = Math.round(amount);
  const symbol = getCurrencySymbol(currency);
  const absFormatted = Math.abs(rounded).toLocaleString();
  return rounded < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

export interface ConversionContext {
  targetCurrency: string;
  canConvert: boolean;
  rate: number | null;
  rateLabel: string | null;
  provider?: string;
  timestamp?: string;
  unavailableMessage?: string;
}

export function getConversionContext(
  currency: string,
  fxRates: ExchangeRatesData | null
): ConversionContext {
  const upper = (currency || 'USD').toUpperCase();
  if (upper === 'USD') {
    return {
      targetCurrency: 'USD',
      canConvert: true,
      rate: 1,
      rateLabel: 'Base currency: USD',
    };
  }

  const rateVal =
    fxRates?.available && fxRates.rates ? fxRates.rates[upper as SupportedCurrency] : undefined;
  if (typeof rateVal === 'number' && Number.isFinite(rateVal) && rateVal > 0) {
    return {
      targetCurrency: upper,
      canConvert: true,
      rate: rateVal,
      rateLabel: `1 USD = ${rateVal.toFixed(2)} ${upper}`,
      provider: fxRates?.provider,
      timestamp: fxRates?.rateUpdatedAt || fxRates?.fetchedAt,
    };
  }

  return {
    targetCurrency: upper,
    canConvert: false,
    rate: null,
    rateLabel: null,
    unavailableMessage:
      fxRates?.message ||
      `Live USD-to-${upper} exchange rate is currently unavailable. Amounts in ${upper} and USD are displayed separately without comparison.`,
  };
}

export function convertUsdToCurrency(usdAmount: number, rate: number): number {
  return Math.round(usdAmount * rate);
}

export function convertCurrencyToUsd(localAmount: number, rate: number): number {
  if (!rate || rate <= 0) return Math.round(localAmount);
  return Math.round(localAmount / rate);
}

export function formatUsdEstimateInCurrency(
  usdAmount: number,
  preferredCurrency: string,
  fxRates: ExchangeRatesData | null
): { formatted: string; currencyUsed: string; converted: boolean } {
  const conv = getConversionContext(preferredCurrency, fxRates);
  if (conv.canConvert && conv.rate !== null) {
    const val = convertUsdToCurrency(usdAmount, conv.rate);
    return {
      formatted: formatMoney(val, conv.targetCurrency),
      currencyUsed: conv.targetCurrency,
      converted: conv.targetCurrency !== 'USD',
    };
  }
  return {
    formatted: formatMoney(usdAmount, 'USD'),
    currencyUsed: 'USD',
    converted: false,
  };
}
