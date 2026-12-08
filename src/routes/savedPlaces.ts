import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { attractions, destinations, savedPlaces } from '../db/schema.ts';
import { type AuthRequest, requireAuth } from '../middleware/auth.ts';
import { isSafeImageUrl } from '../utils/urlValidation.ts';

const router = Router();

const createSavedSchema = z.object({
  placeType: z.enum(['destination', 'attraction']),
  destinationId: z.number().int().positive().nullable().optional(),
  attractionId: z.number().int().positive().nullable().optional(),
  placeName: z.string().trim().min(1).max(160),
  countryOrCity: z.string().trim().min(1).max(160),
  imageUrl: z
    .string()
    .max(500)
    .refine(isSafeImageUrl, 'Image URL must be an http(s) URL or local /src/assets/ path.')
    .nullable()
    .optional(),
  notes: z.string().max(500).optional(),
});

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: savedPlaces.id,
        userId: savedPlaces.userId,
        placeType: savedPlaces.placeType,
        destinationId: savedPlaces.destinationId,
        attractionId: savedPlaces.attractionId,
        placeName: savedPlaces.placeName,
        countryOrCity: savedPlaces.countryOrCity,
        imageUrl: savedPlaces.imageUrl,
        notes: savedPlaces.notes,
        createdAt: savedPlaces.createdAt,
        destinationSlug: destinations.slug,
      })
      .from(savedPlaces)
      .leftJoin(destinations, eq(savedPlaces.destinationId, destinations.id))
      .where(eq(savedPlaces.userId, req.dbUser!.id))
      .orderBy(desc(savedPlaces.createdAt));

    res.json({ savedPlaces: rows });
  } catch (error: unknown) {
    console.error('Error fetching saved places:', error);
    res.status(500).json({ error: 'Unable to load saved places.' });
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createSavedSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid saved place data.' });
    }

    const d = parsed.data;
    const userId = req.dbUser!.id;

    if (d.destinationId) {
      const [destExists] = await db
        .select({ id: destinations.id })
        .from(destinations)
        .where(eq(destinations.id, d.destinationId));
      if (!destExists) {
        return res.status(400).json({ error: 'Referenced destination does not exist.' });
      }
    }

    if (d.attractionId) {
      const [attrExists] = await db
        .select({ id: attractions.id, destinationId: attractions.destinationId })
        .from(attractions)
        .where(eq(attractions.id, d.attractionId));
      if (!attrExists) {
        return res.status(400).json({ error: 'Referenced attraction does not exist.' });
      }
      if (d.destinationId && attrExists.destinationId !== d.destinationId) {
        return res.status(400).json({ error: 'Attraction does not belong to the specified destination.' });
      }
    }

    const existing = await db
      .select()
      .from(savedPlaces)
      .where(
        and(
          eq(savedPlaces.userId, userId),
          eq(savedPlaces.placeType, d.placeType),
          eq(savedPlaces.placeName, d.placeName)
        )
      );

    if (existing.length > 0) {
      return res.json({ savedPlace: existing[0], alreadySaved: true });
    }

    const [created] = await db
      .insert(savedPlaces)
      .values({
        userId,
        placeType: d.placeType,
        destinationId: d.destinationId ?? null,
        attractionId: d.attractionId ?? null,
        placeName: d.placeName,
        countryOrCity: d.countryOrCity,
        imageUrl: d.imageUrl ?? null,
        notes: d.notes ?? '',
      })
      .returning();

    res.status(201).json({ savedPlace: created });
  } catch (error: unknown) {
    console.error('Error saving place:', error);
    res.status(500).json({ error: 'Unable to save place.' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid identifier.' });
    }

    const deleted = await db
      .delete(savedPlaces)
      .where(and(eq(savedPlaces.id, id), eq(savedPlaces.userId, req.dbUser!.id)))
      .returning();

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Saved place not found.' });
    }

    res.json({ deleted: true });
  } catch (error: unknown) {
    console.error('Error removing saved place:', error);
    res.status(500).json({ error: 'Unable to remove saved place.' });
  }
});

export default router;
