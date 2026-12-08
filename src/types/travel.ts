export type AppPage =
  | 'home'
  | 'explore'
  | 'destination'
  | 'planner'
  | 'trips'
  | 'trip-detail'
  | 'assistant'
  | 'saved'
  | 'auth'
  | 'profile';

export interface ActivityItem {
  time: string;
  title: string;
  description: string;
  location: string;
  estimatedCostUsd: number;
}

export interface RestaurantItem {
  name: string;
  cuisine: string;
  priceRange: string;
  specialty: string;
  estimatedCostUsd: number;
}

export interface BudgetBreakdown {
  transportation: number;
  accommodation: number;
  food: number;
  activities: number;
  shopping: number;
  other: number;
}

export interface Destination {
  id: number;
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
  budgetTier: 'budget' | 'moderate' | 'luxury' | string;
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
  googlePlaceId: string | null;
  popularityScore: number;
}

export interface DestinationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface DestinationsTaxonomy {
  totalDestinations: number;
  continents: Array<{ name: string; count: number }>;
  countries: Array<{ name: string; continent: string; countryCode: string; count: number }>;
  indiaStatesAndUts: Array<{ name: string; count: number }>;
  categories: string[];
  types: string[];
}

export interface ExternalPlaceSuggestion {
  placeId: string;
  name: string;
  secondaryText: string;
  fullText: string;
  types: string[];
}

export interface ExternalPlaceResult {
  placeId: string;
  name: string;
  formattedAddress: string;
  latitude: number | null;
  longitude: number | null;
  primaryType: string | null;
  primaryTypeLabel: string | null;
  types: string[];
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri: string | null;
  directionsUri: string | null;
  verificationStatus: 'unverified_external';
  touristRelevance: 'likely_attraction' | 'general_place';
  attribution: string;
}

export interface ExternalPlaceDetails extends ExternalPlaceResult {
  websiteUri: string | null;
  openNow: boolean | null;
  weekdayDescriptions: string[];
  editorialSummary: string | null;
  phoneNumber: string | null;
}

export interface Attraction {
  id: number;
  destinationId: number;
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

export type SupportedCurrency = 'USD' | 'INR' | 'EUR' | 'GBP' | 'CAD' | 'AUD';

export interface ExchangeRatesData {
  available: boolean;
  base: 'USD';
  rates: Record<SupportedCurrency, number> | null;
  provider?: string;
  rateUpdatedAt?: string;
  fetchedAt: string;
  message?: string;
}

export interface WeatherForecastDay {
  date: string;
  condition: string | null;
  iconUri?: string;
  minTempC: number | null;
  maxTempC: number | null;
  precipitationChance: number | null;
  precipitationType?: string | null;
}

export interface WeatherData {
  available: boolean;
  provider?: string;
  temperatureC?: number;
  feelsLikeC?: number;
  condition?: string;
  humidity?: number;
  windKmh?: number;
  uvIndex?: number;
  iconUri?: string;
  forecast?: WeatherForecastDay[];
  travelAdvice?: string;
  message?: string;
}

export interface DayPlan {
  id?: number;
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

export interface GeneratedItinerary {
  title: string;
  overview: string;
  destinationLat: number;
  destinationLng: number;
  estimatedTotalUsd: number;
  budgetBreakdown: BudgetBreakdown;
  travelTips: string[];
  days: DayPlan[];
}

export interface Trip {
  id: number;
  userId: number;
  destinationId: number | null;
  title: string;
  startingLocation: string;
  destinationName: string;
  destinationCountry?: string | null;
  destinationLat: number | null;
  destinationLng: number | null;
  destinationImageUrl: string | null;
  actualExpensesUsd?: number | null;
  departureDate: string;
  returnDate: string;
  timezone: string;
  travellersCount: number;
  adultsCount: number;
  childrenCount: number;
  totalBudget: number;
  currency: string;
  travelType: string;
  interests: string[];
  transportationPref: string;
  accommodationPref: string;
  foodPref: string;
  language?: string;
  explanationStyle?: string;
  travelPace?: string;
  budgetCategory?: string;
  accessibilityOptions?: string[];
  accessibilityNotes?: string | null;
  dietaryNotes?: string | null;
  status: 'planned' | 'ongoing' | 'completed' | 'cancelled' | 'saved' | string;
  manualStatusOverride: boolean;
  overview: string;
  estimatedTotalUsd: number;
  budgetBreakdown: BudgetBreakdown;
  travelTips: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TripMemory {
  id: number;
  tripId: number;
  userId: number;
  noteTitle: string;
  journalEntry: string;
  photoDataUrl: string | null;
  photoCaption: string | null;
  actualSpentUsd: number | null;
  createdAt: string;
}

export interface SavedPlace {
  id: number;
  userId: number;
  placeType: 'destination' | 'attraction' | string;
  destinationId: number | null;
  attractionId: number | null;
  destinationSlug?: string | null;
  placeName: string;
  countryOrCity: string;
  imageUrl: string | null;
  notes: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  sessionId: string;
  role: 'user' | 'assistant' | string;
  content: string;
  tripContextId: number | null;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  userId: number;
  homeCity: string | null;
  preferredCurrency: string;
  travelStyle: string;
  language: string;
  explanationStyle: string;
  foodPreference: string;
  accommodationPreference: string;
  travelPace: string;
  budgetCategory: string;
  accessibilityOptions: string[];
  dietaryPreferences: string | null;
  accessibilityNotes: string | null;
  bio: string | null;
}

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
}
