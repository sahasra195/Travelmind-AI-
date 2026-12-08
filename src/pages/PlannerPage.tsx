import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { ApiError, apiGet, apiPost } from '../services/api.ts';
import type {
  BudgetBreakdown,
  DayPlan,
  Destination,
  GeneratedItinerary,
  Trip,
  WeatherData,
} from '../types/travel.ts';
import { SmartBudgetCalculator } from '../components/SmartBudgetCalculator.tsx';
import { DestinationMap } from '../components/DestinationMap.tsx';
import { WeatherWidget } from '../components/WeatherWidget.tsx';
import { DayItineraryCard } from '../components/DayItineraryCard.tsx';
import { NumericInput } from '../components/NumericInput.tsx';
import { downloadItineraryPdf } from '../utils/pdfExport.ts';
import {
  DEFAULT_TOTAL_BUDGET,
  MAX_TOTAL_BUDGET,
  MIN_TOTAL_BUDGET,
  commitWholeNumberText as commitWholeNumberGeneric,
  parseWholeNumberOrNull as parseBudgetOrNull,
  validateBudgetTextInput,
} from '../utils/numericInput.ts';
import {
  DEFAULT_ADULTS_COUNT,
  DEFAULT_CHILDREN_COUNT,
  MAX_ADULTS,
  MAX_CHILDREN,
  MIN_ADULTS,
  MIN_CHILDREN,
  commitWholeNumberText,
  parseWholeNumberOrNull,
  validateTravellerTextInputs,
} from '../utils/travellerInputs.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import {
  ACCESSIBILITY_OPTIONS,
  ACCOMMODATION_PREFERENCES,
  BUDGET_CATEGORIES,
  EXPLANATION_STYLES,
  FOOD_PREFERENCES,
  PREFERRED_CURRENCIES,
  PREFERRED_LANGUAGES,
  TRAVEL_PACES,
  type AccessibilityOption,
  type BudgetCategory,
  type ExplanationStyle,
  type PreferredLanguage,
  type TravelPace,
} from '../shared/preferences.ts';

interface PlannerPageProps {
  prefillDestination?: string;
  prefillDestObj?: Destination | null;
  onTripSaved: (tripId: number) => void;
  onRequireAuth: () => void;
}

const TRAVEL_TYPES = ['Solo', 'Family', 'Friends', 'Couple', 'Adventure', 'Relaxation'] as const;

const INTEREST_OPTIONS = [
  'Culture & History',
  'Food & Markets',
  'Nature & Hiking',
  'Beaches & Coast',
  'Museums & Art',
  'Hidden Gems',
  'Photography',
  'Wellness & Relaxation',
];

const PLANNER_LOADING_STEPS = [
  'Checking your travel dates, group composition & pace...',
  'Designing morning, afternoon & evening route stops...',
  'Balancing dining suggestions & currency budget breakdown...',
  'Finalizing practical transport & accessibility notes...',
];

const PLANNER_DRAFT_STORAGE_KEY = 'travelmind_planner_draft_v2';

interface PlannerDraft {
  startingLocation?: string;
  destination?: string;
  departureDate?: string;
  returnDate?: string;
  adultsCount?: number;
  childrenCount?: number;
  totalBudget?: number;
  currency?: string;
  travelType?: (typeof TRAVEL_TYPES)[number];
  interests?: string[];
  transportationPref?: string;
  accommodationPref?: string;
  foodPref?: string;
  dietaryNotes?: string;
  accessibilityNotes?: string;
  language?: PreferredLanguage;
  explanationStyle?: ExplanationStyle;
  travelPace?: TravelPace;
  budgetCategory?: BudgetCategory;
  accessibilityOptions?: AccessibilityOption[];
  hasTripOverrides?: boolean;
}

function loadPlannerDraft(): PlannerDraft {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(PLANNER_DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PlannerDraft;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function validateGeneratedItineraryPayload(itinerary: unknown): itinerary is GeneratedItinerary {
  if (!itinerary || typeof itinerary !== 'object') return false;
  const obj = itinerary as GeneratedItinerary;
  if (typeof obj.title !== 'string' || obj.title.trim().length < 2) return false;
  if (typeof obj.overview !== 'string' || obj.overview.trim().length < 2) return false;
  if (!Array.isArray(obj.days) || obj.days.length === 0) return false;
  if (!obj.budgetBreakdown || typeof obj.budgetBreakdown !== 'object') return false;
  const bb = obj.budgetBreakdown;
  const breakdownKeys: Array<keyof BudgetBreakdown> = [
    'transportation',
    'accommodation',
    'food',
    'activities',
    'shopping',
    'other',
  ];
  for (const key of breakdownKeys) {
    if (typeof bb[key] !== 'number' || !Number.isFinite(bb[key]) || bb[key] < 0) return false;
  }
  return obj.days.every(
    (d) =>
      d &&
      typeof d.dayNumber === 'number' &&
      Number.isInteger(d.dayNumber) &&
      d.dayNumber >= 1 &&
      typeof d.themeTitle === 'string' &&
      d.themeTitle.trim().length >= 1 &&
      Array.isArray(d.morningActivities) &&
      Array.isArray(d.afternoonActivities) &&
      Array.isArray(d.eveningActivities) &&
      Array.isArray(d.restaurants)
  );
}

function validateItineraryForSave(itinerary: GeneratedItinerary): string | null {
  if (!itinerary.title || itinerary.title.trim().length < 2) {
    return 'Please provide a trip title (at least 2 characters) before saving.';
  }
  if (!itinerary.overview || itinerary.overview.trim().length < 2) {
    return 'Please include a short trip overview before saving.';
  }
  if (!Array.isArray(itinerary.days) || itinerary.days.length === 0) {
    return 'This itinerary does not have any daily schedule entries to save. Please regenerate first.';
  }
  for (const day of itinerary.days) {
    if (!day.themeTitle || !day.themeTitle.trim()) {
      return `Day ${day.dayNumber} needs a title before saving.`;
    }
    if (
      typeof day.estimatedDayCostUsd !== 'number' ||
      !Number.isFinite(day.estimatedDayCostUsd) ||
      day.estimatedDayCostUsd < 0
    ) {
      return `Day ${day.dayNumber} has an invalid cost amount.`;
    }
  }
  const bb = itinerary.budgetBreakdown;
  if (
    !bb ||
    [bb.transportation, bb.accommodation, bb.food, bb.activities, bb.shopping, bb.other].some(
      (n) => typeof n !== 'number' || !Number.isFinite(n) || n < 0
    )
  ) {
    return 'Budget breakdown amounts must be valid non-negative numbers.';
  }
  return null;
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const PlannerPage: React.FC<PlannerPageProps> = ({
  prefillDestination = '',
  prefillDestObj = null,
  onTripSaved,
  onRequireAuth,
}) => {
  const { user } = useAuth();
  const { preferences, profile, loading: prefsLoading, revision, fxRates } = usePreferences();

  const todayIso = new Date().toISOString().slice(0, 10);
  const initialDraft = useRef<PlannerDraft | null>(null);
  if (initialDraft.current === null) {
    initialDraft.current = loadPlannerDraft();
  }
  const draft = initialDraft.current;

  const [startingLocation, setStartingLocation] = useState(
    draft.startingLocation || 'San Francisco, USA'
  );
  const [destination, setDestination] = useState(
    prefillDestination || draft.destination || 'Kyoto, Japan'
  );
  const [departureDate, setDepartureDate] = useState(
    draft.departureDate && draft.departureDate >= todayIso
      ? draft.departureDate
      : addDaysIso(todayIso, 14)
  );
  const [returnDate, setReturnDate] = useState(
    draft.returnDate && draft.returnDate >= todayIso
      ? draft.returnDate
      : addDaysIso(todayIso, 18)
  );
  const initialAdults =
    typeof draft.adultsCount === 'number' &&
    Number.isInteger(draft.adultsCount) &&
    draft.adultsCount >= MIN_ADULTS &&
    draft.adultsCount <= MAX_ADULTS
      ? draft.adultsCount
      : DEFAULT_ADULTS_COUNT;
  const initialChildren =
    typeof draft.childrenCount === 'number' &&
    Number.isInteger(draft.childrenCount) &&
    draft.childrenCount >= MIN_CHILDREN &&
    draft.childrenCount <= MAX_CHILDREN
      ? draft.childrenCount
      : DEFAULT_CHILDREN_COUNT;

  const initialBudget =
    typeof draft.totalBudget === 'number' &&
    Number.isFinite(draft.totalBudget) &&
    draft.totalBudget >= MIN_TOTAL_BUDGET &&
    draft.totalBudget <= MAX_TOTAL_BUDGET
      ? Math.round(draft.totalBudget)
      : DEFAULT_TOTAL_BUDGET;

  const [adultsCount, setAdultsCount] = useState(initialAdults);
  const [childrenCount, setChildrenCount] = useState(initialChildren);
  const [adultsInput, setAdultsInput] = useState(String(initialAdults));
  const [childrenInput, setChildrenInput] = useState(String(initialChildren));
  const [totalBudget, setTotalBudget] = useState(initialBudget);
  const [budgetText, setBudgetText] = useState(String(initialBudget));
  const [currency, setCurrency] = useState(
    draft.currency && (PREFERRED_CURRENCIES as readonly string[]).includes(draft.currency)
      ? draft.currency
      : preferences.preferredCurrency
  );
  const [travelType, setTravelType] = useState<(typeof TRAVEL_TYPES)[number]>(
    draft.travelType && TRAVEL_TYPES.includes(draft.travelType) ? draft.travelType : 'Couple'
  );
  const [interests, setInterests] = useState<string[]>(
    Array.isArray(draft.interests) ? draft.interests : ['Culture & History', 'Food & Markets']
  );
  const [transportationPref, setTransportationPref] = useState(
    draft.transportationPref || 'Flights + Public Transit'
  );
  const [accommodationPref, setAccommodationPref] = useState(
    draft.accommodationPref || preferences.accommodationPreference
  );
  const [foodPref, setFoodPref] = useState(draft.foodPref || preferences.foodPreference);
  const [dietaryNotes, setDietaryNotes] = useState(
    draft.dietaryNotes ?? preferences.dietaryPreferences
  );
  const [accessibilityNotes, setAccessibilityNotes] = useState(
    draft.accessibilityNotes ?? preferences.accessibilityNotes
  );

  // Extended Personalized Preferences (can be overridden per trip without touching profile)
  const [language, setLanguage] = useState<PreferredLanguage>(
    draft.language ?? preferences.language
  );
  const [explanationStyle, setExplanationStyle] = useState<ExplanationStyle>(
    draft.explanationStyle ?? preferences.explanationStyle
  );
  const [travelPace, setTravelPace] = useState<TravelPace>(
    draft.travelPace ?? preferences.travelPace
  );
  const [budgetCategory, setBudgetCategory] = useState<BudgetCategory>(
    draft.budgetCategory ?? preferences.budgetCategory
  );
  const [accessibilityOptions, setAccessibilityOptions] = useState<AccessibilityOption[]>(
    Array.isArray(draft.accessibilityOptions)
      ? draft.accessibilityOptions
      : preferences.accessibilityOptions
  );
  const [hasTripOverrides, setHasTripOverrides] = useState<boolean>(
    Boolean(draft.hasTripOverrides)
  );
  const [showTripOverrides, setShowTripOverrides] = useState<boolean>(false);

  const [generating, setGenerating] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetryError, setCanRetryError] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const generatingLockRef = useRef(false);
  const savingLockRef = useRef(false);
  const lastRevisionAppliedRef = useRef(-1);

  const [itinerary, setItinerary] = useState<GeneratedItinerary | null>(null);
  const [editing, setEditing] = useState(false);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);

  useEffect(() => {
    if (prefillDestination) {
      setDestination(prefillDestination);
    }
  }, [prefillDestination]);

  const applyProfileDefaultsToPlanner = useCallback(() => {
    if (profile?.homeCity?.trim()) {
      setStartingLocation(profile.homeCity.trim());
    }
    setCurrency(preferences.preferredCurrency);
    setLanguage(preferences.language);
    setExplanationStyle(preferences.explanationStyle);
    setFoodPref(preferences.foodPreference);
    setDietaryNotes(preferences.dietaryPreferences);
    setAccommodationPref(preferences.accommodationPreference);
    setTravelPace(preferences.travelPace);
    setBudgetCategory(preferences.budgetCategory);
    setAccessibilityOptions(preferences.accessibilityOptions);
    setAccessibilityNotes(preferences.accessibilityNotes);
    setHasTripOverrides(false);
  }, [preferences, profile?.homeCity]);

  // Automatically sync saved profile preferences whenever signed in or profile is updated (unless user explicitly overrode for this trip)
  useEffect(() => {
    if (prefsLoading) return;
    const isFreshProfileSave = revision > 0 && lastRevisionAppliedRef.current !== revision;
    if (!hasTripOverrides || isFreshProfileSave) {
      if (user) {
        if (profile?.homeCity?.trim() && (!draft.startingLocation || isFreshProfileSave)) {
          setStartingLocation(profile.homeCity.trim());
        }
        setCurrency(preferences.preferredCurrency);
        setLanguage(preferences.language);
        setExplanationStyle(preferences.explanationStyle);
        setFoodPref(preferences.foodPreference);
        setDietaryNotes(preferences.dietaryPreferences);
        setAccommodationPref(preferences.accommodationPreference);
        setTravelPace(preferences.travelPace);
        setBudgetCategory(preferences.budgetCategory);
        setAccessibilityOptions(preferences.accessibilityOptions);
        setAccessibilityNotes(preferences.accessibilityNotes);
        if (isFreshProfileSave) {
          setHasTripOverrides(false);
        }
      }
      lastRevisionAppliedRef.current = revision;
    }
  }, [prefsLoading, user, preferences, profile?.homeCity, revision, hasTripOverrides, draft.startingLocation]);

  // Persist user-entered travel details in sessionStorage so retries and sign-in redirects never erase them
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PlannerDraft = {
        startingLocation,
        destination,
        departureDate,
        returnDate,
        adultsCount,
        childrenCount,
        totalBudget,
        currency,
        travelType,
        interests,
        transportationPref,
        accommodationPref,
        foodPref,
        dietaryNotes,
        accessibilityNotes,
        language,
        explanationStyle,
        travelPace,
        budgetCategory,
        accessibilityOptions,
        hasTripOverrides,
      };
      window.sessionStorage.setItem(PLANNER_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    startingLocation,
    destination,
    departureDate,
    returnDate,
    adultsCount,
    childrenCount,
    totalBudget,
    currency,
    travelType,
    interests,
    transportationPref,
    accommodationPref,
    foodPref,
    dietaryNotes,
    accessibilityNotes,
    language,
    explanationStyle,
    travelPace,
    budgetCategory,
    accessibilityOptions,
    hasTripOverrides,
  ]);

  useEffect(() => {
    if (!generating) {
      setElapsedSeconds(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [generating]);

  const travellerValidation = validateTravellerTextInputs(adultsInput, childrenInput);
  const rawBudgetError = validateBudgetTextInput(budgetText);
  const budgetParsedLive = parseBudgetOrNull(budgetText, 9);
  const budgetError =
    budgetParsedLive !== null && budgetParsedLive > MAX_TOTAL_BUDGET ? rawBudgetError : null;
  const liveAdultsForDisplay = parseWholeNumberOrNull(adultsInput) ?? adultsCount;
  const liveChildrenForDisplay = parseWholeNumberOrNull(childrenInput) ?? childrenCount;
  const travellersCount = liveAdultsForDisplay + liveChildrenForDisplay;

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleTripAccessibility = (opt: AccessibilityOption) => {
    setHasTripOverrides(true);
    setAccessibilityOptions((prev) =>
      prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
    );
  };

  const fetchWeatherForCoords = async (lat: number, lng: number) => {
    setLoadingWeather(true);
    try {
      const res = await apiGet<{ weather: WeatherData }>(`/api/weather?lat=${lat}&lng=${lng}`);
      setWeather(res.weather);
    } catch {
      setWeather({ available: false, message: 'Weather preview unavailable.' });
    } finally {
      setLoadingWeather(false);
    }
  };

  const resolveValidatedTravellersForSubmit = (): {
    adults: number;
    children: number;
    total: number;
  } | null => {
    const validation = validateTravellerTextInputs(adultsInput, childrenInput);
    if (!validation.valid) {
      setError(
        validation.adultsError ||
          validation.childrenError ||
          validation.totalError ||
          'Please enter valid numbers for Adults and Children.'
      );
      return null;
    }

    const committedAdults = commitWholeNumberText(
      adultsInput,
      MIN_ADULTS,
      MAX_ADULTS,
      DEFAULT_ADULTS_COUNT
    );
    const committedChildren = commitWholeNumberText(
      childrenInput,
      MIN_CHILDREN,
      MAX_CHILDREN,
      DEFAULT_CHILDREN_COUNT
    );
    setAdultsInput(committedAdults.text);
    setAdultsCount(committedAdults.value);
    setChildrenInput(committedChildren.text);
    setChildrenCount(committedChildren.value);

    return {
      adults: committedAdults.value,
      children: committedChildren.value,
      total: committedAdults.value + committedChildren.value,
    };
  };

  const resolveValidatedBudgetForSubmit = (): number | null => {
    const parsed = parseBudgetOrNull(budgetText, 9);
    if (parsed === null) {
      setError(`Please enter a trip budget (at least ${MIN_TOTAL_BUDGET}).`);
      return null;
    }
    const budgetIssue = validateBudgetTextInput(budgetText);
    if (budgetIssue) {
      setError(budgetIssue);
      return null;
    }
    const committed = commitWholeNumberGeneric(budgetText, {
      min: MIN_TOTAL_BUDGET,
      max: MAX_TOTAL_BUDGET,
      fallback: MIN_TOTAL_BUDGET,
      allowEmpty: false,
      maxDigits: 9,
    });
    const finalBudget = committed.value ?? MIN_TOTAL_BUDGET;
    setBudgetText(committed.text);
    setTotalBudget(finalBudget);
    return finalBudget;
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (generatingLockRef.current) return;

    setError(null);
    setCanRetryError(false);
    setSuccessMsg(null);

    if (!user) {
      onRequireAuth();
      return;
    }

    if (startingLocation.trim().length < 2 || destination.trim().length < 2) {
      setError('Please enter both a valid starting location and destination.');
      return;
    }

    if (returnDate < departureDate) {
      setError('Return date must be on or after the departure date.');
      return;
    }

    const validTravellers = resolveValidatedTravellersForSubmit();
    if (!validTravellers) {
      return;
    }

    const validBudget = resolveValidatedBudgetForSubmit();
    if (validBudget === null) {
      return;
    }

    generatingLockRef.current = true;
    setGenerating(true);
    try {
      const res = await apiPost<{ generated: GeneratedItinerary }>('/api/trips/generate', {
        startingLocation: startingLocation.trim(),
        destination: destination.trim(),
        departureDate,
        returnDate,
        travellersCount: validTravellers.total,
        adultsCount: validTravellers.adults,
        childrenCount: validTravellers.children,
        totalBudget: validBudget,
        currency,
        travelType,
        interests,
        transportationPref,
        accommodationPref,
        foodPref,
        dietaryNotes: dietaryNotes.trim(),
        accessibilityNotes: accessibilityNotes.trim(),
        language,
        explanationStyle,
        travelPace,
        budgetCategory,
        accessibilityOptions,
      });

      if (!validateGeneratedItineraryPayload(res.generated)) {
        setError(
          'The generated itinerary was incomplete. Your trip details are preserved — please click Try Again.'
        );
        setCanRetryError(true);
        return;
      }

      setItinerary(res.generated);
      setEditing(false);
      if (
        typeof res.generated.destinationLat === 'number' &&
        typeof res.generated.destinationLng === 'number'
      ) {
        fetchWeatherForCoords(res.generated.destinationLat, res.generated.destinationLng);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
        setCanRetryError(
          err.retryable || err.status >= 500 || err.status === 429 || err.status === 0
        );
      } else {
        setError(
          'Unable to generate your itinerary right now. Your trip details remain intact — please try again.'
        );
        setCanRetryError(true);
      }
    } finally {
      generatingLockRef.current = false;
      setGenerating(false);
    }
  };

  const handleSaveTrip = async (saveAsStatus: 'planned' | 'saved') => {
    if (!itinerary || savingLockRef.current) return;
    if (!user) {
      onRequireAuth();
      return;
    }

    const validationIssue = validateItineraryForSave(itinerary);
    if (validationIssue) {
      setError(validationIssue);
      setCanRetryError(false);
      return;
    }

    const validTravellers = resolveValidatedTravellersForSubmit();
    if (!validTravellers) {
      return;
    }

    const validBudget = resolveValidatedBudgetForSubmit();
    if (validBudget === null) {
      return;
    }

    savingLockRef.current = true;
    setSaving(true);
    setError(null);
    setCanRetryError(false);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const res = await apiPost<{ trip: Trip }>('/api/trips', {
        startingLocation: startingLocation.trim(),
        destination: destination.trim(),
        destinationId: prefillDestObj?.id ?? null,
        destinationLat: itinerary.destinationLat,
        destinationLng: itinerary.destinationLng,
        destinationImageUrl: prefillDestObj?.imageUrl ?? null,
        departureDate,
        returnDate,
        timezone,
        travellersCount: validTravellers.total,
        adultsCount: validTravellers.adults,
        childrenCount: validTravellers.children,
        totalBudget: validBudget,
        currency,
        travelType,
        interests,
        transportationPref,
        accommodationPref,
        foodPref,
        language,
        explanationStyle,
        travelPace,
        budgetCategory,
        accessibilityOptions,
        accessibilityNotes: accessibilityNotes.trim(),
        dietaryNotes: dietaryNotes.trim(),
        status: saveAsStatus,
        title: itinerary.title.trim(),
        overview: itinerary.overview.trim(),
        estimatedTotalUsd: itinerary.estimatedTotalUsd,
        budgetBreakdown: itinerary.budgetBreakdown,
        travelTips: itinerary.travelTips,
        days: itinerary.days,
      });

      setSuccessMsg(
        saveAsStatus === 'saved'
          ? 'Trip saved to Saved Trips for later.'
          : 'Trip saved to My Trips dashboard.'
      );
      onTripSaved(res.trip.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save trip right now.');
    } finally {
      savingLockRef.current = false;
      setSaving(false);
    }
  };

  const updateBudgetBreakdown = (next: BudgetBreakdown) => {
    if (!itinerary) return;
    const sum =
      next.transportation +
      next.accommodation +
      next.food +
      next.activities +
      next.shopping +
      next.other;
    setItinerary({
      ...itinerary,
      budgetBreakdown: next,
      estimatedTotalUsd: sum,
    });
  };

  const updateDay = (dayIndex: number, updatedDay: DayPlan) => {
    if (!itinerary) return;
    const updatedDays = itinerary.days.map((d, idx) => (idx === dayIndex ? updatedDay : d));
    setItinerary({ ...itinerary, days: updatedDays });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[#2563EB]">Gemini AI Itinerary &amp; Budget Engine</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
          AI Trip Planner
        </h1>
        <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
          Specify your origin, destination, dates, group size, budget, and travel preferences.
          TravelMind AI creates a structured day-by-day schedule you can edit, export as PDF, and
          save to My Trips.
        </p>

        {/* Active Preferences Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-2.5 text-xs text-[#0369A1]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-bold text-[#0F172A]">
              {hasTripOverrides ? 'Custom Preferences (This Trip Only):' : 'Active Profile Preferences:'}
            </span>
            <span>{language}</span>
            <span>·</span>
            <span>{explanationStyle} style</span>
            <span>·</span>
            <span>{currency}</span>
            <span>·</span>
            <span>{travelPace} pace</span>
            <span>·</span>
            <span>{budgetCategory}</span>
            <span>·</span>
            <span>{foodPref}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowTripOverrides((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showTripOverrides ? 'Hide Trip Overrides' : 'Customize for This Trip'}</span>
            </button>
            {hasTripOverrides && user && (
              <button
                type="button"
                onClick={applyProfileDefaultsToPlanner}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#0F172A]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Use Profile Defaults</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Planning Form */}
      <form
        onSubmit={handleGenerate}
        className="sky-card rounded-3xl border border-[#E0F2FE] p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="origin-input">
              Starting Location
            </label>
            <input
              id="origin-input"
              type="text"
              required
              value={startingLocation}
              onChange={(e) => setStartingLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="dest-input">
              Destination
            </label>
            <input
              id="dest-input"
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Kyoto, Japan"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="dep-date">
              Departure Date
            </label>
            <input
              id="dep-date"
              type="date"
              required
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono-num focus:outline-none focus:border-[#38BDF8]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="ret-date">
              Return Date
            </label>
            <input
              id="ret-date"
              type="date"
              required
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono-num focus:outline-none focus:border-[#38BDF8]"
            />
          </div>
        </div>

        {/* Travellers & Budget Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="adults-input">
              Adults
            </label>
            <NumericInput
              id="adults-input"
              value={adultsCount}
              min={MIN_ADULTS}
              max={MAX_ADULTS}
              fallback={DEFAULT_ADULTS_COUNT}
              maxDigits={2}
              aria-invalid={Boolean(travellerValidation.adultsError)}
              aria-describedby={travellerValidation.adultsError ? 'adults-error' : undefined}
              onRawTextChange={setAdultsInput}
              onValueChange={(nextVal) => {
                if (nextVal !== null) setAdultsCount(nextVal);
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono-num focus:outline-none ${
                travellerValidation.adultsError
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-200 focus:border-[#38BDF8]'
              }`}
            />
            {travellerValidation.adultsError && (
              <p id="adults-error" className="text-[11px] font-medium text-rose-600">
                {travellerValidation.adultsError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="children-input">
              Children
            </label>
            <NumericInput
              id="children-input"
              value={childrenCount}
              min={MIN_CHILDREN}
              max={MAX_CHILDREN}
              fallback={DEFAULT_CHILDREN_COUNT}
              maxDigits={2}
              aria-invalid={Boolean(travellerValidation.childrenError)}
              aria-describedby={travellerValidation.childrenError ? 'children-error' : undefined}
              onRawTextChange={setChildrenInput}
              onValueChange={(nextVal) => {
                if (nextVal !== null) setChildrenCount(nextVal);
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono-num focus:outline-none ${
                travellerValidation.childrenError
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-200 focus:border-[#38BDF8]'
              }`}
            />
            {travellerValidation.childrenError && (
              <p id="children-error" className="text-[11px] font-medium text-rose-600">
                {travellerValidation.childrenError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="total-travellers">
              Total Travellers
            </label>
            <input
              id="total-travellers"
              type="text"
              readOnly
              aria-describedby={travellerValidation.totalError ? 'total-travellers-error' : undefined}
              value={`${travellersCount} Traveller${travellersCount > 1 ? 's' : ''}`}
              className={`w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-mono-num text-slate-700 ${
                travellerValidation.totalError ? 'border-rose-400' : 'border-slate-200'
              }`}
            />
            {travellerValidation.totalError && (
              <p id="total-travellers-error" className="text-[11px] font-medium text-rose-600">
                {travellerValidation.totalError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="budget-input">
              Total Budget ({currency})
            </label>
            <NumericInput
              id="budget-input"
              value={totalBudget}
              min={MIN_TOTAL_BUDGET}
              max={MAX_TOTAL_BUDGET}
              fallback={MIN_TOTAL_BUDGET}
              maxDigits={9}
              required
              aria-invalid={Boolean(budgetError)}
              aria-describedby={budgetError ? 'budget-error' : undefined}
              onRawTextChange={setBudgetText}
              onValueChange={(nextVal) => {
                if (nextVal !== null) setTotalBudget(nextVal);
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono-num focus:outline-none ${
                budgetError
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-200 focus:border-[#38BDF8]'
              }`}
            />
            {budgetError && (
              <p id="budget-error" className="text-[11px] font-medium text-rose-600">
                {budgetError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="currency-select">
              Currency (This Trip)
            </label>
            <select
              id="currency-select"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setHasTripOverrides(true);
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="USD">USD ($)</option>
              <option value="INR">INR (₹)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CAD">CAD (CA$)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>
        </div>

        {/* Travel Type Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#0F172A]">Travel Type</span>
          <div className="flex flex-wrap gap-2">
            {TRAVEL_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTravelType(type)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  travelType === type
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F0F9FF] text-[#0F172A] hover:bg-[#E0F2FE]'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {/* Preferences Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="transit-pref">
              Preferred Transportation
            </label>
            <select
              id="transit-pref"
              value={transportationPref}
              onChange={(e) => setTransportationPref(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              <option>Flights + Public Transit</option>
              <option>Train & High-Speed Rail</option>
              <option>Rental Car / Road Trip</option>
              <option>Local Rideshare & Walking</option>
              <option>Coastal Ferries & Mixed Transit</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="stay-pref">
              Accommodation Preference
            </label>
            <select
              id="stay-pref"
              value={accommodationPref}
              onChange={(e) => {
                setAccommodationPref(e.target.value);
                setHasTripOverrides(true);
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              {ACCOMMODATION_PREFERENCES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="food-pref">
              Food Preferences
            </label>
            <select
              id="food-pref"
              value={foodPref}
              onChange={(e) => {
                setFoodPref(e.target.value);
                setHasTripOverrides(true);
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              {FOOD_PREFERENCES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Individual Trip Preference Overrides Panel (never mutates permanent profile) */}
        {showTripOverrides && (
          <div className="rounded-2xl border border-[#BAE6FD] bg-[#F8FAFC] p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Trip-Specific Overrides
                </h2>
                <p className="text-xs text-slate-600">
                  Adjust language, explanation depth, pace, budget category, or accessibility for
                  this trip only without changing your saved Profile preferences.
                </p>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={applyProfileDefaultsToPlanner}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline self-start sm:self-auto shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset to Profile Defaults</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="trip-lang">
                  Output Language
                </label>
                <select
                  id="trip-lang"
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value as PreferredLanguage);
                    setHasTripOverrides(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#38BDF8]"
                >
                  {PREFERRED_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="trip-style">
                  Explanation Style
                </label>
                <select
                  id="trip-style"
                  value={explanationStyle}
                  onChange={(e) => {
                    setExplanationStyle(e.target.value as ExplanationStyle);
                    setHasTripOverrides(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#38BDF8]"
                >
                  {EXPLANATION_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="trip-pace">
                  Travel Pace
                </label>
                <select
                  id="trip-pace"
                  value={travelPace}
                  onChange={(e) => {
                    setTravelPace(e.target.value as TravelPace);
                    setHasTripOverrides(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#38BDF8]"
                >
                  {TRAVEL_PACES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="trip-budget-cat">
                  Budget Category
                </label>
                <select
                  id="trip-budget-cat"
                  value={budgetCategory}
                  onChange={(e) => {
                    setBudgetCategory(e.target.value as BudgetCategory);
                    setHasTripOverrides(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#38BDF8]"
                >
                  {BUDGET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#0F172A]">
                Accessibility Requirements (This Trip)
              </span>
              <div className="flex flex-wrap gap-2">
                {ACCESSIBILITY_OPTIONS.map((opt) => {
                  const active = accessibilityOptions.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleTripAccessibility(opt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#E0F2FE] border-[#2563EB] text-[#0369A1]'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-[#BAE6FD]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Dietary & Accessibility Notes (pre-populated from profile when available) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="dietary-notes">
              Dietary Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="dietary-notes"
              type="text"
              value={dietaryNotes}
              onChange={(e) => {
                setDietaryNotes(e.target.value);
                setHasTripOverrides(true);
              }}
              placeholder="e.g. Vegetarian, nut allergy, vegan breakfast"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="accessibility-notes">
              Accessibility &amp; Pace Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="accessibility-notes"
              type="text"
              value={accessibilityNotes}
              onChange={(e) => {
                setAccessibilityNotes(e.target.value);
                setHasTripOverrides(true);
              }}
              placeholder="e.g. Step-free transit, relaxed morning pace"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
            />
          </div>
        </div>

        {/* Interests */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#0F172A]">Travel Interests</span>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((item) => {
              const selected = interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1]'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-[#BAE6FD]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3.5 text-sm text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold text-rose-900">Itinerary generation could not finish</p>
                <p className="text-xs sm:text-sm text-rose-700 leading-relaxed">{error}</p>
              </div>
            </div>
            {canRetryError && (
              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={generating}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60 transition-colors shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <p className="text-xs text-slate-500">
            {user
              ? 'Signed in — your generated plans can be saved directly to My Trips.'
              : 'Sign in with Google or email to generate and save personalised Gemini itineraries.'}
          </p>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating Personalised Itinerary...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate AI Itinerary</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Professional Loading Indicator (strictly no fake progress percentage) */}
      {generating && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          aria-live="polite"
          className="space-y-6"
        >
          <div className="sky-card rounded-3xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#E0F2FE]/40 p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Compass className="h-5 w-5 animate-spin" style={{ animationDuration: '2.8s' }} aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Crafting your {destination.trim() || 'travel'} itinerary in {language}...
                  </h2>
                  <div className="min-h-[20px]">
                    <AnimatePresence mode="wait">
                      <motion.p
                        key={Math.floor(elapsedSeconds / 3) % PLANNER_LOADING_STEPS.length}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.24 }}
                        className="text-xs sm:text-sm font-medium text-[#0369A1]"
                      >
                        {
                          PLANNER_LOADING_STEPS[
                            Math.floor(elapsedSeconds / 3) % PLANNER_LOADING_STEPS.length
                          ]
                        }
                      </motion.p>
                    </AnimatePresence>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    Preparing your {travelPace.toLowerCase()} day-by-day schedule ({departureDate} to{' '}
                    {returnDate}) in {explanationStyle.toLowerCase()} style, matching{' '}
                    {foodPref.toLowerCase()} dining and {totalBudget} {currency} target budget.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#BAE6FD] text-xs font-mono-num font-semibold text-[#0369A1] shrink-0 self-start sm:self-center">
                Elapsed: {elapsedSeconds}s
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-pulse">
            <div className="h-64 rounded-2xl bg-[#F0F9FF] border border-[#E0F2FE]" />
            <div className="h-64 rounded-2xl bg-slate-100 border border-slate-200/60" />
          </div>
        </motion.div>
      )}

      {/* Generated Result */}
      {itinerary && !generating && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Header Actions */}
          <div className="sky-card rounded-3xl border border-[#E0F2FE] p-6 sm:p-8 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
              <div className="space-y-2 max-w-3xl">
                <p className="text-xs font-semibold text-[#2563EB]">
                  {startingLocation} → {destination} · {departureDate} to {returnDate} ·{' '}
                  {travellersCount} Traveller(s) · {language} ({explanationStyle})
                </p>
                {editing ? (
                  <input
                    type="text"
                    value={itinerary.title}
                    onChange={(e) => setItinerary({ ...itinerary, title: e.target.value })}
                    className="w-full rounded-xl border border-[#38BDF8] px-3 py-2 font-display text-2xl font-bold text-[#0F172A]"
                  />
                ) : (
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                    {itinerary.title}
                  </h2>
                )}
                {editing ? (
                  <textarea
                    rows={3}
                    value={itinerary.overview}
                    onChange={(e) => setItinerary({ ...itinerary, overview: e.target.value })}
                    className="w-full rounded-xl border border-[#38BDF8] px-3 py-2 text-sm text-slate-700"
                  />
                ) : (
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {itinerary.overview}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSaveTrip('planned')}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{saving ? 'Saving...' : 'Save Trip'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTrip('saved')}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] transition-colors whitespace-nowrap"
                >
                  <span>Save for Later</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  <Edit3 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <span>{editing ? 'Done Editing' : 'Edit Itinerary'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerate()}
                  disabled={generating || saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-4 w-4 text-[#2563EB] ${generating ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadItineraryPdf({
                      title: itinerary.title,
                      startingLocation,
                      destinationName: destination,
                      departureDate,
                      returnDate,
                      travellersCount,
                      travelType,
                      totalBudget,
                      currency,
                      estimatedTotalUsd: itinerary.estimatedTotalUsd,
                      overview: itinerary.overview,
                      budgetBreakdown: itinerary.budgetBreakdown,
                      travelTips: itinerary.travelTips,
                      days: itinerary.days,
                      fxRates,
                      language,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          </div>

          {/* Smart Budget Calculator + Map & Weather */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7">
              <SmartBudgetCalculator
                breakdown={itinerary.budgetBreakdown}
                totalBudget={totalBudget}
                travellersCount={travellersCount}
                currency={currency}
                fxRates={fxRates}
                editable={editing}
                onChange={updateBudgetBreakdown}
              />
            </div>

            <div className="lg:col-span-5 space-y-6">
              <DestinationMap
                center={{
                  lat: itinerary.destinationLat || 35.0116,
                  lng: itinerary.destinationLng || 135.7681,
                }}
                title={destination}
                heightClass="h-72"
              />
              <WeatherWidget
                weather={weather}
                loading={loadingWeather}
                locationName={destination}
              />
            </div>
          </div>

          {/* Day-wise Itinerary */}
          <div className="space-y-6">
            <h3 className="font-display text-2xl font-bold text-[#0F172A]">
              Day-by-Day Itinerary ({itinerary.days.length} Days)
            </h3>

            <div className="space-y-6">
              {itinerary.days.map((day, idx) => (
                <DayItineraryCard
                  key={day.dayNumber}
                  day={day}
                  editing={editing}
                  currency={currency}
                  fxRates={fxRates}
                  onChange={(updatedDay) => updateDay(idx, updatedDay)}
                />
              ))}
            </div>
          </div>

          {/* Travel Tips */}
          {itinerary.travelTips.length > 0 && (
            <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Personalised Travel Tips
              </h3>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm text-slate-600">
                {itinerary.travelTips.map((tip, idx) => (
                  <li key={idx}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};
