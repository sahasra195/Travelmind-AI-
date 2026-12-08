export const PREFERRED_LANGUAGES = ['English', 'Telugu', 'Hindi'] as const;
export type PreferredLanguage = (typeof PREFERRED_LANGUAGES)[number];

export const EXPLANATION_STYLES = ['Simple', 'Standard', 'Advanced'] as const;
export type ExplanationStyle = (typeof EXPLANATION_STYLES)[number];

export const PREFERRED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const;
export type PreferredCurrency = (typeof PREFERRED_CURRENCIES)[number];

export const FOOD_PREFERENCES = [
  'Vegetarian',
  'Non-vegetarian',
  'Vegan',
  'Jain',
  'No preference',
  'Other dietary requirements',
] as const;
export type FoodPreference = (typeof FOOD_PREFERENCES)[number];

export const ACCOMMODATION_PREFERENCES = [
  'Budget hotels',
  'Standard hotels',
  'Premium hotels',
  'Hostels',
  'Homestays',
  'No preference',
] as const;
export type AccommodationPreference = (typeof ACCOMMODATION_PREFERENCES)[number];

export const TRAVEL_PACES = ['Relaxed', 'Balanced', 'Adventure-packed'] as const;
export type TravelPace = (typeof TRAVEL_PACES)[number];

export const BUDGET_CATEGORIES = [
  'Budget',
  'Moderate',
  'Premium',
  'Custom budget',
] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const ACCESSIBILITY_OPTIONS = [
  'Wheelchair accessibility',
  'Minimal walking',
  'Family-friendly facilities',
  'Other accessibility requirements',
] as const;
export type AccessibilityOption = (typeof ACCESSIBILITY_OPTIONS)[number];

export interface TravelPreferences {
  language: PreferredLanguage;
  explanationStyle: ExplanationStyle;
  preferredCurrency: PreferredCurrency;
  foodPreference: FoodPreference;
  dietaryPreferences: string;
  accommodationPreference: AccommodationPreference;
  travelPace: TravelPace;
  budgetCategory: BudgetCategory;
  accessibilityOptions: AccessibilityOption[];
  accessibilityNotes: string;
}

export const DEFAULT_TRAVEL_PREFERENCES: TravelPreferences = {
  language: 'English',
  explanationStyle: 'Standard',
  preferredCurrency: 'USD',
  foodPreference: 'No preference',
  dietaryPreferences: '',
  accommodationPreference: 'No preference',
  travelPace: 'Balanced',
  budgetCategory: 'Moderate',
  accessibilityOptions: [],
  accessibilityNotes: '',
};

export const LANGUAGE_META: Record<
  PreferredLanguage,
  { label: string; nativeLabel: string; description: string }
> = {
  English: {
    label: 'English',
    nativeLabel: 'English',
    description: 'Clear international English for itineraries, tips, and assistant replies.',
  },
  Telugu: {
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    description: 'తెలుగులో సులభమైన మరియు స్పష్టమైన ప్రయాణ సూచనలు.',
  },
  Hindi: {
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    description: 'हिन्दी में स्पष्ट यात्रा योजनाएँ और AI सहायता।',
  },
};

export const EXPLANATION_STYLE_META: Record<
  ExplanationStyle,
  { label: string; description: string }
> = {
  Simple: {
    label: 'Simple',
    description: 'Everyday vocabulary, short sentences, and beginner-friendly guidance.',
  },
  Standard: {
    label: 'Standard',
    description: 'Balanced, clear, and informative explanations for everyday trip planning.',
  },
  Advanced: {
    label: 'Advanced',
    description: 'Detailed logistics, neighborhood nuance, and professional travel terminology.',
  },
};

export const CURRENCY_META: Record<
  PreferredCurrency,
  { code: PreferredCurrency; symbol: string; name: string }
> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound' },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
};

export const FOOD_META: Record<FoodPreference, { label: string; description: string }> = {
  Vegetarian: {
    label: 'Vegetarian',
    description: 'Prioritize pure vegetarian kitchens and plant-based local specialties.',
  },
  'Non-vegetarian': {
    label: 'Non-vegetarian',
    description: 'Include regional meat, seafood, and traditional non-veg dishes.',
  },
  Vegan: {
    label: 'Vegan',
    description: '100% plant-based dining with no dairy, eggs, or animal products.',
  },
  Jain: {
    label: 'Jain',
    description: 'Strict Jain-friendly vegetarian options without root vegetables where noted.',
  },
  'No preference': {
    label: 'No preference',
    description: 'Balanced mix of authentic local restaurants and cafés.',
  },
  'Other dietary requirements': {
    label: 'Other dietary requirements',
    description: 'Specify allergies, gluten-free, halal, kosher, or custom needs below.',
  },
};

export const ACCOMMODATION_META: Record<
  AccommodationPreference,
  { label: string; description: string }
> = {
  'Budget hotels': {
    label: 'Budget hotels',
    description: 'Clean, value-focused hotels near transit with essential amenities.',
  },
  'Standard hotels': {
    label: 'Standard hotels',
    description: 'Comfortable 3-star or boutique stays balancing price and location.',
  },
  'Premium hotels': {
    label: 'Premium hotels',
    description: 'Upscale 4–5 star properties, full-service resorts, and prime views.',
  },
  Hostels: {
    label: 'Hostels',
    description: 'Social dorms or private hostel rooms ideal for solo or budget travelers.',
  },
  Homestays: {
    label: 'Homestays',
    description: 'Local guesthouses, family-run stays, and neighborhood apartments.',
  },
  'No preference': {
    label: 'No preference',
    description: 'Flexible stay suggestions tailored dynamically to your trip budget.',
  },
};

export const TRAVEL_PACE_META: Record<TravelPace, { label: string; description: string }> = {
  Relaxed: {
    label: 'Relaxed',
    description: 'Unrushed mornings, fewer stops per day, and generous rest breaks.',
  },
  Balanced: {
    label: 'Balanced',
    description: 'Steady sightseeing paired with café breaks and evening leisure.',
  },
  'Adventure-packed': {
    label: 'Adventure-packed',
    description: 'Full-day exploration covering top landmarks, trails, and night spots.',
  },
};

export const BUDGET_CATEGORY_META: Record<BudgetCategory, { label: string; description: string }> = {
  Budget: {
    label: 'Budget',
    description: 'Cost-conscious public transit, street food, and free or low-cost sights.',
  },
  Moderate: {
    label: 'Moderate',
    description: 'Comfortable mid-range stays, regional dining, and key paid attractions.',
  },
  Premium: {
    label: 'Premium',
    description: 'Curated experiences, private transfers where helpful, and upscale dining.',
  },
  'Custom budget': {
    label: 'Custom budget',
    description: 'Enter your exact target trip budget manually in the AI Trip Planner.',
  },
};

export const ACCESSIBILITY_META: Record<
  AccessibilityOption,
  { label: string; description: string }
> = {
  'Wheelchair accessibility': {
    label: 'Wheelchair accessibility',
    description: 'Prioritize step-free entrances, elevators, and accessible transit.',
  },
  'Minimal walking': {
    label: 'Minimal walking',
    description: 'Short transfers, nearby drop-off points, and seated or scenic options.',
  },
  'Family-friendly facilities': {
    label: 'Family-friendly facilities',
    description: 'Stroller-friendly paths, restrooms, and kid-welcoming venues.',
  },
  'Other accessibility requirements': {
    label: 'Other accessibility requirements',
    description: 'Add sensory, medical, senior-care, or mobility details below.',
  },
};

export function normalizeEnumValue<T extends readonly string[]>(
  val: unknown,
  allowed: T,
  fallback: T[number]
): T[number] {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  const exact = allowed.find((item) => item === trimmed);
  if (exact) return exact;
  const caseMatch = allowed.find((item) => item.toLowerCase() === trimmed.toLowerCase());
  return caseMatch ?? fallback;
}

export function normalizeAccessibilityOptions(val: unknown): AccessibilityOption[] {
  if (!Array.isArray(val)) return [];
  const validSet = new Set<AccessibilityOption>();
  for (const item of val) {
    if (typeof item === 'string') {
      const match = ACCESSIBILITY_OPTIONS.find(
        (opt) => opt.toLowerCase() === item.trim().toLowerCase()
      );
      if (match) validSet.add(match);
    }
  }
  return Array.from(validSet);
}

export function mapLegacyTravelStyleToPace(travelStyle?: string | null): TravelPace {
  if (!travelStyle) return 'Balanced';
  const lower = travelStyle.toLowerCase();
  if (lower.includes('slow') || lower.includes('relax')) return 'Relaxed';
  if (lower.includes('adventure') || lower.includes('active')) return 'Adventure-packed';
  return 'Balanced';
}

export function normalizeProfilePreferences(profile?: {
  language?: string | null;
  explanationStyle?: string | null;
  preferredCurrency?: string | null;
  foodPreference?: string | null;
  dietaryPreferences?: string | null;
  accommodationPreference?: string | null;
  travelPace?: string | null;
  travelStyle?: string | null;
  budgetCategory?: string | null;
  accessibilityOptions?: unknown;
  accessibilityNotes?: string | null;
} | null): TravelPreferences {
  if (!profile) return { ...DEFAULT_TRAVEL_PREFERENCES };
  return {
    language: normalizeEnumValue(
      profile.language,
      PREFERRED_LANGUAGES,
      DEFAULT_TRAVEL_PREFERENCES.language
    ),
    explanationStyle: normalizeEnumValue(
      profile.explanationStyle,
      EXPLANATION_STYLES,
      DEFAULT_TRAVEL_PREFERENCES.explanationStyle
    ),
    preferredCurrency: normalizeEnumValue(
      profile.preferredCurrency?.toUpperCase(),
      PREFERRED_CURRENCIES,
      DEFAULT_TRAVEL_PREFERENCES.preferredCurrency
    ),
    foodPreference: normalizeEnumValue(
      profile.foodPreference,
      FOOD_PREFERENCES,
      DEFAULT_TRAVEL_PREFERENCES.foodPreference
    ),
    dietaryPreferences: (profile.dietaryPreferences || '').trim(),
    accommodationPreference: normalizeEnumValue(
      profile.accommodationPreference,
      ACCOMMODATION_PREFERENCES,
      DEFAULT_TRAVEL_PREFERENCES.accommodationPreference
    ),
    travelPace: normalizeEnumValue(
      profile.travelPace || mapLegacyTravelStyleToPace(profile.travelStyle),
      TRAVEL_PACES,
      DEFAULT_TRAVEL_PREFERENCES.travelPace
    ),
    budgetCategory: normalizeEnumValue(
      profile.budgetCategory,
      BUDGET_CATEGORIES,
      DEFAULT_TRAVEL_PREFERENCES.budgetCategory
    ),
    accessibilityOptions: normalizeAccessibilityOptions(profile.accessibilityOptions),
    accessibilityNotes: (profile.accessibilityNotes || '').trim(),
  };
}

export function getPreferencePreviewSample(
  language: PreferredLanguage,
  style: ExplanationStyle
): string {
  const samples: Record<PreferredLanguage, Record<ExplanationStyle, string>> = {
    English: {
      Simple:
        'Start your morning with a short walk by the river. Stop at a calm café for breakfast, then visit one famous landmark nearby.',
      Standard:
        'Begin Day 1 along the historic waterfront promenade before traffic picks up, enjoying a local café breakfast and a guided visit to the main heritage quarter.',
      Advanced:
        'Initiate Day 1 with an early transit transfer to the historic waterfront precinct to optimize crowd-free circulation, pairing regional gastronomy with timed architectural entry.',
    },
    Telugu: {
      Simple:
        'ఉదయం నది ఒడ్డున ప్రశాంతంగా నడకతో ప్రారంభించండి. దగ్గరలోని కేఫ్‌లో అల్పాహారం చేసి, ఒక ముఖ్యమైన ప్రదేశాన్ని చూడండి.',
      Standard:
        'మొదటి రోజు ఉదయం రద్దీ పెరగకముందే చారిత్రక నదీ తీరంలో నడిచి, స్థానిక అల్పాహారం తర్వాత ప్రధాన వారసత్వ ప్రదేశాన్ని సందర్శించండి.',
      Advanced:
        'మొదటి రోజు ఉదయం తక్కువ రద్దీ సమయంలో చారిత్రక జలతీర ప్రాంతానికి ప్రయాణించి, స్థానిక వంటకాలతో పాటు ముందస్తు సమయ కేటాయింపుతో వారసత్వ కట్టడాలను అన్వేషించండి.',
    },
    Hindi: {
      Simple:
        'सुबह नदी किनारे आराम से टहलने के साथ शुरुआत करें। पास के कैफे में नाश्ता करें और एक मुख्य जगह देखें।',
      Standard:
        'पहले दिन की शुरुआत भीड़ बढ़ने से पहले ऐतिहासिक नदी किनारे टहलने से करें, स्थानीय नाश्ते के बाद मुख्य विरासत क्षेत्र की सैर करें।',
      Advanced:
        'पहले दिन की शुरुआत कम भीड़ वाले प्रातःकालीन समय में ऐतिहासिक तटीय क्षेत्र से करें, स्थानीय व्यंजनों का आनंद लेते हुए पूर्व-निर्धारित समय पर प्रमुख धरोहर स्थलों का भ्रमण करें।',
    },
  };

  return samples[language][style];
}

export function mapFoodPrefToPlannerLabel(
  food: FoodPreference,
  existing?: string
): string {
  switch (food) {
    case 'Vegetarian':
      return 'Vegetarian';
    case 'Non-vegetarian':
      return 'Non-vegetarian';
    case 'Vegan':
      return 'Vegan';
    case 'Jain':
      return 'Jain';
    case 'Other dietary requirements':
      return 'Other dietary requirements';
    case 'No preference':
    default:
      return existing || 'No preference';
  }
}

export function formatAccessibilitySummary(
  options: AccessibilityOption[],
  notes?: string | null
): string {
  const parts: string[] = [...options];
  if (notes && notes.trim()) {
    parts.push(notes.trim());
  }
  return parts.join('; ');
}
