import { inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { attractions, destinations } from './schema.ts';
import { INDIA_DESTINATIONS } from './seedData/indiaDestinations.ts';
import { WORLD_WEST_DESTINATIONS } from './seedData/worldEuropeAmericasOceania.ts';
import { WORLD_EAST_DESTINATIONS } from './seedData/worldAsiaAfrica.ts';
import type { SeedDestination } from './seedData/types.ts';

// Preserves original local asset paths, copy, and curated multi-attraction arrays for the 12 original slugs
const FLAGSHIP_OVERRIDES: Record<string, Partial<SeedDestination>> = {
  'kyoto-japan': {
    imageUrl: '/src/assets/images/dest_kyoto_sanctuary_1796288543212.jpg',
    visualAccent: '#0284C7',
    description:
      'Kyoto blends living imperial heritage with tranquil Zen gardens, lantern-lit alleys in Gion, and remarkable seasonal cuisine. Ideal for cultural immersion, photography, and thoughtful slow travel.',
    travelTips: [
      'Visit Fushimi Inari and Arashiyama Bamboo Grove before 7:30 AM to beat tour crowds.',
      'Purchase an ICOCA or Suica transit card for seamless buses and subways.',
      'Reserve popular kaiseki dinners and Nishiki food tours at least two weeks ahead.',
    ],
    nearbyPlaces: ['Nara Deer Park (45 min)', 'Osaka Culinary District (30 min)', 'Uji Tea Valley (25 min)'],
    recommendedActivities: [
      'Dawn walk through Fushimi Inari torii gates',
      'Traditional matcha ceremony in Uji',
      'Philosopher’s Path cycling route',
      'Evening stroll in historic Gion',
    ],
    attractions: [
      {
        name: 'Fushimi Inari Taisha',
        category: 'Historical',
        description: 'Iconic mountain shrine trail lined with thousands of vermilion torii gates.',
        estimatedCostUsd: 0,
        recommendedDuration: '2–3 hours',
        latitude: 34.9671,
        longitude: 135.7727,
        address: '68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto',
        bestTime: 'Early morning',
      },
      {
        name: 'Kiyomizu-dera Temple',
        category: 'Historical',
        description: 'UNESCO hillside wooden temple offering sweeping views across Kyoto.',
        estimatedCostUsd: 4,
        recommendedDuration: '1.5 hours',
        latitude: 34.9949,
        longitude: 135.785,
        address: '1-294 Kiyomizu, Higashiyama Ward, Kyoto',
        bestTime: 'Late afternoon',
      },
      {
        name: 'Arashiyama Bamboo Grove',
        category: 'Nature',
        description: 'Towering emerald bamboo stalks bordering Tenryu-ji Temple and Katsura River.',
        estimatedCostUsd: 0,
        recommendedDuration: '1.5 hours',
        latitude: 35.0168,
        longitude: 135.6713,
        address: 'Sagaogurayama Tabuchiyamacho, Ukyo Ward, Kyoto',
        bestTime: 'Sunrise',
      },
    ],
  },
  'interlaken-switzerland': {
    imageUrl: '/src/assets/images/dest_swiss_alps_1796288542819.jpg',
    visualAccent: '#2563EB',
    description:
      'Nestled between Lake Thun and Lake Brienz, Interlaken is Switzerland’s alpine adventure capital with cogwheel railways, panoramic ridge trails, and storybook villages like Lauterbrunnen.',
    travelTips: [
      'A Swiss Half Fare Card pays for itself quickly if taking Jungfraujoch or Schilthorn lifts.',
      'Pack windproof layers year-round; alpine weather shifts rapidly above 2,000m.',
      'Stay in Lauterbrunnen or Grindelwald for immediate trailhead access.',
    ],
    nearbyPlaces: ['Lauterbrunnen Valley (20 min)', 'Grindelwald First (35 min)', 'Lake Brienz Cruise'],
    recommendedActivities: [
      'Panoramic train ride to Jungfraujoch',
      'Kayaking on turquoise Lake Brienz',
      'Ridge hike from Mannlichen to Kleine Scheidegg',
      'Tandem paragliding over the valley',
    ],
    attractions: [
      {
        name: 'Harder Kulm Viewpoint',
        category: 'Nature',
        description: 'Funicular summit platform overlooking both Lake Thun and Lake Brienz.',
        estimatedCostUsd: 42,
        recommendedDuration: '2 hours',
        latitude: 46.6981,
        longitude: 7.8519,
        address: 'Harderbahn, 3800 Unterseen, Switzerland',
        bestTime: 'Sunset',
      },
      {
        name: 'Lauterbrunnen 72 Waterfalls',
        category: 'Nature',
        description: 'Glacial U-shaped valley famed for Staubbach Falls and cliffside meadows.',
        estimatedCostUsd: 12,
        recommendedDuration: '3 hours',
        latitude: 46.5935,
        longitude: 7.9091,
        address: '3822 Lauterbrunnen, Switzerland',
        bestTime: 'Morning',
      },
      {
        name: 'Lake Brienz Promenade',
        category: 'Nature',
        description: 'Crystal-clear turquoise alpine lake ideal for paddleboarding and steamer cruises.',
        estimatedCostUsd: 35,
        recommendedDuration: '2.5 hours',
        latitude: 46.7261,
        longitude: 7.972,
        address: '3855 Brienz, Switzerland',
        bestTime: 'Midday',
      },
    ],
  },
  'santorini-greece': {
    imageUrl: '/src/assets/images/dest_santorini_blue_1796288543473.jpg',
    visualAccent: '#38BDF8',
    description:
      'Santorini delivers iconic Cycladic architecture, volcanic black-sand beaches, ancient Akrotiri ruins, and clifftop sunset dining overlooking the Aegean Sea.',
    travelTips: [
      'Book shoulder-season stays in May or September for warm seas and gentler prices.',
      'Walk the Fira-to-Oia caldera cliff trail early in the morning before midday sun.',
      'Explore quieter inland villages like Pyrgos and Megalochori for authentic tavernas.',
    ],
    nearbyPlaces: ['Naxos Island (2 hr ferry)', 'Milos Volcanic Coast', 'Ios Island'],
    recommendedActivities: [
      'Catamaran sail through the volcanic caldera',
      'Fira to Oia coastal ridge hike',
      'Assyrtiko volcanic vineyard tasting',
      'Archaeological tour of Ancient Akrotiri',
    ],
    attractions: [
      {
        name: 'Oia Cliffside Promenade',
        category: 'Scenic',
        description: 'Iconic marble paths, blue-domed chapels, and sweeping Aegean vistas.',
        estimatedCostUsd: 0,
        recommendedDuration: '2 hours',
        latitude: 36.4618,
        longitude: 25.3753,
        address: 'Oia 847 02, Greece',
        bestTime: 'Morning or Sunset',
      },
      {
        name: 'Akrotiri Archaeological Site',
        category: 'Historical',
        description: 'Remarkably preserved Bronze Age Minoan settlement buried by volcanic ash.',
        estimatedCostUsd: 14,
        recommendedDuration: '1.5 hours',
        latitude: 36.3517,
        longitude: 25.4036,
        address: 'Akrotiri 847 00, Greece',
        bestTime: 'Morning',
      },
      {
        name: 'Red Beach & Caldera Bay',
        category: 'Beach',
        description: 'Dramatic rust-red volcanic cliffs plunging into clear Mediterranean waters.',
        estimatedCostUsd: 0,
        recommendedDuration: '2 hours',
        latitude: 36.3484,
        longitude: 25.3948,
        address: 'Akrotiri Peninsula, Santorini',
        bestTime: 'Late morning',
      },
    ],
  },
  'ubud-bali': {
    imageUrl: '/src/assets/images/dest_bali_terraces_1796288543971.jpg',
    visualAccent: '#0EA5E9',
    description:
      'Ubud anchors Bali’s cultural and natural heartland with terraced emerald valleys, artisan woodcarving studios, volcanic sunrises, and vibrant farm-to-table dining at accessible daily budgets.',
    travelTips: [
      'Hire a local licensed driver for day loops to waterfalls and temples outside central Ubud.',
      'Carry small Rupiah notes for temple sarong rentals and rural warung cafés.',
      'Schedule Campuhan Ridge Walk at dawn for cool air and golden valley mist.',
    ],
    nearbyPlaces: ['Sidemen Rice Valley (50 min)', 'Nusa Penida Island', 'Mount Batur Caldera'],
    recommendedActivities: [
      'Sunrise trek at Tegallalang Rice Terraces',
      'Balinese culinary market & cooking workshop',
      'Water purification visit at Tirta Empul',
      'Mount Batur volcanic crater hike',
    ],
    attractions: [
      {
        name: 'Tegallalang Rice Terraces',
        category: 'Nature',
        description: 'UNESCO-recognized subak irrigation terraces carved into lush valley slopes.',
        estimatedCostUsd: 4,
        recommendedDuration: '2 hours',
        latitude: -8.4312,
        longitude: 115.2793,
        address: 'Jl. Raya Tegallalang, Gianyar, Bali',
        bestTime: '6:30 AM – 8:30 AM',
      },
      {
        name: 'Campuhan Ridge Walk',
        category: 'Nature',
        description: 'Paved hilltop trail overlooking tropical river gorges and palm-lined ridges.',
        estimatedCostUsd: 0,
        recommendedDuration: '1.5 hours',
        latitude: -8.5037,
        longitude: 115.2546,
        address: 'Kelusa, Payangan, Ubud, Bali',
        bestTime: 'Sunrise',
      },
      {
        name: 'Tirta Empul Water Temple',
        category: 'Historical',
        description: '10th-century sacred mountain spring temple surrounded by shaded courtyards.',
        estimatedCostUsd: 5,
        recommendedDuration: '1.5 hours',
        latitude: -8.4157,
        longitude: 115.3156,
        address: 'Tampaksiring, Gianyar, Bali',
        bestTime: 'Morning',
      },
    ],
  },
  'banff-canada': {
    imageUrl: '/src/assets/images/dest_banff_lake_1796288546071.jpg',
    visualAccent: '#0284C7',
    description:
      'Canada’s flagship mountain sanctuary offers unforgettable glacial lakes, scenic Icefields Parkway drives, canoeing at sunrise, and crisp alpine air suited for solo hikers and families alike.',
    travelTips: [
      'Reserve Parks Canada shuttle tickets early for Moraine Lake, as private vehicles are restricted.',
      'Purchase a Parks Canada Discovery Pass ahead of arrival to speed up park entry.',
      'Carry bear spray and check trail advisories at the Banff Visitor Centre.',
    ],
    nearbyPlaces: ['Lake Louise (40 min)', 'Yoho Emerald Lake (55 min)', 'Jasper Icefields Parkway'],
    recommendedActivities: [
      'Canoeing across Moraine Lake',
      'Scenic drive along the Icefields Parkway',
      'Banff Gondola ascent to Sulphur Mountain',
      'Johnston Canyon waterfall catwalk trail',
    ],
    attractions: [
      {
        name: 'Moraine Lake & Rockpile Trail',
        category: 'Nature',
        description: 'Glacially fed lake glowing vivid cerulean beneath the Valley of the Ten Peaks.',
        estimatedCostUsd: 12,
        recommendedDuration: '2.5 hours',
        latitude: 51.3217,
        longitude: -116.186,
        address: 'Moraine Lake Rd, Improvement District No. 9, AB',
        bestTime: 'Early morning',
      },
      {
        name: 'Lake Louise Shoreline',
        category: 'Nature',
        description: 'Iconic alpine lake framed by Victoria Glacier and pine-clad slopes.',
        estimatedCostUsd: 12,
        recommendedDuration: '2 hours',
        latitude: 51.4167,
        longitude: -116.2167,
        address: 'Lake Louise, AB T0L 1E0, Canada',
        bestTime: 'Sunrise',
      },
      {
        name: 'Johnston Canyon',
        category: 'Adventure',
        description: 'Suspended steel walkways winding past limestone waterfalls and deep pools.',
        estimatedCostUsd: 0,
        recommendedDuration: '2 hours',
        latitude: 51.2454,
        longitude: -115.8396,
        address: 'Bow Valley Pkwy, Banff, AB',
        bestTime: 'Morning',
      },
    ],
  },
  'amalfi-coast-italy': {
    imageUrl: '/src/assets/images/hero_coastal_voyage_1796288543036.jpg',
    visualAccent: '#2563EB',
    description:
      'Stretching from Positano to Ravello, the Amalfi Coast pairs dramatic vertical coastlines with family-run trattorias, scenic coastal ferries, and timeless Mediterranean charm.',
    travelTips: [
      'Travel between towns by coastal ferry rather than driving narrow cliffside roads.',
      'Base yourself in Praiano or Minori for calmer stays and easy bus/ferry access.',
      'Hike the Path of the Gods (Sentiero degli Dei) from Bomerano toward Positano.',
    ],
    nearbyPlaces: ['Capri Island (45 min ferry)', 'Pompeii Ruins (55 min)', 'Ravello Gardens'],
    recommendedActivities: [
      'Path of the Gods clifftop trail',
      'Private or small-group boat tour along Positano coves',
      'Villa Cimbrone Terrace of Infinity in Ravello',
      'Fresh seafood dining in Cetara',
    ],
    attractions: [
      {
        name: 'Sentiero degli Dei (Path of the Gods)',
        category: 'Adventure',
        description: 'High-altitude coastal footpath linking Bomerano to Nocelle above Positano.',
        estimatedCostUsd: 0,
        recommendedDuration: '3.5 hours',
        latitude: 40.6258,
        longitude: 14.5137,
        address: 'Via Sentiero degli Dei, Agerola, Italy',
        bestTime: 'Morning',
      },
      {
        name: 'Villa Cimbrone Gardens',
        category: 'Historical',
        description: 'Historic cliffside estate famed for marble terraces and panoramic sea views.',
        estimatedCostUsd: 11,
        recommendedDuration: '1.5 hours',
        latitude: 40.6468,
        longitude: 14.6111,
        address: 'Via Santa Chiara 26, 84010 Ravello SA, Italy',
        bestTime: 'Late afternoon',
      },
    ],
  },
  'lisbon-portugal': {
    attractions: [
      {
        name: 'Alfama Historic Quarter',
        category: 'Historical',
        description: 'Maze of Moorish-era alleyways, azulejo-clad houses, and Fado music venues.',
        estimatedCostUsd: 0,
        recommendedDuration: '2.5 hours',
        latitude: 38.7117,
        longitude: -9.1303,
        address: 'Alfama, 1100 Lisbon, Portugal',
        bestTime: 'Morning',
      },
      {
        name: 'Jerónimos Monastery',
        category: 'Historical',
        description: 'Manueline limestone masterpiece celebrating Portugal’s Age of Discovery.',
        estimatedCostUsd: 13,
        recommendedDuration: '1.5 hours',
        latitude: 38.6979,
        longitude: -9.2067,
        address: 'Praça do Império, 1400-206 Lisboa',
        bestTime: '9:30 AM',
      },
    ],
  },
  'reykjavik-iceland': {
    attractions: [
      {
        name: 'Hallgrímskirkja & Skólavörðustígur',
        category: 'Scenic',
        description: 'Basalt-column inspired Lutheran church with panoramic tower views.',
        estimatedCostUsd: 10,
        recommendedDuration: '1 hour',
        latitude: 64.1417,
        longitude: -21.9266,
        address: 'Hallgrímstorg 1, 101 Reykjavík',
        bestTime: 'Mid-morning',
      },
      {
        name: 'Gullfoss Waterfall',
        category: 'Nature',
        description: 'Two-tiered glacial cascade plunging into a rugged volcanic canyon.',
        estimatedCostUsd: 0,
        recommendedDuration: '1 hour',
        latitude: 64.3271,
        longitude: -20.1199,
        address: 'Gullfoss, 806 Bláskógabyggð, Iceland',
        bestTime: 'Afternoon',
      },
    ],
  },
  'hanoi-vietnam': {
    attractions: [
      {
        name: 'Hoan Kiem Lake & Ngoc Son Temple',
        category: 'Historical',
        description: 'Tranquil emerald lake at the heart of Hanoi’s Old Quarter.',
        estimatedCostUsd: 2,
        recommendedDuration: '1.5 hours',
        latitude: 21.0288,
        longitude: 105.8525,
        address: 'Hoan Kiem District, Hanoi',
        bestTime: '7:00 AM',
      },
      {
        name: 'Trang An Scenic Landscape Complex',
        category: 'Nature',
        description: 'UNESCO karst river network navigable by traditional hand-rowed sampans.',
        estimatedCostUsd: 11,
        recommendedDuration: '3 hours',
        latitude: 20.2506,
        longitude: 105.9372,
        address: 'Hoa Lu, Ninh Binh, Vietnam',
        bestTime: '8:00 AM',
      },
    ],
  },
  'cusco-peru': {
    attractions: [
      {
        name: 'Sacsayhuamán Citadel',
        category: 'Historical',
        description: 'Monumental dry-stone Inca fortress overlooking Cusco’s red-tiled rooftops.',
        estimatedCostUsd: 20,
        recommendedDuration: '2 hours',
        latitude: -13.5098,
        longitude: -71.9817,
        address: 'Cusco 08002, Peru',
        bestTime: 'Morning',
      },
      {
        name: 'Ollantaytambo Archaeological Park',
        category: 'Historical',
        description: 'Living Inca town anchored by steep stone terraces and river canyons.',
        estimatedCostUsd: 18,
        recommendedDuration: '2.5 hours',
        latitude: -13.2584,
        longitude: -72.2633,
        address: 'Ollantaytambo 08676, Peru',
        bestTime: 'Morning',
      },
    ],
  },
  'queenstown-new-zealand': {
    attractions: [
      {
        name: 'Bob’s Peak Skyline Gondola',
        category: 'Scenic',
        description: 'Steep cableway rising above Queenstown Bay and Lake Wakatipu.',
        estimatedCostUsd: 38,
        recommendedDuration: '2 hours',
        latitude: -45.0265,
        longitude: 168.6538,
        address: 'Brecon St, Queenstown 9300',
        bestTime: 'Late afternoon',
      },
      {
        name: 'Queenstown Gardens Peninsula',
        category: 'Nature',
        description: 'Botanical lakeside trail surrounded by alpine reflections and cedar groves.',
        estimatedCostUsd: 0,
        recommendedDuration: '1 hour',
        latitude: -45.0365,
        longitude: 168.6596,
        address: 'Park St, Queenstown 9300',
        bestTime: 'Morning',
      },
    ],
  },
  'kotor-montenegro': {
    attractions: [
      {
        name: 'Kotor Old Town & San Giovanni Fortress',
        category: 'Historical',
        description: 'UNESCO Venetian fortifications ascending 1,350 stone steps above the bay.',
        estimatedCostUsd: 9,
        recommendedDuration: '2.5 hours',
        latitude: 42.4241,
        longitude: 18.7734,
        address: 'Stari Grad, Kotor 85330, Montenegro',
        bestTime: '7:00 AM',
      },
      {
        name: 'Perast & Our Lady of the Rocks',
        category: 'Beach',
        description: 'Baroque waterfront town facing twin tranquil islets in the bay.',
        estimatedCostUsd: 6,
        recommendedDuration: '2 hours',
        latitude: 42.4867,
        longitude: 18.6889,
        address: 'Perast 85336, Montenegro',
        bestTime: 'Afternoon',
      },
    ],
  },
};

function buildGlobalCatalog(): SeedDestination[] {
  const combined = [...INDIA_DESTINATIONS, ...WORLD_WEST_DESTINATIONS, ...WORLD_EAST_DESTINATIONS];
  const deduped = new Map<string, SeedDestination>();

  for (const item of combined) {
    if (deduped.has(item.slug)) continue;
    const override = FLAGSHIP_OVERRIDES[item.slug];
    if (override) {
      deduped.set(item.slug, {
        ...item,
        ...override,
        attractions: override.attractions ?? item.attractions,
      });
    } else {
      deduped.set(item.slug, item);
    }
  }

  return Array.from(deduped.values());
}

export const GLOBAL_SEED_DESTINATIONS = buildGlobalCatalog();

let seedPromise: Promise<void> | null = null;

export async function ensureDestinationsSeeded() {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      const targetCount = GLOBAL_SEED_DESTINATIONS.length;
      const statsRes = await db
        .select({
          total: sql<number>`count(*)::int`,
          missingTaxonomy: sql<number>`count(*) filter (where ${destinations.continent} = '' or ${destinations.countryCode} = '')::int`,
        })
        .from(destinations);

      const existingCount = statsRes[0]?.total ?? 0;
      const missingTaxonomy = statsRes[0]?.missingTaxonomy ?? 0;

      if (existingCount >= targetCount && missingTaxonomy === 0) {
        return;
      }

      // Upsert in chunks so existing row IDs, trips, and saved_places foreign keys remain intact
      const chunkSize = 50;
      const slugToId = new Map<string, number>();

      for (let i = 0; i < GLOBAL_SEED_DESTINATIONS.length; i += chunkSize) {
        const chunk = GLOBAL_SEED_DESTINATIONS.slice(i, i + chunkSize);
        const upserted = await db
          .insert(destinations)
          .values(
            chunk.map((item) => ({
              slug: item.slug,
              name: item.name,
              continent: item.continent,
              country: item.country,
              countryCode: item.countryCode,
              stateOrProvince: item.stateOrProvince,
              city: item.city,
              region: item.region,
              destinationType: item.destinationType,
              tagline: item.tagline,
              description: item.description,
              categories: item.categories,
              budgetTier: item.budgetTier,
              avgDailyCostUsd: item.avgDailyCostUsd,
              bestTimeToVisit: item.bestTimeToVisit,
              latitude: item.latitude,
              longitude: item.longitude,
              imageUrl: item.imageUrl,
              visualAccent: item.visualAccent,
              travelTips: item.travelTips,
              nearbyPlaces: item.nearbyPlaces,
              recommendedActivities: item.recommendedActivities,
              isFeatured: item.isFeatured,
              isTrending: item.isTrending,
              isHiddenGem: item.isHiddenGem,
              popularityScore: item.popularityScore,
            }))
          )
          .onConflictDoUpdate({
            target: destinations.slug,
            set: {
              name: sql`excluded.name`,
              continent: sql`excluded.continent`,
              country: sql`excluded.country`,
              countryCode: sql`excluded.country_code`,
              stateOrProvince: sql`excluded.state_or_province`,
              city: sql`excluded.city`,
              region: sql`excluded.region`,
              destinationType: sql`excluded.destination_type`,
              tagline: sql`excluded.tagline`,
              description: sql`excluded.description`,
              categories: sql`excluded.categories`,
              budgetTier: sql`excluded.budget_tier`,
              avgDailyCostUsd: sql`excluded.avg_daily_cost_usd`,
              bestTimeToVisit: sql`excluded.best_time_to_visit`,
              latitude: sql`excluded.latitude`,
              longitude: sql`excluded.longitude`,
              imageUrl: sql`coalesce(${destinations.imageUrl}, excluded.image_url)`,
              visualAccent: sql`excluded.visual_accent`,
              travelTips: sql`excluded.travel_tips`,
              nearbyPlaces: sql`excluded.nearby_places`,
              recommendedActivities: sql`excluded.recommended_activities`,
              isFeatured: sql`excluded.is_featured`,
              isTrending: sql`excluded.is_trending`,
              isHiddenGem: sql`excluded.is_hidden_gem`,
              popularityScore: sql`excluded.popularity_score`,
            },
          })
          .returning({ id: destinations.id, slug: destinations.slug });

        for (const row of upserted) {
          slugToId.set(row.slug, row.id);
        }
      }

      // Check which destinations already have attractions so we never duplicate attraction rows
      const existingAttrCounts = await db
        .select({
          destinationId: attractions.destinationId,
          count: sql<number>`count(*)::int`,
        })
        .from(attractions)
        .groupBy(attractions.destinationId);

      const hasAttractions = new Set<number>(
        existingAttrCounts.filter((r) => r.count > 0).map((r) => r.destinationId)
      );

      // Fill any missing slugToId entries just in case
      if (slugToId.size < GLOBAL_SEED_DESTINATIONS.length) {
        const allRows = await db
          .select({ id: destinations.id, slug: destinations.slug })
          .from(destinations)
          .where(
            inArray(
              destinations.slug,
              GLOBAL_SEED_DESTINATIONS.map((d) => d.slug)
            )
          );
        for (const r of allRows) {
          slugToId.set(r.slug, r.id);
        }
      }

      const attractionsToInsert: Array<typeof attractions.$inferInsert> = [];
      for (const item of GLOBAL_SEED_DESTINATIONS) {
        const destId = slugToId.get(item.slug);
        if (!destId || hasAttractions.has(destId) || item.attractions.length === 0) continue;

        for (const a of item.attractions) {
          attractionsToInsert.push({
            destinationId: destId,
            name: a.name,
            category: a.category,
            description: a.description,
            estimatedCostUsd: a.estimatedCostUsd,
            recommendedDuration: a.recommendedDuration,
            latitude: a.latitude,
            longitude: a.longitude,
            address: a.address,
            bestTime: a.bestTime,
          });
        }
      }

      for (let i = 0; i < attractionsToInsert.length; i += 100) {
        await db.insert(attractions).values(attractionsToInsert.slice(i, i + 100));
      }
    } catch (error) {
      seedPromise = null;
      console.error('Failed seeding global destinations:', error);
      throw new Error('Failed to initialize global destinations catalog.', { cause: error });
    }
  })();

  return seedPromise;
}
