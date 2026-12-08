import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  BedDouble,
  CheckCircle2,
  Coins,
  Compass,
  Eye,
  Gauge,
  Languages,
  Lock,
  LogOut,
  MessageSquareText,
  RotateCcw,
  Save,
  Trash2,
  User,
  Utensils,
  Wallet,
} from 'lucide-react';
import { apiGet } from '../services/api.ts';
import type { AppPage, SavedPlace, Trip } from '../types/travel.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import {
  ACCESSIBILITY_META,
  ACCESSIBILITY_OPTIONS,
  ACCOMMODATION_META,
  ACCOMMODATION_PREFERENCES,
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_META,
  CURRENCY_META,
  DEFAULT_TRAVEL_PREFERENCES,
  EXPLANATION_STYLES,
  EXPLANATION_STYLE_META,
  FOOD_META,
  FOOD_PREFERENCES,
  LANGUAGE_META,
  PREFERRED_CURRENCIES,
  PREFERRED_LANGUAGES,
  TRAVEL_PACES,
  TRAVEL_PACE_META,
  getPreferencePreviewSample,
  type AccessibilityOption,
  type AccommodationPreference,
  type BudgetCategory,
  type ExplanationStyle,
  type FoodPreference,
  type PreferredCurrency,
  type PreferredLanguage,
  type TravelPace,
} from '../shared/preferences.ts';

interface ProfilePageProps {
  onNavigate: (page: AppPage) => void;
  onRequireAuth?: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onNavigate, onRequireAuth }) => {
  const { user, loading: authLoading, logout, updateDisplayName, deleteAccount } = useAuth();
  const {
    dbUser,
    profile,
    preferences,
    loading: prefsLoading,
    savePreferences,
    resetPreferences,
  } = usePreferences();

  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [bio, setBio] = useState('');

  // 8 Personalized My Travel Preferences states
  const [language, setLanguage] = useState<PreferredLanguage>(DEFAULT_TRAVEL_PREFERENCES.language);
  const [explanationStyle, setExplanationStyle] = useState<ExplanationStyle>(
    DEFAULT_TRAVEL_PREFERENCES.explanationStyle
  );
  const [preferredCurrency, setPreferredCurrency] = useState<PreferredCurrency>(
    DEFAULT_TRAVEL_PREFERENCES.preferredCurrency
  );
  const [foodPreference, setFoodPreference] = useState<FoodPreference>(
    DEFAULT_TRAVEL_PREFERENCES.foodPreference
  );
  const [dietaryPreferences, setDietaryPreferences] = useState('');
  const [accommodationPreference, setAccommodationPreference] = useState<AccommodationPreference>(
    DEFAULT_TRAVEL_PREFERENCES.accommodationPreference
  );
  const [travelPace, setTravelPace] = useState<TravelPace>(DEFAULT_TRAVEL_PREFERENCES.travelPace);
  const [budgetCategory, setBudgetCategory] = useState<BudgetCategory>(
    DEFAULT_TRAVEL_PREFERENCES.budgetCategory
  );
  const [accessibilityOptions, setAccessibilityOptions] = useState<AccessibilityOption[]>([]);
  const [accessibilityNotes, setAccessibilityNotes] = useState('');

  const [tripCount, setTripCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [statsLoading, setStatsLoading] = useState(true);

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Sync local form state whenever profile/preferences load or change
  useEffect(() => {
    setDisplayName(dbUser?.displayName || user?.displayName || '');
    setHomeCity(profile?.homeCity || '');
    setBio(profile?.bio || '');
    setLanguage(preferences.language);
    setExplanationStyle(preferences.explanationStyle);
    setPreferredCurrency(preferences.preferredCurrency);
    setFoodPreference(preferences.foodPreference);
    setDietaryPreferences(preferences.dietaryPreferences);
    setAccommodationPreference(preferences.accommodationPreference);
    setTravelPace(preferences.travelPace);
    setBudgetCategory(preferences.budgetCategory);
    setAccessibilityOptions(preferences.accessibilityOptions);
    setAccessibilityNotes(preferences.accessibilityNotes);
  }, [dbUser, profile, preferences, user?.displayName]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setStatsLoading(false);
      return;
    }

    let active = true;
    setStatsLoading(true);
    Promise.all([
      apiGet<{ trips: Trip[] }>('/api/trips', true),
      apiGet<{ savedPlaces: SavedPlace[] }>('/api/saved-places', true),
    ])
      .then(([tripsRes, savedRes]) => {
        if (!active) return;
        setTripCount(tripsRes.trips.length);
        setCompletedCount(tripsRes.trips.filter((t) => t.status === 'completed').length);
        setSavedCount(savedRes.savedPlaces.length);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load profile stats.');
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const toggleAccessibilityOption = (option: AccessibilityOption) => {
    setAccessibilityOptions((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const cleanDisplayName = displayName.trim();
      await savePreferences({
        displayName: cleanDisplayName || undefined,
        homeCity: homeCity.trim(),
        bio: bio.trim(),
        language,
        explanationStyle,
        preferredCurrency,
        foodPreference,
        dietaryPreferences: dietaryPreferences.trim(),
        accommodationPreference,
        travelPace,
        travelStyle: travelPace,
        budgetCategory,
        accessibilityOptions,
        accessibilityNotes: accessibilityNotes.trim(),
      });
      if (cleanDisplayName && cleanDisplayName !== user?.displayName) {
        await updateDisplayName(cleanDisplayName).catch(() => {});
      }
      setSavedMsg(
        `Preferences saved (${language} · ${explanationStyle} · ${preferredCurrency}). Future AI plans and assistant chats will use these defaults.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setResetting(true);
    setError(null);
    setSavedMsg(null);
    try {
      await resetPreferences();
      setSavedMsg(
        'Travel preferences reset to defaults (English, Standard, USD, Balanced pace, Moderate budget).'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reset preferences.');
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setDeletingAccount(true);
    setError(null);
    try {
      await deleteAccount();
      onNavigate('home');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
      setDeletingAccount(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Sign In to View Profile</h1>
        <p className="text-sm text-slate-600">
          Manage your language, explanation style, preferred currency, dining, stay, pace, and
          accessibility settings.
        </p>
        <button
          type="button"
          onClick={() => (onRequireAuth ? onRequireAuth() : onNavigate('auth'))}
          className="px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const isLoading = authLoading || prefsLoading || statsLoading;
  const previewSample = getPreferencePreviewSample(language, explanationStyle);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center shrink-0">
            <User className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {displayName || dbUser?.email || 'Traveler Profile'}
            </h1>
            <p className="text-sm text-slate-500">{dbUser?.email || user?.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await logout();
            onNavigate('home');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 self-start sm:self-auto"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('trips')}
          className="sky-card rounded-2xl border border-[#E0F2FE] p-4 text-left hover:border-[#38BDF8]"
        >
          <p className="text-xs text-slate-500">Total Trips</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono-num mt-1">{tripCount}</p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('trips')}
          className="sky-card rounded-2xl border border-[#E0F2FE] p-4 text-left hover:border-[#38BDF8]"
        >
          <p className="text-xs text-slate-500">Completed Trips</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">{completedCount}</p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="sky-card rounded-2xl border border-[#E0F2FE] p-4 text-left hover:border-[#38BDF8]"
        >
          <p className="text-xs text-slate-500">Saved Places</p>
          <p className="text-2xl font-bold text-[#2563EB] font-mono-num mt-1">{savedCount}</p>
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <div className="h-48 rounded-3xl bg-slate-100 animate-pulse" />
          <div className="h-96 rounded-3xl bg-[#F0F9FF] animate-pulse" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-8">
          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
            >
              {error}
            </div>
          )}

          {savedMsg && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedMsg}</span>
            </div>
          )}

          {/* Account Identity Card */}
          <section className="sky-card rounded-3xl border border-[#E0F2FE] p-6 sm:p-8 space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#2563EB]">Account Details</p>
              <h2 className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
                Traveler Identity
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="prof-name">
                  Display Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="prof-city">
                  Home Departure City
                </label>
                <input
                  id="prof-city"
                  type="text"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                  placeholder="e.g. Hyderabad, India or Seattle, USA"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="prof-bio">
                Traveler Bio
              </label>
              <textarea
                id="prof-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us about your favorite destinations and travel goals..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          </section>

          {/* Dedicated Section: My Travel Preferences */}
          <section
            aria-labelledby="my-travel-preferences-heading"
            className="sky-card rounded-3xl border border-[#BAE6FD] p-6 sm:p-8 space-y-7"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E0F2FE] pb-5">
              <div>
                <p className="text-xs font-semibold text-[#2563EB]">
                  Profile → My Travel Preferences
                </p>
                <h2
                  id="my-travel-preferences-heading"
                  className="font-display text-2xl font-bold text-[#0F172A] mt-0.5"
                >
                  My Travel Preferences
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Customize how TravelMind AI communicates, converts costs, and shapes itineraries.
                  You can update or override these for any individual trip at any time.
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetDefaults}
                disabled={resetting || saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-[#F0F9FF] hover:border-[#38BDF8] disabled:opacity-50 self-start sm:self-auto shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>{resetting ? 'Resetting...' : 'Reset to Default'}</span>
              </button>
            </div>

            {/* A. Language & B. Explanation Style */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* A. Language */}
              <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Languages className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#0F172A]">Language</h3>
                </div>
                <p className="text-xs text-slate-500">
                  Choose the language for AI itineraries and Travel Assistant responses.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PREFERRED_LANGUAGES.map((lang) => {
                    const meta = LANGUAGE_META[lang];
                    const selected = language === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setLanguage(lang)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm'
                            : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                        }`}
                      >
                        <p className="text-sm font-bold">{meta.label}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            selected ? 'text-[#BAE6FD]' : 'text-slate-500'
                          }`}
                        >
                          {meta.nativeLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600">{LANGUAGE_META[language].description}</p>
              </div>

              {/* B. Explanation Style */}
              <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <MessageSquareText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Explanation Style
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Control how detailed or beginner-friendly AI recommendations sound.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {EXPLANATION_STYLES.map((style) => {
                    const selected = explanationStyle === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setExplanationStyle(style)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm'
                            : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                        }`}
                      >
                        <p className="text-sm font-bold">{EXPLANATION_STYLE_META[style].label}</p>
                        <p
                          className={`text-[11px] mt-1 leading-snug ${
                            selected ? 'text-[#E0F2FE]' : 'text-slate-500'
                          }`}
                        >
                          {style === 'Simple'
                            ? 'Short & clear'
                            : style === 'Standard'
                              ? 'Balanced & clear'
                              : 'Pro depth'}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600">
                  {EXPLANATION_STYLE_META[explanationStyle].description}
                </p>
              </div>
            </div>

            {/* Live Preference Preview */}
            <div className="rounded-2xl border border-[#7DD3FC] bg-gradient-to-br from-[#F0F9FF] via-white to-[#E0F2FE]/50 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    Preference Preview — How TravelMind AI Will Communicate
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-1 rounded-lg">
                  {language} · {explanationStyle}
                </span>
              </div>
              <p className="text-sm text-[#0F172A] leading-relaxed bg-white/90 border border-[#BAE6FD] rounded-xl p-4">
                {previewSample}
              </p>
              <p className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  <strong>Currency:</strong> {preferredCurrency} ({CURRENCY_META[preferredCurrency].symbol})
                </span>
                <span>·</span>
                <span>
                  <strong>Food:</strong> {foodPreference}
                </span>
                <span>·</span>
                <span>
                  <strong>Stay:</strong> {accommodationPreference}
                </span>
                <span>·</span>
                <span>
                  <strong>Pace:</strong> {travelPace}
                </span>
                <span>·</span>
                <span>
                  <strong>Budget:</strong> {budgetCategory}
                </span>
                {accessibilityOptions.length > 0 && (
                  <>
                    <span>·</span>
                    <span>
                      <strong>Access:</strong> {accessibilityOptions.join(', ')}
                    </span>
                  </>
                )}
              </p>
            </div>

            {/* C. Preferred Currency */}
            <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Preferred Currency
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Manually select your default currency for estimates across Explore, Planner, Smart
                Budget Calculator, and PDF exports (converted from live FX rates).
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {PREFERRED_CURRENCIES.map((code) => {
                  const meta = CURRENCY_META[code];
                  const selected = preferredCurrency === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPreferredCurrency(code)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm'
                          : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                      }`}
                    >
                      <p className="text-sm font-bold font-mono-num">
                        {meta.code} ({meta.symbol})
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 truncate ${
                          selected ? 'text-[#E0F2FE]' : 'text-slate-500'
                        }`}
                      >
                        {meta.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* D. Food Preferences */}
            <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Utensils className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Food Preferences
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {FOOD_PREFERENCES.map((opt) => {
                  const selected = foodPreference === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFoodPreference(opt)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'bg-[#E0F2FE] border-[#2563EB] text-[#0F172A] ring-1 ring-[#2563EB]'
                          : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                      }`}
                    >
                      <p className="text-sm font-bold">{FOOD_META[opt].label}</p>
                      <p className="text-xs text-slate-600 mt-1 leading-snug">
                        {FOOD_META[opt].description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="pref-diet-note">
                  Additional Dietary Notes{' '}
                  <span className="font-normal text-slate-500">
                    ({foodPreference === 'Other dietary requirements' ? 'specify requirements' : 'optional — e.g. nut allergy, gluten-free'})
                  </span>
                </label>
                <input
                  id="pref-diet-note"
                  type="text"
                  value={dietaryPreferences}
                  onChange={(e) => setDietaryPreferences(e.target.value)}
                  placeholder="e.g. No peanuts, gluten-free breakfast, mild spice"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {/* E. Accommodation */}
            <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BedDouble className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">Accommodation</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ACCOMMODATION_PREFERENCES.map((opt) => {
                  const selected = accommodationPreference === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAccommodationPreference(opt)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'bg-[#E0F2FE] border-[#2563EB] text-[#0F172A] ring-1 ring-[#2563EB]'
                          : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                      }`}
                    >
                      <p className="text-sm font-bold">{ACCOMMODATION_META[opt].label}</p>
                      <p className="text-xs text-slate-600 mt-1 leading-snug">
                        {ACCOMMODATION_META[opt].description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* F. Travel Pace & G. Budget Category */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* F. Travel Pace */}
              <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#0F172A]">Travel Pace</h3>
                </div>
                <div className="space-y-2.5">
                  {TRAVEL_PACES.map((pace) => {
                    const selected = travelPace === pace;
                    return (
                      <button
                        key={pace}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setTravelPace(pace)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                          selected
                            ? 'bg-[#E0F2FE] border-[#2563EB] text-[#0F172A] ring-1 ring-[#2563EB]'
                            : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                        }`}
                      >
                        <p className="text-sm font-bold">{TRAVEL_PACE_META[pace].label}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {TRAVEL_PACE_META[pace].description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* G. Budget Category */}
              <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Budget Category
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {BUDGET_CATEGORIES.map((cat) => {
                    const selected = budgetCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setBudgetCategory(cat)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          selected
                            ? 'bg-[#E0F2FE] border-[#2563EB] text-[#0F172A] ring-1 ring-[#2563EB]'
                            : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#38BDF8]'
                        }`}
                      >
                        <p className="text-sm font-bold">{BUDGET_CATEGORY_META[cat].label}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-snug">
                          {BUDGET_CATEGORY_META[cat].description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* H. Accessibility */}
            <div className="rounded-2xl border border-[#E0F2FE] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Accessibility className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Accessibility <span className="text-xs font-normal text-slate-500">(select all that apply)</span>
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ACCESSIBILITY_OPTIONS.map((opt) => {
                  const checked = accessibilityOptions.includes(opt);
                  return (
                    <label
                      key={opt}
                      className={`rounded-xl border p-3.5 cursor-pointer flex items-start gap-3 transition-all ${
                        checked
                          ? 'bg-[#E0F2FE] border-[#2563EB] ring-1 ring-[#2563EB]'
                          : 'bg-white border-slate-200 hover:border-[#38BDF8]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAccessibilityOption(opt)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#38BDF8]"
                      />
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">
                          {ACCESSIBILITY_META[opt].label}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {ACCESSIBILITY_META[opt].description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="pt-1 space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="pref-access-note">
                  Other Accessibility Requirements or Notes{' '}
                  <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="pref-access-note"
                  type="text"
                  value={accessibilityNotes}
                  onChange={(e) => setAccessibilityNotes(e.target.value)}
                  placeholder="e.g. Ground-floor rooms preferred, elevator access, quiet rest stops"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {/* Save & Reset Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#E0F2FE]">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
                <span>Saved automatically to your PostgreSQL profile and synced across devices.</span>
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  disabled={resetting || saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-[#F8FAFC] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{resetting ? 'Resetting...' : 'Reset to Default'}</span>
                </button>
                <button
                  type="submit"
                  disabled={saving || resetting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{saving ? 'Saving Preferences...' : 'Save Preferences'}</span>
                </button>
              </div>
            </div>
          </section>
        </form>
      )}

      {!isLoading && user && (
        <section className="rounded-3xl border border-rose-200 bg-rose-50/40 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Account Data &amp; Privacy
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently remove your TravelMind AI profile, saved itineraries, travel memories,
              chat history, and saved places from PostgreSQL.
            </p>
          </div>

          {confirmDeleteAccount ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                disabled={deletingAccount}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAccount}
                disabled={deletingAccount}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{deletingAccount ? 'Deleting...' : 'Confirm Permanent Delete'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 text-xs font-semibold hover:bg-rose-50 shrink-0 self-start sm:self-auto"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Account &amp; Data</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
};
