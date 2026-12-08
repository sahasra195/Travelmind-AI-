import { Router } from 'express';
import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { destinations, itineraries, tripMemories, trips, userProfiles } from '../db/schema.ts';
import { type AuthRequest, requireAuth } from '../middleware/auth.ts';
import { GeminiServiceError, classifyGeminiError, generateTripItinerary } from '../services/gemini.ts';
import { getUsdExchangeRates, type SupportedCurrency } from '../services/currency.ts';
import {
  ACCESSIBILITY_OPTIONS,
  BUDGET_CATEGORIES,
  EXPLANATION_STYLES,
  PREFERRED_CURRENCIES,
  PREFERRED_LANGUAGES,
  TRAVEL_PACES,
  normalizeProfilePreferences,
} from '../shared/preferences.ts';
import { isSafeImageUrl } from '../utils/urlValidation.ts';

const router = Router();
const inFlightTripGenerations = new Set<number>();

function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const generateTripSchema = z.object({
  startingLocation: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  departureDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidIsoCalendarDate, 'Invalid calendar date.'),
  returnDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidIsoCalendarDate, 'Invalid calendar date.'),
  travellersCount: z.number().int().min(1).max(30),
  adultsCount: z.number().int().min(1).max(30),
  childrenCount: z.number().int().min(0).max(20),
  totalBudget: z.number().min(50).max(100000000),
  currency: z.enum(PREFERRED_CURRENCIES).default('USD'),
  travelType: z.enum(['Solo', 'Family', 'Friends', 'Couple', 'Adventure', 'Relaxation']),
  interests: z.array(z.string().trim().max(50)).max(12).default([]),
  transportationPref: z.string().trim().min(2).max(80),
  accommodationPref: z.string().trim().min(2).max(80),
  foodPref: z.string().trim().min(2).max(80),
  dietaryNotes: z.string().trim().max(240).optional(),
  accessibilityNotes: z.string().trim().max(240).optional(),
  language: z.enum(PREFERRED_LANGUAGES).optional(),
  explanationStyle: z.enum(EXPLANATION_STYLES).optional(),
  travelPace: z.enum(TRAVEL_PACES).optional(),
  budgetCategory: z.enum(BUDGET_CATEGORIES).optional(),
  accessibilityOptions: z.array(z.enum(ACCESSIBILITY_OPTIONS)).max(4).optional(),
});

const activitySchema = z.object({
  time: z.string().max(40),
  title: z.string().max(160),
  description: z.string().max(600),
  location: z.string().max(160),
  estimatedCostUsd: z.number().min(0).max(10000000),
});

const restaurantSchema = z.object({
  name: z.string().max(160),
  cuisine: z.string().max(80),
  priceRange: z.string().max(40),
  specialty: z.string().max(240),
  estimatedCostUsd: z.number().min(0).max(10000000),
});

const dayPlanSchema = z.object({
  dayNumber: z.number().int().min(1).max(30),
  dateLabel: z.string().max(80),
  themeTitle: z.string().max(160),
  morningActivities: z.array(activitySchema),
  afternoonActivities: z.array(activitySchema),
  eveningActivities: z.array(activitySchema),
  restaurants: z.array(restaurantSchema),
  accommodationSuggestion: z.string().max(400),
  transportationSuggestion: z.string().max(400),
  estimatedDayCostUsd: z.number().min(0).max(100000000),
});

const createTripSchema = generateTripSchema.extend({
  destinationId: z.number().int().positive().nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  destinationImageUrl: z
    .string()
    .max(500)
    .refine(isSafeImageUrl, 'Image URL must be an http(s) URL or local /src/assets/ path.')
    .nullable()
    .optional(),
  timezone: z.string().trim().max(64).default('UTC'),
  status: z.enum(['planned', 'ongoing', 'completed', 'cancelled', 'saved']).default('planned'),
  title: z.string().trim().min(2).max(200),
  overview: z.string().trim().min(2).max(2000),
  estimatedTotalUsd: z.number().min(0).max(100000000),
  budgetBreakdown: z.object({
    transportation: z.number().min(0).max(100000000),
    accommodation: z.number().min(0).max(100000000),
    food: z.number().min(0).max(100000000),
    activities: z.number().min(0).max(100000000),
    shopping: z.number().min(0).max(100000000),
    other: z.number().min(0).max(100000000),
  }),
  travelTips: z.array(z.string().max(400)),
  days: z.array(dayPlanSchema).min(1).max(30),
});

const patchTripSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  overview: z.string().trim().min(2).max(2000).optional(),
  status: z.enum(['planned', 'ongoing', 'completed', 'cancelled', 'saved']).optional(),
  manualStatusOverride: z.boolean().optional(),
  totalBudget: z.number().min(50).max(100000000).optional(),
  budgetBreakdown: z
    .object({
      transportation: z.number().min(0).max(100000000),
      accommodation: z.number().min(0).max(100000000),
      food: z.number().min(0).max(100000000),
      activities: z.number().min(0).max(100000000),
      shopping: z.number().min(0).max(100000000),
      other: z.number().min(0).max(100000000),
    })
    .optional(),
  days: z.array(dayPlanSchema).min(1).max(30).optional(),
});

const memorySchema = z.object({
  noteTitle: z.string().trim().min(1).max(160),
  journalEntry: z.string().trim().min(1).max(4000),
  photoDataUrl: z
    .string()
    .max(2500000)
    .refine((val) => {
      if (!val) return true;
      const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(val);
      if (!match) return false;
      const byteLength = Buffer.byteLength(match[2], 'base64');
      return byteLength > 0 && byteLength <= 1_800_000;
    }, 'Only valid base64 JPEG, PNG, or WebP images under 1.8 MB are supported.')
    .nullable()
    .optional(),
  photoCaption: z.string().trim().max(200).nullable().optional(),
  actualSpentUsd: z.number().int().min(0).max(1000000).nullable().optional(),
});

function getTodayInTimezone(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}

function resolveTripStatus(
  departureDate: string,
  returnDate: string,
  timezone: string,
  currentStatus: string,
  manualOverride: boolean
): string {
  if (manualOverride || currentStatus === 'cancelled' || currentStatus === 'saved') {
    return currentStatus;
  }
  const today = getTodayInTimezone(timezone);
  if (today < departureDate) return 'planned';
  if (today >= departureDate && today <= returnDate) return 'ongoing';
  return 'completed';
}

function inferCountryFromDestinationName(destinationName: string): string | null {
  const parts = destinationName
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 1] : null;
}

router.post('/generate', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.dbUser!.id;
  if (inFlightTripGenerations.has(userId)) {
    return res.status(429).json({
      error: 'An itinerary is already being generated for your account. Please wait for it to finish.',
      code: 'DUPLICATE_IN_FLIGHT',
      retryable: true,
    });
  }

  inFlightTripGenerations.add(userId);
  try {
    const parsed = generateTripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Please check your trip dates, budget, and location fields before generating.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (parsed.data.returnDate < parsed.data.departureDate) {
      return res.status(400).json({
        error: 'Return date must be on or after the departure date.',
        code: 'VALIDATION_ERROR',
      });
    }

    let usdEquivalentNote: string | undefined;
    if (parsed.data.currency !== 'USD') {
      const fx = await getUsdExchangeRates();
      const rate = fx.available && fx.rates ? fx.rates[parsed.data.currency as SupportedCurrency] : null;
      if (rate) {
        const usdApprox = Math.round(parsed.data.totalBudget / rate);
        usdEquivalentNote = `approximately $${usdApprox.toLocaleString()} USD (at 1 USD = ${rate.toFixed(4)} ${parsed.data.currency})`;
      }
    }

    const [profileRow] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    const profilePrefs = normalizeProfilePreferences(profileRow);

    const dietaryNotes =
      parsed.data.dietaryNotes !== undefined
        ? parsed.data.dietaryNotes || undefined
        : profilePrefs.dietaryPreferences || undefined;
    const accessibilityNotes =
      parsed.data.accessibilityNotes !== undefined
        ? parsed.data.accessibilityNotes || undefined
        : profilePrefs.accessibilityNotes || undefined;

    const effectiveLanguage = parsed.data.language ?? profilePrefs.language;
    const effectiveStyle = parsed.data.explanationStyle ?? profilePrefs.explanationStyle;
    const effectivePace = parsed.data.travelPace ?? profilePrefs.travelPace;
    const effectiveBudgetCategory = parsed.data.budgetCategory ?? profilePrefs.budgetCategory;
    const effectiveAccessibilityOptions =
      parsed.data.accessibilityOptions ?? profilePrefs.accessibilityOptions;

    const generated = await generateTripItinerary(
      {
        ...parsed.data,
        usdEquivalentNote,
        dietaryNotes,
        accessibilityNotes,
        language: effectiveLanguage,
        explanationStyle: effectiveStyle,
        travelPace: effectivePace,
        budgetCategory: effectiveBudgetCategory,
        accessibilityOptions: effectiveAccessibilityOptions,
      },
      { userId }
    );
    res.json({ generated });
  } catch (error: unknown) {
    const classified =
      error instanceof GeminiServiceError ? error : classifyGeminiError(error);
    const logFn =
      classified.code === 'CONFIG_ERROR' || classified.code === 'AUTH_ERROR'
        ? console.error
        : console.info;
    logFn(
      `[TravelMind AI] /api/trips/generate unavailable ${JSON.stringify({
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
  } finally {
    inFlightTripGenerations.delete(userId);
  }
});

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const rows = await db
      .select({
        trip: trips,
        destCountry: destinations.country,
      })
      .from(trips)
      .leftJoin(destinations, eq(trips.destinationId, destinations.id))
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.createdAt));

    const expenseRows = await db
      .select({
        tripId: tripMemories.tripId,
        totalSpentUsd: sql<number>`COALESCE(SUM(${tripMemories.actualSpentUsd}), 0)::int`,
        entryCount: sql<number>`COUNT(${tripMemories.actualSpentUsd})::int`,
      })
      .from(tripMemories)
      .where(and(eq(tripMemories.userId, userId), isNotNull(tripMemories.actualSpentUsd)))
      .groupBy(tripMemories.tripId);

    const expensesByTripId = new Map<number, number>();
    for (const row of expenseRows) {
      if (row.entryCount > 0) {
        expensesByTripId.set(row.tripId, row.totalSpentUsd);
      }
    }

    const syncedTrips = await Promise.all(
      rows.map(async ({ trip, destCountry }) => {
        const nextStatus = resolveTripStatus(
          trip.departureDate,
          trip.returnDate,
          trip.timezone,
          trip.status,
          trip.manualStatusOverride
        );
        let baseTrip = trip;
        if (nextStatus !== trip.status) {
          await db
            .update(trips)
            .set({ status: nextStatus, updatedAt: new Date() })
            .where(and(eq(trips.id, trip.id), eq(trips.userId, userId)));
          baseTrip = { ...trip, status: nextStatus };
        }
        return {
          ...baseTrip,
          destinationCountry: destCountry || inferCountryFromDestinationName(baseTrip.destinationName),
          actualExpensesUsd: expensesByTripId.has(baseTrip.id)
            ? expensesByTripId.get(baseTrip.id)!
            : null,
        };
      })
    );

    res.json({ trips: syncedTrips });
  } catch (error: unknown) {
    console.error('Error fetching user trips:', error);
    res.status(500).json({ error: 'Unable to fetch your trips.' });
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createTripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid trip data.',
        details: parsed.error.flatten(),
      });
    }

    const d = parsed.data;
    const userId = req.dbUser!.id;

    if (d.returnDate < d.departureDate) {
      return res.status(400).json({ error: 'Return date must be on or after departure date.' });
    }

    if (d.destinationId) {
      const [destExists] = await db
        .select({ id: destinations.id })
        .from(destinations)
        .where(eq(destinations.id, d.destinationId));
      if (!destExists) {
        return res.status(400).json({ error: 'Referenced destination does not exist.' });
      }
    }

    const initialStatus =
      d.status === 'saved'
        ? 'saved'
        : resolveTripStatus(d.departureDate, d.returnDate, d.timezone, d.status, false);

    const createdTrip = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(trips)
        .values({
          userId,
          destinationId: d.destinationId ?? null,
          title: d.title,
          startingLocation: d.startingLocation,
          destinationName: d.destination,
          destinationLat: d.destinationLat ?? null,
          destinationLng: d.destinationLng ?? null,
          destinationImageUrl: d.destinationImageUrl ?? null,
          departureDate: d.departureDate,
          returnDate: d.returnDate,
          timezone: d.timezone,
          travellersCount: d.travellersCount,
          adultsCount: d.adultsCount,
          childrenCount: d.childrenCount,
          totalBudget: Math.round(d.totalBudget),
          currency: d.currency,
          travelType: d.travelType,
          interests: d.interests,
          transportationPref: d.transportationPref,
          accommodationPref: d.accommodationPref,
          foodPref: d.foodPref,
          language: d.language ?? 'English',
          explanationStyle: d.explanationStyle ?? 'Standard',
          travelPace: d.travelPace ?? 'Balanced',
          budgetCategory: d.budgetCategory ?? 'Moderate',
          accessibilityOptions: d.accessibilityOptions ?? [],
          accessibilityNotes: d.accessibilityNotes ?? '',
          dietaryNotes: d.dietaryNotes ?? '',
          status: initialStatus,
          manualStatusOverride: d.status === 'saved',
          overview: d.overview,
          estimatedTotalUsd: Math.round(d.estimatedTotalUsd),
          budgetBreakdown: d.budgetBreakdown,
          travelTips: d.travelTips,
        })
        .returning();

      if (d.days.length > 0) {
        await tx.insert(itineraries).values(
          d.days.map((day) => ({
            tripId: inserted.id,
            dayNumber: day.dayNumber,
            dateLabel: day.dateLabel,
            themeTitle: day.themeTitle,
            morningActivities: day.morningActivities,
            afternoonActivities: day.afternoonActivities,
            eveningActivities: day.eveningActivities,
            restaurants: day.restaurants,
            accommodationSuggestion: day.accommodationSuggestion,
            transportationSuggestion: day.transportationSuggestion,
            estimatedDayCostUsd: Math.round(day.estimatedDayCostUsd),
          }))
        );
      }

      return inserted;
    });

    res.status(201).json({ trip: createdTrip });
  } catch (error: unknown) {
    console.error('Error saving trip:', error);
    res.status(500).json({ error: 'Failed to save trip to database.' });
  }
});

router.get('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip identifier.' });
    }

    const [row] = await db
      .select({
        trip: trips,
        destCountry: destinations.country,
      })
      .from(trips)
      .leftJoin(destinations, eq(trips.destinationId, destinations.id))
      .where(and(eq(trips.id, tripId), eq(trips.userId, req.dbUser!.id)));

    if (!row) {
      return res.status(404).json({ error: 'Trip not found.' });
    }

    const trip = row.trip;
    const nextStatus = resolveTripStatus(
      trip.departureDate,
      trip.returnDate,
      trip.timezone,
      trip.status,
      trip.manualStatusOverride
    );
    if (nextStatus !== trip.status) {
      await db
        .update(trips)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(and(eq(trips.id, trip.id), eq(trips.userId, req.dbUser!.id)));
      trip.status = nextStatus;
    }

    const days = await db
      .select()
      .from(itineraries)
      .where(eq(itineraries.tripId, trip.id))
      .orderBy(asc(itineraries.dayNumber));

    const memories = await db
      .select()
      .from(tripMemories)
      .where(and(eq(tripMemories.tripId, trip.id), eq(tripMemories.userId, req.dbUser!.id)))
      .orderBy(desc(tripMemories.createdAt));

    const expenseMemories = memories.filter(
      (m) => typeof m.actualSpentUsd === 'number' && Number.isFinite(m.actualSpentUsd)
    );
    const actualExpensesUsd =
      expenseMemories.length > 0
        ? expenseMemories.reduce((sum, m) => sum + (m.actualSpentUsd || 0), 0)
        : null;

    res.json({
      trip: {
        ...trip,
        destinationCountry: row.destCountry || inferCountryFromDestinationName(trip.destinationName),
        actualExpensesUsd,
      },
      days,
      memories,
    });
  } catch (error: unknown) {
    console.error('Error loading trip details:', error);
    res.status(500).json({ error: 'Unable to load trip details.' });
  }
});

router.patch('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip identifier.' });
    }

    const parsed = patchTripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid update payload.',
        details: parsed.error.flatten(),
      });
    }

    const [existing] = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, req.dbUser!.id)));

    if (!existing) {
      return res.status(404).json({ error: 'Trip not found.' });
    }

    const p = parsed.data;
    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(trips)
        .set({
          ...(p.title !== undefined ? { title: p.title } : {}),
          ...(p.overview !== undefined ? { overview: p.overview } : {}),
          ...(p.status !== undefined
            ? {
                status: p.status,
                manualStatusOverride:
                  p.manualStatusOverride !== undefined ? p.manualStatusOverride : true,
              }
            : {}),
          ...(p.totalBudget !== undefined ? { totalBudget: Math.round(p.totalBudget) } : {}),
          ...(p.budgetBreakdown !== undefined
            ? {
                budgetBreakdown: p.budgetBreakdown,
                estimatedTotalUsd: Math.round(
                  p.budgetBreakdown.transportation +
                    p.budgetBreakdown.accommodation +
                    p.budgetBreakdown.food +
                    p.budgetBreakdown.activities +
                    p.budgetBreakdown.shopping +
                    p.budgetBreakdown.other
                ),
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(trips.id, tripId), eq(trips.userId, req.dbUser!.id)))
        .returning();

      let savedDays: (typeof itineraries.$inferSelect)[] = [];
      if (p.days) {
        await tx.delete(itineraries).where(eq(itineraries.tripId, tripId));
        if (p.days.length > 0) {
          savedDays = await tx
            .insert(itineraries)
            .values(
              p.days.map((day) => ({
                tripId,
                dayNumber: day.dayNumber,
                dateLabel: day.dateLabel,
                themeTitle: day.themeTitle,
                morningActivities: day.morningActivities,
                afternoonActivities: day.afternoonActivities,
                eveningActivities: day.eveningActivities,
                restaurants: day.restaurants,
                accommodationSuggestion: day.accommodationSuggestion,
                transportationSuggestion: day.transportationSuggestion,
                estimatedDayCostUsd: Math.round(day.estimatedDayCostUsd),
              }))
            )
            .returning();
        } else {
          savedDays = [];
        }
      } else {
        savedDays = await tx
          .select()
          .from(itineraries)
          .where(eq(itineraries.tripId, tripId))
          .orderBy(asc(itineraries.dayNumber));
      }

      return { trip: updated, days: savedDays };
    });

    res.json(result);
  } catch (error: unknown) {
    console.error('Error updating trip:', error);
    res.status(500).json({ error: 'Unable to update trip.' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip identifier.' });
    }

    const deleted = await db
      .delete(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, req.dbUser!.id)))
      .returning();

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Trip not found.' });
    }

    res.json({ deleted: true });
  } catch (error: unknown) {
    console.error('Error deleting trip:', error);
    res.status(500).json({ error: 'Unable to delete trip.' });
  }
});

router.post('/:id/memories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip identifier.' });
    }

    const parsed = memorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid travel memory entry.' });
    }

    const [trip] = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, req.dbUser!.id)));

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found.' });
    }

    const [memory] = await db
      .insert(tripMemories)
      .values({
        tripId,
        userId: req.dbUser!.id,
        noteTitle: parsed.data.noteTitle,
        journalEntry: parsed.data.journalEntry,
        photoDataUrl: parsed.data.photoDataUrl ?? null,
        photoCaption: parsed.data.photoCaption ?? null,
        actualSpentUsd: parsed.data.actualSpentUsd ?? null,
      })
      .returning();

    res.status(201).json({ memory });
  } catch (error: unknown) {
    console.error('Error creating trip memory:', error);
    res.status(500).json({ error: 'Unable to save travel memory.' });
  }
});

router.delete('/:id/memories/:memoryId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    const memoryId = Number(req.params.memoryId);
    if (!Number.isInteger(tripId) || tripId <= 0 || !Number.isInteger(memoryId) || memoryId <= 0) {
      return res.status(400).json({ error: 'Invalid identifier.' });
    }

    const deleted = await db
      .delete(tripMemories)
      .where(
        and(
          eq(tripMemories.id, memoryId),
          eq(tripMemories.tripId, tripId),
          eq(tripMemories.userId, req.dbUser!.id)
        )
      )
      .returning();

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Memory not found.' });
    }

    res.json({ deleted: true });
  } catch (error: unknown) {
    console.error('Error deleting memory:', error);
    res.status(500).json({ error: 'Unable to delete travel memory.' });
  }
});

export default router;
