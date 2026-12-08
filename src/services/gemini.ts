import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';
import type { ActivityItem, BudgetBreakdown, RestaurantItem } from '../db/schema.ts';

export const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_TOTAL_BUDGET_MS = 52_000;
const PRIMARY_MAX_ATTEMPTS = 2;
const FALLBACK_MAX_ATTEMPTS = 2;
const BASE_RETRY_DELAY_MS = 750;

export type GeminiErrorCode =
  | 'MODEL_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'CONFIG_ERROR'
  | 'AUTH_ERROR'
  | 'BAD_REQUEST'
  | 'MODEL_NOT_FOUND'
  | 'UPSTREAM_ERROR';

export interface ClassifiedGeminiError {
  code: GeminiErrorCode;
  httpStatus: number;
  userMessage: string;
  retryable: boolean;
  canFallbackModel: boolean;
  upstreamStatus?: number;
}

export class GeminiServiceError extends Error {
  readonly code: GeminiErrorCode;
  readonly httpStatus: number;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly canFallbackModel: boolean;

  constructor(classified: ClassifiedGeminiError, internalReason?: string) {
    super(internalReason || classified.userMessage);
    this.name = 'GeminiServiceError';
    this.code = classified.code;
    this.httpStatus = classified.httpStatus;
    this.userMessage = classified.userMessage;
    this.retryable = classified.retryable;
    this.canFallbackModel = classified.canFallbackModel;
  }
}

export interface GeminiExecutionOptions {
  client?: {
    models: {
      generateContent: (params: Record<string, unknown>) => Promise<{ text?: string }>;
    };
  };
  primaryModel?: string;
  fallbackModel?: string | null;
  primaryMaxAttempts?: number;
  fallbackMaxAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  totalBudgetMs?: number;
  sleep?: (ms: number) => Promise<void>;
  userId?: number;
}

import type {
  AccessibilityOption,
  BudgetCategory,
  ExplanationStyle,
  PreferredLanguage,
  TravelPace,
} from '../shared/preferences.ts';

export interface TripGenerationInput {
  startingLocation: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  travellersCount: number;
  adultsCount: number;
  childrenCount: number;
  totalBudget: number;
  currency: string;
  usdEquivalentNote?: string;
  travelType: string;
  interests: string[];
  transportationPref: string;
  accommodationPref: string;
  foodPref: string;
  dietaryNotes?: string;
  accessibilityNotes?: string;
  language?: PreferredLanguage;
  explanationStyle?: ExplanationStyle;
  travelPace?: TravelPace;
  budgetCategory?: BudgetCategory;
  accessibilityOptions?: AccessibilityOption[];
}

export interface AssistantPreferenceContext {
  language?: PreferredLanguage;
  explanationStyle?: ExplanationStyle;
  preferredCurrency?: string;
  foodPreference?: string;
  dietaryPreferences?: string;
  accommodationPreference?: string;
  travelPace?: TravelPace;
  budgetCategory?: BudgetCategory;
  accessibilityOptions?: AccessibilityOption[];
  accessibilityNotes?: string;
}

export interface GeneratedDayPlan {
  dayNumber: number;
  dateLabel: string;
  themeTitle: string;
  morningActivities: ActivityItem[];
  afternoonActivities: ActivityItem[];
  eveningActivities: ActivityItem[];
  restaurants: RestaurantItem[];
  accommodationSuggestion: string;
  transportationSuggestion: string;
  estimatedDayCostUsd: number;
}

export interface GeneratedItineraryResult {
  title: string;
  overview: string;
  destinationLat: number;
  destinationLng: number;
  estimatedTotalUsd: number;
  budgetBreakdown: BudgetBreakdown;
  travelTips: string[];
  days: GeneratedDayPlan[];
}

function logAiEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | undefined>
): void {
  const safeMeta = Object.fromEntries(
    Object.entries(meta).filter(([, v]) => v !== undefined)
  );
  const line = `[TravelMind AI] ${event} ${JSON.stringify(safeMeta)}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

function resolveConfiguredModel(envValue: string | undefined, fallback: string): string {
  const trimmed = envValue?.trim();
  if (!trimmed || DEPRECATED_MODELS.has(trimmed.toLowerCase())) {
    return fallback;
  }
  return trimmed;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      {
        code: 'CONFIG_ERROR',
        httpStatus: 503,
        userMessage:
          'AI itinerary generation is temporarily unavailable because the AI service is not configured. Your trip details have been kept intact.',
        retryable: false,
        canFallbackModel: false,
      },
      'GEMINI_API_KEY is not configured'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractNumericStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const obj = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode', 'code']) {
    const val = obj[key];
    if (typeof val === 'number' && val >= 100 && val < 600) {
      return val;
    }
  }
  const msg = typeof obj.message === 'string' ? obj.message : '';
  const jsonStatusMatch = msg.match(/"code"\s*:\s*(\d{3})/);
  if (jsonStatusMatch) {
    return Number(jsonStatusMatch[1]);
  }
  const prefixMatch = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  if (prefixMatch) {
    return Number(prefixMatch[1]);
  }
  return undefined;
}

function extractRawTextForClassification(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    const causeMsg =
      err.cause instanceof Error ? ` ${err.cause.message}` : '';
    return `${typeof code === 'string' ? code : ''} ${err.name} ${err.message}${causeMsg}`;
  }
  if (err && typeof err === 'object') {
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  if (err instanceof GeminiServiceError) {
    return {
      code: err.code,
      httpStatus: err.httpStatus,
      userMessage: err.userMessage,
      retryable: err.retryable,
      canFallbackModel: err.canFallbackModel,
    };
  }

  const upstreamStatus = extractNumericStatus(err);
  const raw = extractRawTextForClassification(err);
  const upper = raw.toUpperCase();

  if (
    upper.includes('GEMINI_API_KEY') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      code: 'CONFIG_ERROR',
      httpStatus: 503,
      userMessage:
        'AI travel generation is temporarily unavailable due to a service configuration issue. Please try again later.',
      retryable: false,
      canFallbackModel: false,
      upstreamStatus,
    };
  }

  if (upstreamStatus === 401 || upstreamStatus === 403 || upper.includes('PERMISSION_DENIED')) {
    return {
      code: 'AUTH_ERROR',
      httpStatus: 503,
      userMessage:
        'The AI travel service could not authorize this request right now. Please try again shortly.',
      retryable: false,
      canFallbackModel: false,
      upstreamStatus,
    };
  }

  if (
    upper.includes('TIMEOUT') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('ABORT') ||
    upstreamStatus === 408 ||
    upstreamStatus === 504
  ) {
    return {
      code: 'TIMEOUT',
      httpStatus: 504,
      userMessage:
        'Generating your itinerary took longer than expected while waiting on the AI service. Your details are saved — please try again.',
      retryable: true,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (upstreamStatus === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('RATE LIMIT')) {
    return {
      code: 'RATE_LIMITED',
      httpStatus: 429,
      userMessage:
        'Our AI planner is receiving a high volume of requests right now. Please wait a few seconds and try again — your trip details remain intact.',
      retryable: true,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (
    upstreamStatus === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return {
      code: 'MODEL_UNAVAILABLE',
      httpStatus: 503,
      userMessage:
        'The AI travel planner is temporarily experiencing high demand. Your trip details are preserved — please click Try Again in a few moments.',
      retryable: true,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (upstreamStatus === 404 || upper.includes('NOT_FOUND')) {
    return {
      code: 'MODEL_NOT_FOUND',
      httpStatus: 502,
      userMessage:
        'The selected AI model is temporarily unavailable. Please try again in a moment.',
      retryable: false,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (
    upper.includes('ECONNRESET') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('EAI_AGAIN') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('NETWORK') ||
    upper.includes('SOCKET')
  ) {
    return {
      code: 'NETWORK_ERROR',
      httpStatus: 503,
      userMessage:
        'A temporary connection issue interrupted the AI travel planner. Please try again — your trip details are still here.',
      retryable: true,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (upstreamStatus === 500 || upstreamStatus === 502) {
    return {
      code: 'UPSTREAM_ERROR',
      httpStatus: 503,
      userMessage:
        'The AI service encountered a temporary hiccup while building your itinerary. Please try again.',
      retryable: true,
      canFallbackModel: true,
      upstreamStatus,
    };
  }

  if (upstreamStatus === 400 || upper.includes('INVALID_ARGUMENT')) {
    return {
      code: 'BAD_REQUEST',
      httpStatus: 400,
      userMessage:
        'Some trip details could not be processed by the AI planner. Please review your inputs and try again.',
      retryable: false,
      canFallbackModel: false,
      upstreamStatus,
    };
  }

  return {
    code: 'UPSTREAM_ERROR',
    httpStatus: 503,
    userMessage:
      'Unable to generate your itinerary right now due to a temporary AI service issue. Your form details are preserved — please try again.',
    retryable: true,
    canFallbackModel: true,
    upstreamStatus,
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computeBackoffMs(baseDelayMs: number, attempt: number): number {
  const exp = baseDelayMs * Math.pow(2, attempt - 1);
  const jitter = Math.floor(Math.random() * Math.max(100, Math.round(baseDelayMs * 0.4)));
  return Math.min(exp + jitter, 8000);
}

async function callWithTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Request timed out after ${timeoutMs}ms (ETIMEDOUT)`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function executeWithResilience<T>(params: {
  feature: 'itinerary' | 'assistant';
  primaryModel: string;
  fallbackModel: string | null;
  primaryMaxAttempts: number;
  fallbackMaxAttempts: number;
  baseDelayMs: number;
  timeoutMs: number;
  totalBudgetMs: number;
  sleep: (ms: number) => Promise<void>;
  userId?: number;
  attemptModel: (model: string, signal: AbortSignal) => Promise<T>;
}): Promise<{ data: T; modelUsed: string; fallbackUsed: boolean }> {
  const modelsToTry: Array<{ model: string; maxAttempts: number; isFallback: boolean }> = [
    {
      model: params.primaryModel,
      maxAttempts: Math.max(1, params.primaryMaxAttempts),
      isFallback: false,
    },
  ];

  if (params.fallbackModel && params.fallbackModel !== params.primaryModel) {
    modelsToTry.push({
      model: params.fallbackModel,
      maxAttempts: Math.max(1, params.fallbackMaxAttempts),
      isFallback: true,
    });
  }

  const deadlineAt = Date.now() + Math.max(params.timeoutMs, params.totalBudgetMs);
  const minAttemptBudgetMs = Math.min(400, Math.max(10, Math.floor(params.timeoutMs * 0.25)));
  let lastError: GeminiServiceError | null = null;

  for (const target of modelsToTry) {
    if (lastError && Date.now() >= deadlineAt - minAttemptBudgetMs) break;

    if (target.isFallback) {
      logAiEvent('info', 'gemini_model_fallback', {
        feature: params.feature,
        model: target.model,
        previousCode: lastError?.code,
        userId: params.userId,
      });
    }

    for (let attempt = 1; attempt <= target.maxAttempts; attempt++) {
      const remainingMs = deadlineAt - Date.now();
      if (lastError && remainingMs <= minAttemptBudgetMs) break;

      const attemptTimeoutMs = Math.max(10, Math.min(params.timeoutMs, remainingMs));
      const startedAt = Date.now();
      try {
        const data = await callWithTimeout(
          (signal) => params.attemptModel(target.model, signal),
          attemptTimeoutMs
        );
        logAiEvent('info', 'gemini_request_success', {
          feature: params.feature,
          model: target.model,
          attempt,
          fallbackUsed: target.isFallback,
          durationMs: Date.now() - startedAt,
          userId: params.userId,
        });
        return { data, modelUsed: target.model, fallbackUsed: target.isFallback };
      } catch (err: unknown) {
        const classified = classifyGeminiError(err);
        lastError =
          err instanceof GeminiServiceError
            ? err
            : new GeminiServiceError(classified, classified.code);

        const hasMoreAttemptsThisModel = attempt < target.maxAttempts;
        const rawDelayMs = computeBackoffMs(params.baseDelayMs, attempt);
        const remainingAfterAttempt = deadlineAt - Date.now();

        if (
          classified.retryable &&
          hasMoreAttemptsThisModel &&
          remainingAfterAttempt > rawDelayMs + 1000
        ) {
          logAiEvent('info', 'gemini_attempt_retry', {
            feature: params.feature,
            model: target.model,
            attempt,
            maxAttempts: target.maxAttempts,
            reason: classified.code,
            status: classified.upstreamStatus,
            retryInMs: rawDelayMs,
            durationMs: Date.now() - startedAt,
            userId: params.userId,
          });
          await params.sleep(rawDelayMs);
          continue;
        }

        logAiEvent(classified.canFallbackModel ? 'info' : 'warn', 'gemini_model_exhausted', {
          feature: params.feature,
          model: target.model,
          attempt,
          reason: classified.code,
          status: classified.upstreamStatus,
          durationMs: Date.now() - startedAt,
          userId: params.userId,
        });

        if (!classified.canFallbackModel) {
          throw lastError;
        }
        break;
      }
    }
  }

  throw (
    lastError ||
    new GeminiServiceError({
      code: 'UPSTREAM_ERROR',
      httpStatus: 503,
      userMessage:
        'Unable to generate your itinerary right now. Your trip details are saved — please try again.',
      retryable: true,
      canFallbackModel: false,
    })
  );
}

const rawActivitySchema = z.object({
  time: z.string().trim().min(1).max(60).catch('Flexible'),
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(800).catch('Explore this local highlight at your own pace.'),
  location: z.string().trim().max(180).catch('City Center'),
  estimatedCostUsd: z.coerce.number().finite().min(0).max(500_000).catch(0),
});

const rawRestaurantSchema = z.object({
  name: z.string().trim().min(1).max(180),
  cuisine: z.string().trim().max(100).catch('Local Cuisine'),
  priceRange: z.string().trim().max(50).catch('$$'),
  specialty: z.string().trim().max(260).catch('Regional specialties'),
  estimatedCostUsd: z.coerce.number().finite().min(0).max(50_000).catch(0),
});

const rawDaySchema = z.object({
  dayNumber: z.coerce.number().int().min(1).max(30),
  dateLabel: z.string().trim().max(100).catch(''),
  themeTitle: z.string().trim().min(1).max(180),
  morningActivities: z.array(rawActivitySchema).default([]),
  afternoonActivities: z.array(rawActivitySchema).default([]),
  eveningActivities: z.array(rawActivitySchema).default([]),
  restaurants: z.array(rawRestaurantSchema).default([]),
  accommodationSuggestion: z.string().trim().max(500).catch('Centrally located accommodation near transit'),
  transportationSuggestion: z.string().trim().max(500).catch('Local public transit and walking'),
  estimatedDayCostUsd: z.coerce.number().finite().min(0).max(1_000_000).catch(0),
});

const rawItinerarySchema = z.object({
  title: z.string().trim().min(2).max(220),
  overview: z.string().trim().min(5).max(2500),
  destinationLat: z.coerce.number().finite().min(-90).max(90).catch(0),
  destinationLng: z.coerce.number().finite().min(-180).max(180).catch(0),
  estimatedTotalUsd: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
  budgetBreakdown: z.object({
    transportation: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
    accommodation: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
    food: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
    activities: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
    shopping: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
    other: z.coerce.number().finite().min(0).max(100_000_000).catch(0),
  }),
  travelTips: z.array(z.string().trim().min(1).max(400)).default([]),
  days: z.array(rawDaySchema).min(1).max(30),
});

function extractJsonPayload(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function addDaysFormatted(departureDate: string, offsetDays: number): string {
  const base = new Date(`${departureDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return `Day ${offsetDays + 1}`;
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

export function parseAndValidateItinerary(
  rawText: string,
  departureDate: string
): GeneratedItineraryResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new GeminiServiceError(
      {
        code: 'INVALID_RESPONSE',
        httpStatus: 502,
        userMessage:
          'The AI planner returned an empty itinerary. Your details are saved — please try again.',
        retryable: true,
        canFallbackModel: true,
      },
      'Empty response text from Gemini'
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonPayload(trimmed));
  } catch {
    throw new GeminiServiceError(
      {
        code: 'INVALID_RESPONSE',
        httpStatus: 502,
        userMessage:
          'The AI planner returned an unexpected format. Your details are preserved — please click Try Again.',
        retryable: true,
        canFallbackModel: true,
      },
      'Malformed JSON from Gemini'
    );
  }

  const validated = rawItinerarySchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiServiceError(
      {
        code: 'INVALID_RESPONSE',
        httpStatus: 502,
        userMessage:
          'The generated itinerary was incomplete. Your trip details are preserved — please click Try Again.',
        retryable: true,
        canFallbackModel: true,
      },
      'Schema validation failed on AI itinerary'
    );
  }

  const data = validated.data;
  const hasAnyScheduledContent = data.days.some(
    (d) =>
      d.morningActivities.length > 0 ||
      d.afternoonActivities.length > 0 ||
      d.eveningActivities.length > 0 ||
      d.restaurants.length > 0
  );
  if (!hasAnyScheduledContent) {
    throw new GeminiServiceError(
      {
        code: 'INVALID_RESPONSE',
        httpStatus: 502,
        userMessage:
          'The AI planner returned days without activities. Please click Try Again to generate a complete schedule.',
        retryable: true,
        canFallbackModel: true,
      },
      'Generated itinerary days contained no activities or restaurants'
    );
  }

  const normalizedDays: GeneratedDayPlan[] = data.days
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .map((day, idx) => {
      const computedDayCost =
        day.estimatedDayCostUsd > 0
          ? Math.round(day.estimatedDayCostUsd)
          : Math.round(
              [...day.morningActivities, ...day.afternoonActivities, ...day.eveningActivities].reduce(
                (sum, a) => sum + a.estimatedCostUsd,
                0
              ) + day.restaurants.reduce((sum, r) => sum + r.estimatedCostUsd, 0)
            );

      return {
        dayNumber: idx + 1,
        dateLabel: day.dateLabel || addDaysFormatted(departureDate, idx),
        themeTitle: day.themeTitle.slice(0, 160),
        morningActivities: day.morningActivities.map((a) => ({
          time: a.time.slice(0, 40),
          title: a.title.slice(0, 160),
          description: a.description.slice(0, 600),
          location: a.location.slice(0, 160),
          estimatedCostUsd: Math.round(a.estimatedCostUsd),
        })),
        afternoonActivities: day.afternoonActivities.map((a) => ({
          time: a.time.slice(0, 40),
          title: a.title.slice(0, 160),
          description: a.description.slice(0, 600),
          location: a.location.slice(0, 160),
          estimatedCostUsd: Math.round(a.estimatedCostUsd),
        })),
        eveningActivities: day.eveningActivities.map((a) => ({
          time: a.time.slice(0, 40),
          title: a.title.slice(0, 160),
          description: a.description.slice(0, 600),
          location: a.location.slice(0, 160),
          estimatedCostUsd: Math.round(a.estimatedCostUsd),
        })),
        restaurants: day.restaurants.map((r) => ({
          name: r.name.slice(0, 160),
          cuisine: r.cuisine.slice(0, 80),
          priceRange: r.priceRange.slice(0, 40),
          specialty: r.specialty.slice(0, 240),
          estimatedCostUsd: Math.round(r.estimatedCostUsd),
        })),
        accommodationSuggestion: day.accommodationSuggestion.slice(0, 400),
        transportationSuggestion: day.transportationSuggestion.slice(0, 400),
        estimatedDayCostUsd: computedDayCost,
      };
    });

  const breakdown: BudgetBreakdown = {
    transportation: Math.round(data.budgetBreakdown.transportation),
    accommodation: Math.round(data.budgetBreakdown.accommodation),
    food: Math.round(data.budgetBreakdown.food),
    activities: Math.round(data.budgetBreakdown.activities),
    shopping: Math.round(data.budgetBreakdown.shopping),
    other: Math.round(data.budgetBreakdown.other),
  };

  const breakdownSum =
    breakdown.transportation +
    breakdown.accommodation +
    breakdown.food +
    breakdown.activities +
    breakdown.shopping +
    breakdown.other;

  const estimatedTotalUsd =
    data.estimatedTotalUsd > 0 ? Math.round(data.estimatedTotalUsd) : breakdownSum;

  return {
    title: data.title.slice(0, 200),
    overview: data.overview.slice(0, 2000),
    destinationLat: data.destinationLat,
    destinationLng: data.destinationLng,
    estimatedTotalUsd,
    budgetBreakdown: breakdown,
    travelTips: data.travelTips.slice(0, 12).map((t) => t.slice(0, 400)),
    days: normalizedDays,
  };
}

const ITINERARY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Catchy, clean trip title.' },
    overview: { type: Type.STRING, description: '2-3 sentence trip summary.' },
    destinationLat: { type: Type.NUMBER, description: 'Latitude of main destination.' },
    destinationLng: { type: Type.NUMBER, description: 'Longitude of main destination.' },
    estimatedTotalUsd: { type: Type.NUMBER, description: 'Total estimated trip cost in USD.' },
    budgetBreakdown: {
      type: Type.OBJECT,
      properties: {
        transportation: { type: Type.NUMBER },
        accommodation: { type: Type.NUMBER },
        food: { type: Type.NUMBER },
        activities: { type: Type.NUMBER },
        shopping: { type: Type.NUMBER },
        other: { type: Type.NUMBER },
      },
      required: ['transportation', 'accommodation', 'food', 'activities', 'shopping', 'other'],
    },
    travelTips: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayNumber: { type: Type.INTEGER },
          dateLabel: { type: Type.STRING },
          themeTitle: { type: Type.STRING },
          morningActivities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                time: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                location: { type: Type.STRING },
                estimatedCostUsd: { type: Type.NUMBER },
              },
              required: ['time', 'title', 'description', 'location', 'estimatedCostUsd'],
            },
          },
          afternoonActivities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                time: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                location: { type: Type.STRING },
                estimatedCostUsd: { type: Type.NUMBER },
              },
              required: ['time', 'title', 'description', 'location', 'estimatedCostUsd'],
            },
          },
          eveningActivities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                time: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                location: { type: Type.STRING },
                estimatedCostUsd: { type: Type.NUMBER },
              },
              required: ['time', 'title', 'description', 'location', 'estimatedCostUsd'],
            },
          },
          restaurants: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                cuisine: { type: Type.STRING },
                priceRange: { type: Type.STRING },
                specialty: { type: Type.STRING },
                estimatedCostUsd: { type: Type.NUMBER },
              },
              required: ['name', 'cuisine', 'priceRange', 'specialty', 'estimatedCostUsd'],
            },
          },
          accommodationSuggestion: { type: Type.STRING },
          transportationSuggestion: { type: Type.STRING },
          estimatedDayCostUsd: { type: Type.NUMBER },
        },
        required: [
          'dayNumber',
          'dateLabel',
          'themeTitle',
          'morningActivities',
          'afternoonActivities',
          'eveningActivities',
          'restaurants',
          'accommodationSuggestion',
          'transportationSuggestion',
          'estimatedDayCostUsd',
        ],
      },
    },
  },
  required: [
    'title',
    'overview',
    'destinationLat',
    'destinationLng',
    'estimatedTotalUsd',
    'budgetBreakdown',
    'travelTips',
    'days',
  ],
};

function getLanguageInstruction(language: PreferredLanguage = 'English'): string {
  if (language === 'Telugu') {
    return 'LANGUAGE REQUIREMENT: Write all descriptive text (trip title, overview, day theme titles, activity titles, descriptions, locations, restaurant cuisines/specialties, accommodation suggestions, transportation suggestions, and travel tips) in natural, fluent Telugu (తెలుగు script). Keep all JSON property names in English exactly matching the schema, keep priceRange symbols ($, $$, $$$) and numeric USD cost values as numbers. Include English place names in parentheses only where helpful for map lookup.';
  }
  if (language === 'Hindi') {
    return 'LANGUAGE REQUIREMENT: Write all descriptive text (trip title, overview, day theme titles, activity titles, descriptions, locations, restaurant cuisines/specialties, accommodation suggestions, transportation suggestions, and travel tips) in natural, fluent Hindi (हिन्दी Devanagari script). Keep all JSON property names in English exactly matching the schema, keep priceRange symbols ($, $$, $$$) and numeric USD cost values as numbers. Include English place names in parentheses only where helpful for map lookup.';
  }
  return 'LANGUAGE REQUIREMENT: Write all descriptive content in clear, natural English.';
}

function getExplanationStyleInstruction(style: ExplanationStyle = 'Standard'): string {
  switch (style) {
    case 'Simple':
      return 'EXPLANATION STYLE (Simple): Use everyday vocabulary, short and clear sentences, and beginner-friendly travel guidance without technical jargon.';
    case 'Advanced':
      return 'EXPLANATION STYLE (Advanced): Use rich, detailed logistical context, neighborhood-level routing rationale, seasonal optimization, and professional travel planning terminology.';
    case 'Standard':
    default:
      return 'EXPLANATION STYLE (Standard): Use balanced, clear, and informative explanations with helpful practical context.';
  }
}

function getTravelPaceInstruction(pace: TravelPace = 'Balanced', tripDays = 3): string {
  if (pace === 'Relaxed') {
    return 'TRAVEL PACE (Relaxed): Design an unhurried schedule with generous rest breaks, late morning starts when natural, and max 1 activity per slot (morning, afternoon, evening) plus 1-2 restaurant suggestions per day.';
  }
  if (pace === 'Adventure-packed') {
    return 'TRAVEL PACE (Adventure-packed): Design an active, full-day exploration schedule prioritizing energizing experiences, trails, viewpoints, and evening activities with 2 activities per slot on shorter trips (1-2 on longer trips) and 2 restaurant suggestions per day.';
  }
  return tripDays <= 4
    ? 'TRAVEL PACE (Balanced): Keep activity descriptions concise with 1-2 curated activities per slot (morning, afternoon, evening) and 2 restaurant suggestions per day.'
    : 'TRAVEL PACE (Balanced): Keep activity descriptions concise with 1 curated activity per slot (morning, afternoon, evening) and 1-2 restaurant suggestions per day.';
}

export function buildItineraryPrompt(input: TripGenerationInput, tripDays: number): string {
  const language = input.language ?? 'English';
  const explanationStyle = input.explanationStyle ?? 'Standard';
  const travelPace = input.travelPace ?? 'Balanced';
  const budgetCategory = input.budgetCategory ?? 'Moderate';
  const accessibilityList = input.accessibilityOptions?.length
    ? input.accessibilityOptions.join(', ')
    : '';
  const combinedAccess = [accessibilityList, input.accessibilityNotes?.trim()]
    .filter(Boolean)
    .join('; ');

  const budgetLine = input.usdEquivalentNote
    ? `- Target Total Budget (${budgetCategory}): ${input.totalBudget} ${input.currency} (${input.usdEquivalentNote})`
    : `- Target Total Budget (${budgetCategory}): ${input.totalBudget} ${input.currency}`;

  return `Create a personalised, realistic ${tripDays}-day travel itinerary from ${input.startingLocation} to ${input.destination}.
Trip parameters & traveller preferences:
- Dates: ${input.departureDate} to ${input.returnDate} (${tripDays} days)
- Travellers: ${input.travellersCount} total (${input.adultsCount} adults, ${input.childrenCount} children)
${budgetLine}
- Budget Category: ${budgetCategory}
- Travel Type: ${input.travelType}
- Travel Pace: ${travelPace}
- Preferred Language: ${language}
- Explanation Style: ${explanationStyle}
- Interests: ${input.interests.join(', ') || 'Sightseeing, local culture, food'}
- Preferred Transportation: ${input.transportationPref}
- Accommodation Preference: ${input.accommodationPref}
- Food Preferences: ${input.foodPref}${
    input.dietaryNotes ? `\n- Additional Dietary Requirements: ${input.dietaryNotes}` : ''
  }${combinedAccess ? `\n- Accessibility Requirements: ${combinedAccess}` : ''}

Important rules:
1. Provide exact ${tripDays} days numbered 1 through ${tripDays}.
2. ${getTravelPaceInstruction(travelPace, tripDays)}
3. ${getLanguageInstruction(language)}
4. ${getExplanationStyleInstruction(explanationStyle)}
5. All numeric cost fields in JSON must be realistic estimated USD amounts treated strictly as planning estimates (never live booking quotes), aligned closely with the traveller's ${budgetCategory} budget tier and target total budget in USD equivalent.
6. Include realistic latitude and longitude for ${input.destination}.
7. Strictly respect food preferences (${input.foodPref}${input.dietaryNotes ? `, ${input.dietaryNotes}` : ''}), accommodation tier (${input.accommodationPref}), and accessibility requirements (${combinedAccess || 'standard'}).`;
}

export async function generateTripItinerary(
  input: TripGenerationInput,
  options: GeminiExecutionOptions = {}
): Promise<GeneratedItineraryResult> {
  const ai = options.client ?? getGeminiClient();

  const primaryModel =
    options.primaryModel ??
    resolveConfiguredModel(process.env.GEMINI_PRIMARY_MODEL, PRIMARY_GEMINI_MODEL);
  const fallbackModel =
    options.fallbackModel === null
      ? null
      : (options.fallbackModel ??
          resolveConfiguredModel(process.env.GEMINI_FALLBACK_MODEL, FALLBACK_GEMINI_MODEL));

  const start = new Date(`${input.departureDate}T00:00:00Z`);
  const end = new Date(`${input.returnDate}T00:00:00Z`);
  const rawDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const tripDays = Math.max(1, Math.min(rawDays || 3, 10));

  const prompt = buildItineraryPrompt(input, tripDays);

  logAiEvent('info', 'gemini_request_start', {
    feature: 'itinerary',
    model: primaryModel,
    days: tripDays,
    userId: options.userId,
  });

  const { data } = await executeWithResilience<GeneratedItineraryResult>({
    feature: 'itinerary',
    primaryModel,
    fallbackModel,
    primaryMaxAttempts: options.primaryMaxAttempts ?? PRIMARY_MAX_ATTEMPTS,
    fallbackMaxAttempts: options.fallbackMaxAttempts ?? FALLBACK_MAX_ATTEMPTS,
    baseDelayMs: options.baseDelayMs ?? BASE_RETRY_DELAY_MS,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    totalBudgetMs: options.totalBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS,
    sleep: options.sleep ?? defaultSleep,
    userId: options.userId,
    attemptModel: async (model, signal) => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal: signal,
          systemInstruction:
            'You are TravelMind AI, a senior travel architect and budget strategist. Return accurate, structured JSON itineraries that strictly follow the requested output language, explanation style, dietary requirements, accommodation preference, travel pace, budget category, and accessibility needs, with realistic estimated USD costs.',
          responseMimeType: 'application/json',
          responseSchema: ITINERARY_RESPONSE_SCHEMA,
          ...(model.startsWith('gemini-4-')
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });

      return parseAndValidateItinerary(response.text ?? '', input.departureDate);
    },
  });

  return data;
}

export function buildAssistantSystemInstruction(prefs?: AssistantPreferenceContext): string {
  const language = prefs?.language ?? 'English';
  const style = prefs?.explanationStyle ?? 'Standard';
  const currency = prefs?.preferredCurrency || 'USD';
  const food = prefs?.foodPreference || 'No preference';
  const dietaryExtra = prefs?.dietaryPreferences?.trim();
  const accommodation = prefs?.accommodationPreference || 'No preference';
  const pace = prefs?.travelPace || 'Balanced';
  const budgetCategory = prefs?.budgetCategory || 'Moderate';
  const accessCombined = [
    ...(prefs?.accessibilityOptions || []),
    ...(prefs?.accessibilityNotes?.trim() ? [prefs.accessibilityNotes.trim()] : []),
  ].join('; ');

  const langRule =
    language === 'Telugu'
      ? 'Always reply in natural, fluent Telugu (తెలుగు script).'
      : language === 'Hindi'
        ? 'Always reply in natural, fluent Hindi (हिन्दी Devanagari script).'
        : 'Always reply in clear English.';

  const styleRule =
    style === 'Simple'
      ? 'Use Simple explanation style: everyday vocabulary, short sentences, and beginner-friendly clarity.'
      : style === 'Advanced'
        ? 'Use Advanced explanation style: thorough logistical detail, neighborhood nuances, and professional travel terminology.'
        : 'Use Standard explanation style: balanced, clear, and informative guidance.';

  return [
    'You are TravelMind AI Assistant, a friendly, accurate, and thoughtful travel advisor.',
    langRule,
    styleRule,
    `Traveller defaults to respect whenever relevant: Preferred Currency=${currency} (express cost estimates cleanly in ${currency} as approximate estimates, never live booking quotes); Food=${food}${dietaryExtra ? ` (${dietaryExtra})` : ''}; Accommodation=${accommodation}; Travel Pace=${pace}; Budget Category=${budgetCategory}; Accessibility=${accessCombined || 'None specified'}.`,
    'Help travellers with destinations, realistic budget planning, tourist attractions, local transit, packing/preparation, accommodation neighborhoods, dining, and itinerary adjustments. Format replies clearly with short paragraphs or concise bullet points.',
  ].join(' ');
}

export async function generateAssistantReply(
  history: Array<{ role: string; content: string }>,
  userMessage: string,
  tripContextSummary?: string,
  options: GeminiExecutionOptions = {},
  preferenceContext?: AssistantPreferenceContext
): Promise<string> {
  const ai = options.client ?? getGeminiClient();

  const primaryModel =
    options.primaryModel ??
    resolveConfiguredModel(process.env.GEMINI_PRIMARY_MODEL, PRIMARY_GEMINI_MODEL);
  const fallbackModel =
    options.fallbackModel === null
      ? null
      : (options.fallbackModel ??
          resolveConfiguredModel(process.env.GEMINI_FALLBACK_MODEL, FALLBACK_GEMINI_MODEL));

  const recentContext = history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Traveller' : 'TravelMind AI'}: ${m.content}`)
    .join('\n');

  const fullPrompt = `${tripContextSummary ? `Active Trip Context:\n${tripContextSummary}\n\n` : ''}${
    recentContext ? `Conversation so far:\n${recentContext}\n\n` : ''
  }Traveller: ${userMessage}`;

  const systemInstruction = buildAssistantSystemInstruction(preferenceContext);

  const { data } = await executeWithResilience<string>({
    feature: 'assistant',
    primaryModel,
    fallbackModel,
    primaryMaxAttempts: options.primaryMaxAttempts ?? PRIMARY_MAX_ATTEMPTS,
    fallbackMaxAttempts: options.fallbackMaxAttempts ?? FALLBACK_MAX_ATTEMPTS,
    baseDelayMs: options.baseDelayMs ?? BASE_RETRY_DELAY_MS,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    totalBudgetMs: options.totalBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS,
    sleep: options.sleep ?? defaultSleep,
    userId: options.userId,
    attemptModel: async (model, signal) => {
      const response = await ai.models.generateContent({
        model,
        contents: fullPrompt,
        config: {
          abortSignal: signal,
          systemInstruction,
          ...(model.startsWith('gemini-4-')
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        throw new GeminiServiceError(
          {
            code: 'INVALID_RESPONSE',
            httpStatus: 502,
            userMessage: 'The AI assistant returned an empty reply. Please try sending your question again.',
            retryable: true,
            canFallbackModel: true,
          },
          'Empty assistant reply from Gemini'
        );
      }
      return reply;
    },
  });

  return data;
}
