import type {
  ExternalPlaceDetails,
  ExternalPlaceResult,
  ExternalPlaceSuggestion,
} from '../types/travel.ts';

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const ATTRACTION_TYPES = new Set([
  'tourist_attraction',
  'historical_landmark',
  'historical_place',
  'cultural_landmark',
  'monument',
  'museum',
  'national_park',
  'park',
  'natural_feature',
  'hiking_area',
  'beach',
  'place_of_worship',
  'hindu_temple',
  'buddhist_temple',
  'mosque',
  'church',
  'synagogue',
  'amusement_park',
  'aquarium',
  'zoo',
  'art_gallery',
  'marina',
  'botanical_garden',
  'garden',
  'observation_deck',
  'plaza',
  'castle',
  'fortress',
  'scenic_spot',
]);

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const autocompleteCache = new Map<string, CacheEntry<PlacesAutocompleteResponse>>();
const searchCache = new Map<string, CacheEntry<PlacesSearchResponse>>();
const detailsCache = new Map<string, CacheEntry<PlacesDetailsResponse>>();

const MAX_CACHE_ENTRIES = 120;
const SHORT_TTL_MS = 10 * 60 * 1000;
const DETAILS_TTL_MS = 15 * 60 * 1000;

export interface PlacesAutocompleteResponse {
  available: boolean;
  reason?: string;
  suggestions: ExternalPlaceSuggestion[];
}

export interface PlacesSearchResponse {
  available: boolean;
  reason?: string;
  places: ExternalPlaceResult[];
}

export interface PlacesDetailsResponse {
  available: boolean;
  reason?: string;
  place: ExternalPlaceDetails | null;
}

function getPlacesApiKey(): string | null {
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key || !key.trim()) return null;
  return key.trim();
}

function setBoundedCache<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function classifyTouristRelevance(
  primaryType: string | null | undefined,
  types: string[] | undefined
): 'likely_attraction' | 'general_place' {
  if (primaryType && ATTRACTION_TYPES.has(primaryType)) {
    return 'likely_attraction';
  }
  if (Array.isArray(types) && types.some((t) => ATTRACTION_TYPES.has(t))) {
    return 'likely_attraction';
  }
  return 'general_place';
}

function parseGoogleErrorReason(status: number, bodyText: string): string {
  if (status === 403 || bodyText.includes('API_KEY_SERVICE_BLOCKED') || bodyText.includes('SERVICE_DISABLED')) {
    return 'Google Places API (New) is not yet enabled or is restricted for the configured Google Maps API key.';
  }
  if (status === 429) {
    return 'Google Places API rate limit temporarily reached. Please try again shortly.';
  }
  if (status === 400) {
    return 'Invalid location query submitted to Google Places.';
  }
  return `Google Places API returned HTTP ${status}.`;
}

export async function autocompleteExternalPlaces(options: {
  input: string;
  lat?: number;
  lng?: number;
}): Promise<PlacesAutocompleteResponse> {
  const cleanInput = options.input.trim();
  if (cleanInput.length < 2) {
    return { available: true, suggestions: [] };
  }

  const apiKey = getPlacesApiKey();
  if (!apiKey) {
    return {
      available: false,
      reason: 'Google Maps API key is not configured on the server.',
      suggestions: [],
    };
  }

  const cacheKey = `${cleanInput.toLowerCase()}::${options.lat ?? ''}::${options.lng ?? ''}`;
  const cached = getCached(autocompleteCache, cacheKey);
  if (cached) return cached;

  const requestBody: Record<string, unknown> = {
    input: cleanInput,
    languageCode: 'en',
  };

  if (
    typeof options.lat === 'number' &&
    typeof options.lng === 'number' &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng)
  ) {
    requestBody.locationBias = {
      circle: {
        center: { latitude: options.lat, longitude: options.lng },
        radius: 50000,
      },
    };
  }

  try {
    const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types',
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(7000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        available: false,
        reason: parseGoogleErrorReason(response.status, errText),
        suggestions: [],
      };
    }

    const payload = (await response.json()) as {
      suggestions?: Array<{
        placePrediction?: {
          placeId?: string;
          text?: { text?: string };
          structuredFormat?: {
            mainText?: { text?: string };
            secondaryText?: { text?: string };
          };
          types?: string[];
        };
      }>;
    };

    const suggestions: ExternalPlaceSuggestion[] = (payload.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
      .slice(0, 6)
      .map((p) => {
        const mainText = p.structuredFormat?.mainText?.text || p.text?.text || 'Unnamed place';
        const secondaryText = p.structuredFormat?.secondaryText?.text || '';
        return {
          placeId: p.placeId!,
          name: mainText,
          secondaryText,
          fullText: p.text?.text || (secondaryText ? `${mainText}, ${secondaryText}` : mainText),
          types: p.types ?? [],
        };
      });

    const result: PlacesAutocompleteResponse = { available: true, suggestions };
    setBoundedCache(autocompleteCache, cacheKey, result, SHORT_TTL_MS);
    return result;
  } catch (err) {
    console.warn('Google Places autocomplete error:', err instanceof Error ? err.message : err);
    return {
      available: false,
      reason: 'Unable to reach Google Places autocomplete service right now.',
      suggestions: [],
    };
  }
}

export async function searchExternalPlaces(options: {
  query: string;
  lat?: number;
  lng?: number;
  attractionsOnly?: boolean;
  limit?: number;
}): Promise<PlacesSearchResponse> {
  const cleanQuery = options.query.trim();
  if (cleanQuery.length < 2) {
    return { available: true, places: [] };
  }

  const apiKey = getPlacesApiKey();
  if (!apiKey) {
    return {
      available: false,
      reason: 'Google Maps API key is not configured on the server.',
      places: [],
    };
  }

  const maxResultCount = Math.min(Math.max(options.limit ?? 10, 1), 16);
  const cacheKey = `${cleanQuery.toLowerCase()}::${options.lat ?? ''}::${options.lng ?? ''}::${options.attractionsOnly ? 'attr' : 'all'}::${maxResultCount}`;
  const cached = getCached(searchCache, cacheKey);
  if (cached) return cached;

  const effectiveQuery = options.attractionsOnly
    ? `${cleanQuery} tourist attractions landmarks`
    : cleanQuery;

  const requestBody: Record<string, unknown> = {
    textQuery: effectiveQuery,
    languageCode: 'en',
    maxResultCount,
  };

  if (
    typeof options.lat === 'number' &&
    typeof options.lng === 'number' &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng)
  ) {
    requestBody.locationBias = {
      circle: {
        center: { latitude: options.lat, longitude: options.lng },
        radius: 35000,
      },
    };
  }

  try {
    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.primaryTypeDisplayName,places.types,places.rating,places.userRatingCount,places.googleMapsUri,places.googleMapsLinks.directionsUri',
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        available: false,
        reason: parseGoogleErrorReason(response.status, errText),
        places: [],
      };
    }

    const payload = (await response.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        primaryType?: string;
        primaryTypeDisplayName?: { text?: string };
        types?: string[];
        rating?: number;
        userRatingCount?: number;
        googleMapsUri?: string;
        googleMapsLinks?: { directionsUri?: string };
      }>;
    };

    const places: ExternalPlaceResult[] = (payload.places ?? [])
      .filter((p): p is NonNullable<typeof p> & { id: string } => Boolean(p?.id))
      .map((p) => {
        const relevance = classifyTouristRelevance(p.primaryType, p.types);
        return {
          placeId: p.id,
          name: p.displayName?.text || 'Unnamed location',
          formattedAddress: p.formattedAddress || '',
          latitude: typeof p.location?.latitude === 'number' ? p.location.latitude : null,
          longitude: typeof p.location?.longitude === 'number' ? p.location.longitude : null,
          primaryType: p.primaryType ?? null,
          primaryTypeLabel: p.primaryTypeDisplayName?.text ?? null,
          types: p.types ?? [],
          rating: typeof p.rating === 'number' ? p.rating : null,
          userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
          googleMapsUri: p.googleMapsUri ?? null,
          directionsUri: p.googleMapsLinks?.directionsUri ?? p.googleMapsUri ?? null,
          verificationStatus: 'unverified_external',
          touristRelevance: relevance,
          attribution: 'Powered by Google Maps Places',
        };
      });

    const result: PlacesSearchResponse = { available: true, places };
    setBoundedCache(searchCache, cacheKey, result, SHORT_TTL_MS);
    return result;
  } catch (err) {
    console.warn('Google Places search error:', err instanceof Error ? err.message : err);
    return {
      available: false,
      reason: 'Unable to reach Google Places search service right now.',
      places: [],
    };
  }
}

export async function getExternalPlaceDetails(placeId: string): Promise<PlacesDetailsResponse> {
  const cleanId = placeId.trim();
  if (!/^[A-Za-z0-9_-]{8,160}$/.test(cleanId)) {
    return {
      available: false,
      reason: 'Invalid Google Place identifier.',
      place: null,
    };
  }

  const apiKey = getPlacesApiKey();
  if (!apiKey) {
    return {
      available: false,
      reason: 'Google Maps API key is not configured on the server.',
      place: null,
    };
  }

  const cached = getCached(detailsCache, cleanId);
  if (cached) return cached;

  try {
    const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        'X-Goog-FieldMask':
          'id,displayName,formattedAddress,location,primaryType,primaryTypeDisplayName,types,rating,userRatingCount,googleMapsUri,googleMapsLinks.directionsUri,websiteUri,regularOpeningHours.openNow,regularOpeningHours.weekdayDescriptions,editorialSummary,nationalPhoneNumber',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        available: false,
        reason: parseGoogleErrorReason(response.status, errText),
        place: null,
      };
    }

    const p = (await response.json()) as {
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      primaryType?: string;
      primaryTypeDisplayName?: { text?: string };
      types?: string[];
      rating?: number;
      userRatingCount?: number;
      googleMapsUri?: string;
      googleMapsLinks?: { directionsUri?: string };
      websiteUri?: string;
      regularOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
      editorialSummary?: { text?: string };
      nationalPhoneNumber?: string;
    };

    const place: ExternalPlaceDetails = {
      placeId: p.id || cleanId,
      name: p.displayName?.text || 'Place details',
      formattedAddress: p.formattedAddress || '',
      latitude: typeof p.location?.latitude === 'number' ? p.location.latitude : null,
      longitude: typeof p.location?.longitude === 'number' ? p.location.longitude : null,
      primaryType: p.primaryType ?? null,
      primaryTypeLabel: p.primaryTypeDisplayName?.text ?? null,
      types: p.types ?? [],
      rating: typeof p.rating === 'number' ? p.rating : null,
      userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
      googleMapsUri: p.googleMapsUri ?? null,
      directionsUri: p.googleMapsLinks?.directionsUri ?? p.googleMapsUri ?? null,
      verificationStatus: 'unverified_external',
      touristRelevance: classifyTouristRelevance(p.primaryType, p.types),
      attribution: 'Powered by Google Maps Places',
      websiteUri: p.websiteUri ?? null,
      openNow: typeof p.regularOpeningHours?.openNow === 'boolean' ? p.regularOpeningHours.openNow : null,
      weekdayDescriptions: p.regularOpeningHours?.weekdayDescriptions ?? [],
      editorialSummary: p.editorialSummary?.text ?? null,
      phoneNumber: p.nationalPhoneNumber ?? null,
    };

    const result: PlacesDetailsResponse = { available: true, place };
    setBoundedCache(detailsCache, cleanId, result, DETAILS_TTL_MS);
    return result;
  } catch (err) {
    console.warn('Google Places detail error:', err instanceof Error ? err.message : err);
    return {
      available: false,
      reason: 'Unable to retrieve Google Place details right now.',
      place: null,
    };
  }
}
