import { Router } from 'express';
import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { attractions, destinations } from '../db/schema.ts';
import { ensureDestinationsSeeded } from '../db/seed.ts';
import { fetchLocationWeather } from '../services/weather.ts';
import type { DestinationsTaxonomy } from '../types/travel.ts';

const router = Router();

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

let cachedTaxonomy: { data: DestinationsTaxonomy; expiresAt: number } | null = null;

async function getDestinationsTaxonomy(): Promise<DestinationsTaxonomy> {
  if (cachedTaxonomy && cachedTaxonomy.expiresAt > Date.now()) {
    return cachedTaxonomy.data;
  }

  await ensureDestinationsSeeded();

  const rows = await db
    .select({
      continent: destinations.continent,
      country: destinations.country,
      countryCode: destinations.countryCode,
      stateOrProvince: destinations.stateOrProvince,
      destinationType: destinations.destinationType,
      categories: destinations.categories,
    })
    .from(destinations);

  const continentCounts = new Map<string, number>();
  const countryMap = new Map<string, { name: string; continent: string; countryCode: string; count: number }>();
  const indiaStatesMap = new Map<string, number>();
  const categorySet = new Set<string>();
  const typeSet = new Set<string>();

  for (const row of rows) {
    if (row.continent) {
      continentCounts.set(row.continent, (continentCounts.get(row.continent) ?? 0) + 1);
    }

    if (row.country) {
      const key = `${row.country.toLowerCase()}::${row.continent.toLowerCase()}`;
      const existing = countryMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        countryMap.set(key, {
          name: row.country,
          continent: row.continent,
          countryCode: row.countryCode,
          count: 1,
        });
      }
    }

    if (row.countryCode === 'IN' && row.stateOrProvince) {
      indiaStatesMap.set(row.stateOrProvince, (indiaStatesMap.get(row.stateOrProvince) ?? 0) + 1);
    }

    if (row.destinationType) {
      typeSet.add(row.destinationType);
    }

    for (const cat of row.categories ?? []) {
      if (cat) categorySet.add(cat);
    }
  }

  const CONTINENT_ORDER = ['Asia', 'Europe', 'North America', 'South America', 'Africa', 'Oceania'];

  const data: DestinationsTaxonomy = {
    totalDestinations: rows.length,
    continents: Array.from(continentCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        const ia = CONTINENT_ORDER.indexOf(a.name);
        const ib = CONTINENT_ORDER.indexOf(b.name);
        if (ia !== -1 && ib !== -1) return ia - ib;
        return a.name.localeCompare(b.name);
      }),
    countries: Array.from(countryMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    indiaStatesAndUts: Array.from(indiaStatesMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    types: Array.from(typeSet).sort((a, b) => a.localeCompare(b)),
  };

  cachedTaxonomy = {
    data,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };

  return data;
}

router.get('/taxonomy', async (_req, res) => {
  try {
    const taxonomy = await getDestinationsTaxonomy();
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(taxonomy);
  } catch (error: unknown) {
    console.error('Error fetching destinations taxonomy:', error);
    res.status(500).json({ error: 'Unable to load destinations taxonomy.' });
  }
});

router.get('/', async (req, res) => {
  try {
    await ensureDestinationsSeeded();

    const search = String(req.query.q || '').trim().slice(0, 120);
    const continent = String(req.query.continent || '').trim();
    const country = String(req.query.country || '').trim();
    const state = String(req.query.state || '').trim();
    const category = String(req.query.category || '').trim();
    const destinationType = String(req.query.type || '').trim().toLowerCase();
    const budget = String(req.query.budget || '').trim().toLowerCase();
    const region = String(req.query.region || '').trim();

    const featuredOnly = String(req.query.featured || '') === 'true';
    const trendingOnly = String(req.query.trending || '') === 'true';
    const hiddenGemOnly = String(req.query.hiddenGem || '') === 'true';
    const indiaOnly = String(req.query.indiaOnly || '') === 'true';

    const pageRaw = Number.parseInt(String(req.query.page || '1'), 10);
    const limitRaw = Number.parseInt(String(req.query.limit || '18'), 10);
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.min(pageRaw, 500) : 1;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 48) : 18;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      const searchCond = or(
        ilike(destinations.name, pattern),
        ilike(destinations.city, pattern),
        ilike(destinations.stateOrProvince, pattern),
        ilike(destinations.country, pattern),
        ilike(destinations.continent, pattern),
        ilike(destinations.region, pattern),
        ilike(destinations.tagline, pattern),
        ilike(destinations.destinationType, pattern),
        sql`${destinations.categories}::text ILIKE ${pattern}`
      );
      if (searchCond) conditions.push(searchCond);
    }

    if (continent && continent !== 'All') {
      conditions.push(sql`lower(${destinations.continent}) = lower(${continent})`);
    }

    if (country && country !== 'All') {
      conditions.push(sql`lower(${destinations.country}) = lower(${country})`);
    }

    if (state && state !== 'All') {
      conditions.push(sql`lower(${destinations.stateOrProvince}) = lower(${state})`);
    }

    if (region && region !== 'All') {
      conditions.push(sql`lower(${destinations.region}) = lower(${region})`);
    }

    if (destinationType && destinationType !== 'all') {
      conditions.push(sql`lower(${destinations.destinationType}) = ${destinationType}`);
    }

    if (budget && budget !== 'all') {
      conditions.push(sql`lower(${destinations.budgetTier}) = ${budget}`);
    }

    if (featuredOnly) {
      conditions.push(eq(destinations.isFeatured, true));
    }

    if (trendingOnly) {
      conditions.push(eq(destinations.isTrending, true));
    }

    if (hiddenGemOnly) {
      conditions.push(
        or(eq(destinations.isHiddenGem, true), sql`${destinations.categories}::jsonb @> '["Hidden Gems"]'::jsonb`)!
      );
    }

    if (indiaOnly) {
      conditions.push(eq(destinations.countryCode, 'IN'));
    }

    if (category && category !== 'All') {
      if (category.toLowerCase() === 'hidden gems') {
        conditions.push(
          or(
            eq(destinations.isHiddenGem, true),
            sql`${destinations.categories}::jsonb @> '["Hidden Gems"]'::jsonb`
          )!
        );
      } else if (category.toLowerCase() === 'trending') {
        conditions.push(
          or(
            eq(destinations.isTrending, true),
            sql`${destinations.categories}::jsonb @> '["Trending"]'::jsonb`
          )!
        );
      } else if (category.toLowerCase() === 'popular') {
        conditions.push(
          or(
            sql`${destinations.popularityScore} >= 88`,
            sql`${destinations.categories}::jsonb @> '["Popular"]'::jsonb`
          )!
        );
      } else {
        const categoryJson = JSON.stringify([category]);
        conditions.push(
          or(
            sql`${destinations.categories}::jsonb @> ${categoryJson}::jsonb`,
            sql`lower(${destinations.destinationType}) = lower(${category})`
          )!
        );
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(destinations)
      .where(whereClause);

    const total = countResult[0]?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const items = await db
      .select()
      .from(destinations)
      .where(whereClause)
      .orderBy(desc(destinations.popularityScore), desc(destinations.isFeatured), asc(destinations.name))
      .limit(limit)
      .offset(offset);

    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({
      destinations: items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    });
  } catch (error: unknown) {
    console.error('Error listing destinations:', error);
    res.status(500).json({ error: 'Unable to load destinations catalog.' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    await ensureDestinationsSeeded();
    const slug = String(req.params.slug || '').trim();
    if (!/^[a-z0-9-]{2,160}$/i.test(slug)) {
      return res.status(400).json({ error: 'Invalid destination slug format.' });
    }

    const [dest] = await db
      .select()
      .from(destinations)
      .where(eq(destinations.slug, slug));

    if (!dest) {
      return res.status(404).json({ error: 'Destination not found.' });
    }

    const destAttractions = await db
      .select()
      .from(attractions)
      .where(eq(attractions.destinationId, dest.id));

    const weather = await fetchLocationWeather(dest.latitude, dest.longitude);

    res.json({
      destination: dest,
      attractions: destAttractions,
      weather,
    });
  } catch (error: unknown) {
    console.error('Error fetching destination detail:', error);
    res.status(500).json({ error: 'Unable to load destination details.' });
  }
});

export default router;
