export const SUPPORTED_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface ExchangeRatesResult {
  available: boolean;
  base: 'USD';
  rates: Record<SupportedCurrency, number> | null;
  provider?: string;
  rateUpdatedAt?: string;
  fetchedAt: string;
  message?: string;
}

interface CachedRates {
  expiresAt: number;
  data: ExchangeRatesResult;
}

let cachedRates: CachedRates | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

function extractSupportedRates(rawRates: Record<string, unknown>): Record<SupportedCurrency, number> | null {
  const out: Partial<Record<SupportedCurrency, number>> = { USD: 1 };
  for (const code of SUPPORTED_CURRENCIES) {
    if (code === 'USD') continue;
    const val = rawRates[code];
    if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
      return null;
    }
    out[code] = val;
  }
  return out as Record<SupportedCurrency, number>;
}

export async function getUsdExchangeRates(): Promise<ExchangeRatesResult> {
  const now = Date.now();
  if (cachedRates && cachedRates.expiresAt > now && cachedRates.data.available) {
    return cachedRates.data;
  }

  const fetchedAt = new Date(now).toISOString();

  // Primary: open.er-api.com (no API key required, supports USD, INR, EUR, GBP, CAD, AUD)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, unknown>;
      };
      if (json?.result === 'success' && json.rates) {
        const rates = extractSupportedRates(json.rates);
        if (rates) {
          const result: ExchangeRatesResult = {
            available: true,
            base: 'USD',
            rates,
            provider: 'ExchangeRate-API (open.er-api.com)',
            rateUpdatedAt: json.time_last_update_utc || fetchedAt,
            fetchedAt,
          };
          cachedRates = { expiresAt: now + CACHE_TTL_MS, data: result };
          return result;
        }
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Secondary: Frankfurter (ECB reference rates)
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=INR,EUR,GBP,CAD,AUD', {
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        date?: string;
        rates?: Record<string, unknown>;
      };
      if (json?.rates) {
        const rates = extractSupportedRates(json.rates);
        if (rates) {
          const result: ExchangeRatesResult = {
            available: true,
            base: 'USD',
            rates,
            provider: 'Frankfurter (European Central Bank)',
            rateUpdatedAt: json.date ? `${json.date} UTC` : fetchedAt,
            fetchedAt,
          };
          cachedRates = { expiresAt: now + CACHE_TTL_MS, data: result };
          return result;
        }
      }
    }
  } catch {
    // Fall through to unavailable response
  }

  return {
    available: false,
    base: 'USD',
    rates: null,
    fetchedAt,
    message:
      'Live currency conversion rates are temporarily unavailable. USD estimates and target budgets in other currencies are shown separately without conversion.',
  };
}
