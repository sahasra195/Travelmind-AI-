export interface SeedAttraction {
  name: string;
  category: string;
  description: string;
  estimatedCostUsd: number;
  recommendedDuration: string;
  latitude: number;
  longitude: number;
  address: string;
  bestTime: string;
}

export interface SeedDestination {
  slug: string;
  name: string;
  continent: string;
  country: string;
  countryCode: string;
  stateOrProvince: string;
  city: string;
  region: string;
  destinationType: string;
  tagline: string;
  description: string;
  categories: string[];
  budgetTier: 'budget' | 'moderate' | 'luxury';
  avgDailyCostUsd: number;
  bestTimeToVisit: string;
  latitude: number;
  longitude: number;
  imageUrl: string | null;
  visualAccent: string;
  travelTips: string[];
  nearbyPlaces: string[];
  recommendedActivities: string[];
  isFeatured: boolean;
  isTrending: boolean;
  isHiddenGem: boolean;
  popularityScore: number;
  attractions: SeedAttraction[];
}

export interface CompactGlobalSeed {
  slug: string;
  name: string;
  city: string;
  stateOrProvince: string;
  country: string;
  countryCode: string;
  continent: string;
  region: string;
  destinationType: string;
  tagline: string;
  categories: string[];
  budgetTier: 'budget' | 'moderate' | 'luxury';
  avgDailyCostUsd: number;
  bestTimeToVisit: string;
  latitude: number;
  longitude: number;
  isFeatured?: boolean;
  isTrending?: boolean;
  isHiddenGem?: boolean;
  popularityScore?: number;
  highlightAttraction: string;
  highlightCategory: string;
  highlightDesc: string;
  secondaryAttraction?: string;
}

const ACCENTS = ['#0284C7', '#2563EB', '#0EA5E9', '#38BDF8'];

export function expandCompactSeed(item: CompactGlobalSeed, idx: number): SeedDestination {
  const accent = ACCENTS[idx % ACCENTS.length];
  const isIndia = item.countryCode === 'IN';
  return {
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
    description: `${item.name} in ${item.stateOrProvince ? `${item.stateOrProvince}, ` : ''}${item.country} is celebrated for ${item.tagline.charAt(0).toLowerCase()}${item.tagline.slice(1)} Ideal for travellers seeking ${item.categories.slice(0, 3).join(', ').toLowerCase()} experiences across ${item.region}.`,
    categories: item.categories,
    budgetTier: item.budgetTier,
    avgDailyCostUsd: item.avgDailyCostUsd,
    bestTimeToVisit: item.bestTimeToVisit,
    latitude: item.latitude,
    longitude: item.longitude,
    imageUrl: null,
    visualAccent: accent,
    travelTips: [
      `Plan outdoor sightseeing in ${item.name} during ${item.bestTimeToVisit} for the most comfortable conditions.`,
      isIndia
        ? 'Book intercity trains or state transit passes ahead on peak festival and weekend dates.'
        : 'Carry local currency alongside contactless cards for neighborhood markets and regional transit.',
      `Start visits to ${item.highlightAttraction} early in the morning to avoid peak crowds.`,
    ],
    nearbyPlaces: [
      item.stateOrProvince ? `${item.stateOrProvince} Regional Circuit` : `${item.country} Heritage Route`,
      item.secondaryAttraction || `${item.city} Old Quarter`,
      `${item.region} Scenic Corridor`,
    ],
    recommendedActivities: [
      `Explore ${item.highlightAttraction}`,
      item.secondaryAttraction ? `Visit ${item.secondaryAttraction}` : `Walking tour through historic ${item.city}`,
      `Sample regional cuisine in ${item.city}`,
      `Sunrise or golden-hour viewpoint overlooking ${item.name}`,
    ],
    isFeatured: Boolean(item.isFeatured),
    isTrending: Boolean(item.isTrending),
    isHiddenGem: Boolean(item.isHiddenGem) || item.categories.includes('Hidden Gems'),
    popularityScore: item.popularityScore ?? (item.isFeatured ? 90 : item.isTrending ? 78 : 62),
    attractions: [
      {
        name: item.highlightAttraction,
        category: item.highlightCategory,
        description: item.highlightDesc,
        estimatedCostUsd: item.budgetTier === 'budget' ? 5 : item.budgetTier === 'moderate' ? 12 : 22,
        recommendedDuration: '2–3 hours',
        latitude: item.latitude,
        longitude: item.longitude,
        address: `${item.city}, ${item.stateOrProvince ? `${item.stateOrProvince}, ` : ''}${item.country}`,
        bestTime: 'Morning',
      },
      ...(item.secondaryAttraction
        ? [
            {
              name: item.secondaryAttraction,
              category: item.categories[0] || 'Scenic',
              description: `Signature landmark and cultural stop near ${item.city} in ${item.country}.`,
              estimatedCostUsd: item.budgetTier === 'budget' ? 3 : 10,
              recommendedDuration: '1.5–2 hours',
              latitude: Number((item.latitude + 0.012).toFixed(4)),
              longitude: Number((item.longitude + 0.014).toFixed(4)),
              address: `${item.city}, ${item.country}`,
              bestTime: 'Afternoon',
            },
          ]
        : []),
    ],
  };
}
