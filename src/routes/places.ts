import { Router } from 'express';
import { asc, desc, ilike, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { destinations } from '../db/schema.ts';
import { ensureDestinationsSeeded } from '../db/seed.ts';
import {
  autocompleteExternalPlaces,
  getExternalPlaceDetails,
  searchExternalPlaces,
} from '../services/places.ts';

const router = Router();

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

function parseOptionalCoord(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return num;
}

router.get('/autocomplete', async (req, res) => {
  try {
    await ensureDestinationsSeeded();
    const q = String(req.query.q || '').trim().slice(0, 120);
    if (q.length < 2) {
      return res.json({
        catalogMatches: [],
        external: { available: true, suggestions: [] },
      });
    }

    const lat = parseOptionalCoord(req.query.lat, -90, 90);
    const lng = parseOptionalCoord(req.query.lng, -180, 180);
    const pattern = `%${escapeLikePattern(q)}%`;

    const [catalogMatches, external] = await Promise.all([
      db
        .select({
          id: destinations.id,
          slug: destinations.slug,
          name: destinations.name,
          city: destinations.city,
          stateOrProvince: destinations.stateOrProvince,
          country: destinations.country,
          continent: destinations.continent,
          destinationType: destinations.destinationType,
          latitude: destinations.latitude,
          longitude: destinations.longitude,
        })
        .from(destinations)
        .where(
          or(
            ilike(destinations.name, pattern),
            ilike(destinations.city, pattern),
            ilike(destinations.stateOrProvince, pattern),
            ilike(destinations.country, pattern)
          )
        )
        .orderBy(desc(destinations.popularityScore), asc(destinations.name))
        .limit(6),
      autocompleteExternalPlaces({ input: q, lat, lng }),
    ]);

    res.json({
      catalogMatches,
      external,
    });
  } catch (error: unknown) {
    console.error('Error in places autocomplete:', error);
    res.status(500).json({ error: 'Unable to load place suggestions.' });
  }
});

router.get('/search', async (req, res) => {
  try {
    await ensureDestinationsSeeded();
    const q = String(req.query.q || '').trim().slice(0, 120);
    if (q.length < 2) {
      return res.status(400).json({ error: 'Please provide a search query of at least 2 characters.' });
    }

    const lat = parseOptionalCoord(req.query.lat, -90, 90);
    const lng = parseOptionalCoord(req.query.lng, -180, 180);
    const attractionsOnly = String(req.query.attractionsOnly || '') === 'true';
    const limitRaw = Number.parseInt(String(req.query.limit || '10'), 10);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 16) : 10;

    const pattern = `%${escapeLikePattern(q)}%`;
    const [catalogMatches, external] = await Promise.all([
      db
        .select({
          id: destinations.id,
          slug: destinations.slug,
          name: destinations.name,
          city: destinations.city,
          stateOrProvince: destinations.stateOrProvince,
          country: destinations.country,
          continent: destinations.continent,
          tagline: destinations.tagline,
          latitude: destinations.latitude,
          longitude: destinations.longitude,
        })
        .from(destinations)
        .where(
          or(
            ilike(destinations.name, pattern),
            ilike(destinations.city, pattern),
            ilike(destinations.stateOrProvince, pattern),
            ilike(destinations.country, pattern)
          )
        )
        .orderBy(desc(destinations.popularityScore), asc(destinations.name))
        .limit(6),
      searchExternalPlaces({
        query: q,
        lat,
        lng,
        attractionsOnly,
        limit,
      }),
    ]);

    res.json({
      query: q,
      catalogMatches,
      external,
    });
  } catch (error: unknown) {
    console.error('Error in places search:', error);
    res.status(500).json({ error: 'Unable to search places right now.' });
  }
});

router.get('/:placeId', async (req, res) => {
  try {
    const placeId = String(req.params.placeId || '').trim();
    if (!/^[A-Za-z0-9_-]{8,160}$/.test(placeId)) {
      return res.status(400).json({ error: 'Invalid place ID format.' });
    }

    const result = await getExternalPlaceDetails(placeId);
    if (!result.available && !result.place) {
      return res.status(200).json(result);
    }

    res.json(result);
  } catch (error: unknown) {
    console.error('Error in place details:', error);
    res.status(500).json({ error: 'Unable to fetch place details.' });
  }
});

export default router;
