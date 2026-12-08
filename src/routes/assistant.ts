import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { chatHistory, trips, userProfiles } from '../db/schema.ts';
import { type AuthRequest, requireAuth } from '../middleware/auth.ts';
import {
  GeminiServiceError,
  classifyGeminiError,
  generateAssistantReply,
  type AssistantPreferenceContext,
} from '../services/gemini.ts';
import {
  EXPLANATION_STYLES,
  PREFERRED_LANGUAGES,
  normalizeAccessibilityOptions,
  normalizeEnumValue,
  normalizeProfilePreferences,
  TRAVEL_PACES,
  BUDGET_CATEGORIES,
} from '../shared/preferences.ts';

const router = Router();

const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  sessionId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,80}$/, 'Invalid session identifier.')
    .default('default'),
  tripContextId: z.number().int().positive().nullable().optional(),
  languageOverride: z.enum(PREFERRED_LANGUAGES).optional(),
  explanationStyleOverride: z.enum(EXPLANATION_STYLES).optional(),
});

const sessionIdParamSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,80}$/, 'Invalid session identifier.');

router.get('/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawSessionId = req.query.sessionId !== undefined ? String(req.query.sessionId) : 'default';
    const parsedSession = sessionIdParamSchema.safeParse(rawSessionId);
    if (!parsedSession.success) {
      return res.status(400).json({ error: 'Invalid session identifier.' });
    }
    const sessionId = parsedSession.data;
    const recentMessages = await db
      .select()
      .from(chatHistory)
      .where(and(eq(chatHistory.userId, req.dbUser!.id), eq(chatHistory.sessionId, sessionId)))
      .orderBy(desc(chatHistory.createdAt))
      .limit(100);

    res.json({ messages: recentMessages.reverse() });
  } catch (error: unknown) {
    console.error('Error fetching chat history:', error);
    res.status(500).json({ error: 'Unable to load assistant conversation.' });
  }
});

router.post('/chat', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.dbUser!.id;
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid travel question.' });
    }

    const { message, sessionId, tripContextId, languageOverride, explanationStyleOverride } =
      parsed.data;

    const [profileRow] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    const profilePrefs = normalizeProfilePreferences(profileRow);

    const effectivePrefs: AssistantPreferenceContext = {
      language: languageOverride ?? profilePrefs.language,
      explanationStyle: explanationStyleOverride ?? profilePrefs.explanationStyle,
      preferredCurrency: profilePrefs.preferredCurrency,
      foodPreference: profilePrefs.foodPreference,
      dietaryPreferences: profilePrefs.dietaryPreferences,
      accommodationPreference: profilePrefs.accommodationPreference,
      travelPace: profilePrefs.travelPace,
      budgetCategory: profilePrefs.budgetCategory,
      accessibilityOptions: profilePrefs.accessibilityOptions,
      accessibilityNotes: profilePrefs.accessibilityNotes,
    };

    let tripSummary: string | undefined;
    if (tripContextId) {
      const [trip] = await db
        .select()
        .from(trips)
        .where(and(eq(trips.id, tripContextId), eq(trips.userId, userId)));
      if (!trip) {
        return res.status(404).json({ error: 'Referenced trip context was not found.' });
      }

      effectivePrefs.language =
        languageOverride ?? normalizeEnumValue(trip.language, PREFERRED_LANGUAGES, profilePrefs.language);
      effectivePrefs.explanationStyle =
        explanationStyleOverride ??
        normalizeEnumValue(trip.explanationStyle, EXPLANATION_STYLES, profilePrefs.explanationStyle);
      effectivePrefs.preferredCurrency = trip.currency || profilePrefs.preferredCurrency;
      effectivePrefs.foodPreference = trip.foodPref || profilePrefs.foodPreference;
      effectivePrefs.dietaryPreferences = trip.dietaryNotes || profilePrefs.dietaryPreferences;
      effectivePrefs.accommodationPreference =
        trip.accommodationPref || profilePrefs.accommodationPreference;
      effectivePrefs.travelPace = normalizeEnumValue(
        trip.travelPace,
        TRAVEL_PACES,
        profilePrefs.travelPace
      );
      effectivePrefs.budgetCategory = normalizeEnumValue(
        trip.budgetCategory,
        BUDGET_CATEGORIES,
        profilePrefs.budgetCategory
      );
      effectivePrefs.accessibilityOptions = normalizeAccessibilityOptions(trip.accessibilityOptions);
      effectivePrefs.accessibilityNotes = trip.accessibilityNotes || profilePrefs.accessibilityNotes;

      tripSummary = `Trip: ${trip.title} | Destination: ${trip.destinationName} | Dates: ${trip.departureDate} to ${trip.returnDate} | Travellers: ${trip.travellersCount} | Budget: ${trip.totalBudget} ${trip.currency} (${effectivePrefs.budgetCategory}) | Style: ${trip.travelType} | Pace: ${effectivePrefs.travelPace} | Stay: ${trip.accommodationPref} | Food: ${trip.foodPref} | Transit: ${trip.transportationPref}`;
    }

    const recentPreviousMessages = await db
      .select()
      .from(chatHistory)
      .where(and(eq(chatHistory.userId, userId), eq(chatHistory.sessionId, sessionId)))
      .orderBy(desc(chatHistory.createdAt))
      .limit(10);
    const previousMessages = recentPreviousMessages.reverse();

    const reply = await generateAssistantReply(
      previousMessages.map((m) => ({ role: m.role, content: m.content })),
      message,
      tripSummary,
      { userId },
      effectivePrefs
    );

    const [savedUserMsg] = await db
      .insert(chatHistory)
      .values({
        userId,
        sessionId,
        role: 'user',
        content: message,
        tripContextId: tripContextId ?? null,
      })
      .returning();

    const [savedAssistantMsg] = await db
      .insert(chatHistory)
      .values({
        userId,
        sessionId,
        role: 'assistant',
        content: reply,
        tripContextId: tripContextId ?? null,
      })
      .returning();

    res.json({
      userMessage: savedUserMsg,
      assistantMessage: savedAssistantMsg,
    });
  } catch (error: unknown) {
    const classified =
      error instanceof GeminiServiceError ? error : classifyGeminiError(error);
    const logFn =
      classified.code === 'CONFIG_ERROR' || classified.code === 'AUTH_ERROR'
        ? console.error
        : console.info;
    logFn(
      `[TravelMind AI] /api/assistant/chat unavailable ${JSON.stringify({
        userId,
        code: classified.code,
        httpStatus: classified.httpStatus,
      })}`
    );
    res.status(classified.httpStatus).json({
      error: classified.userMessage,
      code: classified.code,
      retryable: classified.retryable,
    });
  }
});

router.delete('/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawSessionId = req.query.sessionId !== undefined ? String(req.query.sessionId) : 'default';
    const parsedSession = sessionIdParamSchema.safeParse(rawSessionId);
    if (!parsedSession.success) {
      return res.status(400).json({ error: 'Invalid session identifier.' });
    }
    const sessionId = parsedSession.data;
    await db
      .delete(chatHistory)
      .where(and(eq(chatHistory.userId, req.dbUser!.id), eq(chatHistory.sessionId, sessionId)));

    res.json({ cleared: true });
  } catch (error: unknown) {
    console.error('Error clearing chat history:', error);
    res.status(500).json({ error: 'Unable to clear chat history.' });
  }
});

export default router;
