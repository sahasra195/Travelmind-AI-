import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Globe2,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../services/api.ts';
import type {
  Destination,
  DestinationPagination,
  DestinationsTaxonomy,
  ExternalPlaceDetails,
  ExternalPlaceResult,
  ExternalPlaceSuggestion,
  SavedPlace,
} from '../types/travel.ts';
import { DestinationVisual } from '../components/DestinationVisual.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import { formatUsdEstimateInCurrency } from '../utils/currency.ts';
import { isSafeExternalHttpUrl } from '../utils/urlValidation.ts';

const TravelGlobe3D = lazy(() => import('../components/TravelGlobe3D.tsx'));

interface ExplorePageProps {
  initialQuery?: string;
  initialCategory?: string;
  onOpenDestination: (slug: string) => void;
  onOpenExternalPlace?: (placeId: string) => void;
  onPlanDestination: (destinationName: string) => void;
  onRequireAuth: () => void;
}

const DISCOVERY_FILTERS = [
  { id: 'All', label: 'All' },
  { id: 'Popular', label: 'Popular' },
  { id: 'Pilgrimage', label: 'Pilgrimage' },
  { id: 'Hidden Gems', label: 'Hidden Gems' },
  { id: 'Nature', label: 'Nature' },
  { id: 'Adventure', label: 'Adventure' },
  { id: 'Beach', label: 'Beaches' },
  { id: 'hill-station', label: 'Hill Stations', isType: true },
  { id: 'Historical', label: 'Historical' },
  { id: 'Budget-Friendly', label: 'Budget-Friendly' },
  { id: 'Family-Friendly', label: 'Family-Friendly' },
] as const;

interface CatalogMatchSuggestion {
  id: number;
  slug: string;
  name: string;
  city: string;
  stateOrProvince: string;
  country: string;
  continent: string;
  destinationType: string;
}

export const ExplorePage: React.FC<ExplorePageProps> = ({
  initialQuery = '',
  initialCategory = 'All',
  onOpenDestination,
  onOpenExternalPlace,
  onPlanDestination,
  onRequireAuth,
}) => {
  const { user } = useAuth();
  const { preferences, fxRates } = usePreferences();
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  const [taxonomy, setTaxonomy] = useState<DestinationsTaxonomy | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [pagination, setPagination] = useState<DestinationPagination>({
    page: 1,
    limit: 18,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });

  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & Pagination
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'All');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedBudget, setSelectedBudget] = useState('all');
  const [selectedContinent, setSelectedContinent] = useState('All');
  const [selectedCountry, setSelectedCountry] = useState('All');
  const [selectedState, setSelectedState] = useState('All');
  const [page, setPage] = useState(1);

  // Autocomplete dropdown state
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [acLoading, setAcLoading] = useState(false);
  const [catalogSuggestions, setCatalogSuggestions] = useState<CatalogMatchSuggestion[]>([]);
  const [externalSuggestions, setExternalSuggestions] = useState<ExternalPlaceSuggestion[]>([]);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Dynamic Google Places discovery state
  const [placesQuery, setPlacesQuery] = useState('');
  const [placesAttractionsOnly, setPlacesAttractionsOnly] = useState(true);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesAvailable, setPlacesAvailable] = useState<boolean | null>(null);
  const [placesNotice, setPlacesNotice] = useState<string | null>(null);
  const [externalPlaces, setExternalPlaces] = useState<ExternalPlaceResult[]>([]);
  const [selectedExternalDetail, setSelectedExternalDetail] = useState<ExternalPlaceDetails | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

  // Interactive 3D Globe Explorer state (lazy loaded)
  const [showGlobe, setShowGlobe] = useState(true);
  const [globeDestinations, setGlobeDestinations] = useState<Destination[]>([]);

  useEffect(() => {
    setQuery(initialQuery);
    setDebouncedQuery(initialQuery);
    setPage(1);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'All');
    setSelectedType('all');
    setPage(1);
  }, [initialCategory]);

  // Debounce keyword input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Load hierarchical taxonomy & global destinations for 3D globe once
  useEffect(() => {
    let active = true;
    apiGet<DestinationsTaxonomy>('/api/destinations/taxonomy')
      .then((res) => {
        if (active) setTaxonomy(res);
      })
      .catch(() => {
        // Non-blocking; dropdowns fall back gracefully
      });
    apiGet<{ destinations: Destination[] }>('/api/destinations?limit=42&page=1')
      .then((res) => {
        if (active) setGlobeDestinations(res.destinations || []);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  // Close autocomplete on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setShowAutocomplete(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Autocomplete API query
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setCatalogSuggestions([]);
      setExternalSuggestions([]);
      return;
    }

    let active = true;
    setAcLoading(true);
    const timer = window.setTimeout(() => {
      apiGet<{
        catalogMatches: CatalogMatchSuggestion[];
        external: { available: boolean; suggestions: ExternalPlaceSuggestion[] };
      }>(`/api/places/autocomplete?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (!active) return;
          setCatalogSuggestions(res.catalogMatches || []);
          setExternalSuggestions(res.external?.suggestions || []);
        })
        .catch(() => {
          if (active) {
            setCatalogSuggestions([]);
            setExternalSuggestions([]);
          }
        })
        .finally(() => {
          if (active) setAcLoading(false);
        });
    }, 240);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  // Fetch paginated catalog destinations
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '18');
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (selectedContinent !== 'All') params.set('continent', selectedContinent);
    if (selectedCountry !== 'All') params.set('country', selectedCountry);
    if (selectedState !== 'All') params.set('state', selectedState);
    if (selectedBudget !== 'all') params.set('budget', selectedBudget);
    if (selectedType !== 'all') params.set('type', selectedType);
    else if (selectedCategory !== 'All') params.set('category', selectedCategory);

    apiGet<{ destinations: Destination[]; pagination: DestinationPagination }>(
      `/api/destinations?${params.toString()}`
    )
      .then((res) => {
        if (!active) return;
        setDestinations(res.destinations);
        setPagination(res.pagination);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load destinations.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    debouncedQuery,
    selectedContinent,
    selectedCountry,
    selectedState,
    selectedBudget,
    selectedCategory,
    selectedType,
    page,
  ]);

  useEffect(() => {
    if (!user) {
      setSavedPlaces([]);
      return;
    }
    apiGet<{ savedPlaces: SavedPlace[] }>('/api/saved-places', true)
      .then((res) => setSavedPlaces(res.savedPlaces))
      .catch(() => setSavedPlaces([]));
  }, [user]);

  const filteredCountries = useMemo(() => {
    const all = taxonomy?.countries ?? [];
    if (selectedContinent === 'All') return all;
    return all.filter((c) => c.continent.toLowerCase() === selectedContinent.toLowerCase());
  }, [taxonomy, selectedContinent]);

  const handleContinentChange = (nextContinent: string) => {
    setSelectedContinent(nextContinent);
    if (nextContinent !== 'All') {
      const stillValid = (taxonomy?.countries ?? []).some(
        (c) =>
          c.name.toLowerCase() === selectedCountry.toLowerCase() &&
          c.continent.toLowerCase() === nextContinent.toLowerCase()
      );
      if (!stillValid) {
        setSelectedCountry('All');
        setSelectedState('All');
      }
    }
    setPage(1);
  };

  const handleCountryChange = (nextCountry: string) => {
    setSelectedCountry(nextCountry);
    if (nextCountry.toLowerCase() !== 'india') {
      setSelectedState('All');
    } else {
      setSelectedContinent('Asia');
    }
    setPage(1);
  };

  const handleExploreIndiaByState = () => {
    setSelectedContinent('Asia');
    setSelectedCountry('India');
    setSelectedState('All');
    setSelectedCategory('All');
    setSelectedType('all');
    setPage(1);
  };

  const handleResetFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setSelectedCategory('All');
    setSelectedType('all');
    setSelectedBudget('all');
    setSelectedContinent('All');
    setSelectedCountry('All');
    setSelectedState('All');
    setPage(1);
  };

  const handleToggleSave = async (dest: Destination) => {
    if (!user) {
      onRequireAuth();
      return;
    }

    const existing = savedPlaces.find(
      (p) => p.placeType === 'destination' && (p.destinationId === dest.id || p.placeName === dest.name)
    );

    try {
      if (existing) {
        await apiDelete(`/api/saved-places/${existing.id}`);
        setSavedPlaces((prev) => prev.filter((p) => p.id !== existing.id));
        setFeedback(`Removed ${dest.name} from Saved Places.`);
      } else {
        const res = await apiPost<{ savedPlace: SavedPlace }>('/api/saved-places', {
          placeType: 'destination',
          destinationId: dest.id,
          placeName: dest.name,
          countryOrCity: dest.stateOrProvince
            ? `${dest.stateOrProvince}, ${dest.country}`
            : `${dest.country} · ${dest.region}`,
          imageUrl: dest.imageUrl,
          notes: dest.tagline,
        });
        setSavedPlaces((prev) => [res.savedPlace, ...prev]);
        setFeedback(`Saved ${dest.name} to your favourites.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update saved places.');
    }
  };

  const runLivePlacesSearch = async (searchText: string, attractionsMode = placesAttractionsOnly) => {
    const clean = searchText.trim();
    if (clean.length < 2) return;
    setPlacesQuery(clean);
    setPlacesLoading(true);
    setPlacesNotice(null);
    setSelectedExternalDetail(null);

    try {
      const res = await apiGet<{
        external: {
          available: boolean;
          reason?: string;
          places: ExternalPlaceResult[];
        };
      }>(
        `/api/places/search?q=${encodeURIComponent(clean)}&attractionsOnly=${attractionsMode ? 'true' : 'false'}&limit=9`
      );

      setPlacesAvailable(res.external.available);
      if (!res.external.available) {
        setPlacesNotice(
          res.external.reason ||
            'Live Google Places search is currently unavailable for the configured API key.'
        );
        setExternalPlaces([]);
      } else {
        setExternalPlaces(res.external.places);
        if (res.external.places.length === 0) {
          setPlacesNotice(`No external Google Maps places matched "${clean}".`);
        }
      }
    } catch (err: unknown) {
      setPlacesAvailable(false);
      setPlacesNotice(err instanceof Error ? err.message : 'Unable to query Google Places right now.');
    } finally {
      setPlacesLoading(false);
    }
  };

  const openExternalPlaceDetail = async (placeId: string) => {
    setDetailLoadingId(placeId);
    try {
      const res = await apiGet<{
        available: boolean;
        reason?: string;
        place: ExternalPlaceDetails | null;
      }>(`/api/places/${encodeURIComponent(placeId)}`);

      if (res.place) {
        setSelectedExternalDetail(res.place);
      } else {
        setPlacesNotice(res.reason || 'Detailed Google Place information is unavailable.');
      }
    } catch (err: unknown) {
      setPlacesNotice(err instanceof Error ? err.message : 'Failed to load place details.');
    } finally {
      setDetailLoadingId(null);
    }
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isIndiaMode = selectedCountry.toLowerCase() === 'india';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#2563EB]">
            Global &amp; India Destination Discovery
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
            Explore Destinations
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-3xl">
            Browse{' '}
            <span className="font-semibold text-[#0F172A]">
              {taxonomy ? `${taxonomy.totalDestinations}+` : '250+'}
            </span>{' '}
            curated destinations across all 6 continents, every UN-recognized country, and all 28
            Indian states &amp; 8 union territories — plus live Google Maps Place search.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setShowGlobe((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap ${
              showGlobe
                ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1]'
                : 'bg-white border-[#BAE6FD] text-[#0F172A] hover:bg-[#F0F9FF]'
            }`}
          >
            <Compass className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span>{showGlobe ? 'Hide 3D Globe' : 'Show 3D Globe'}</span>
          </button>

          <button
            type="button"
            onClick={handleExploreIndiaByState}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap ${
              isIndiaMode
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1] hover:bg-[#E0F2FE]'
            }`}
          >
            <Globe2 className="h-4 w-4" aria-hidden="true" />
            <span>Explore India by State / UT (36)</span>
          </button>
        </div>
      </div>

      {/* Lazy-Loaded Interactive 3D Travel Globe */}
      {showGlobe && (globeDestinations.length > 0 || destinations.length > 0) && (
        <Suspense
          fallback={
            <div className="sky-card rounded-3xl border border-[#BAE6FD] h-[420px] flex flex-col items-center justify-center gap-3 bg-[#F8FAFC]">
              <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" aria-hidden="true" />
              <p className="text-xs font-medium text-slate-600">
                Loading interactive 3D travel globe...
              </p>
            </div>
          }
        >
          <TravelGlobe3D
            destinations={
              destinations.length > 0 && (debouncedQuery || selectedCountry !== 'All' || selectedContinent !== 'All')
                ? destinations
                : globeDestinations
            }
            onOpenDestination={onOpenDestination}
            onPlanDestination={onPlanDestination}
          />
        </Suspense>
      )}

      {/* Search & Hierarchical Filter Panel */}
      <div className="sky-card rounded-2xl border border-[#E0F2FE] p-5 space-y-5">
        {/* Search Input with Autocomplete */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div ref={searchBoxRef} className="lg:col-span-5 relative">
            <div className="relative flex items-center">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onFocus={() => setShowAutocomplete(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowAutocomplete(true);
                }}
                placeholder="Search Tirupati, Hampi, Kyoto, Rajasthan, Peru..."
                aria-label="Search country, state, city, or attraction"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setDebouncedQuery('');
                    setShowAutocomplete(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {showAutocomplete && query.trim().length >= 2 && (
              <div className="absolute z-30 left-0 right-0 mt-1.5 rounded-2xl bg-white border border-[#BAE6FD] shadow-xl overflow-hidden max-h-96 overflow-y-auto">
                {acLoading && (
                  <div className="px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                    <span>Searching catalog &amp; Google Maps suggestions...</span>
                  </div>
                )}

                {catalogSuggestions.length > 0 && (
                  <div className="border-b border-slate-100">
                    <p className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#2563EB] bg-[#F8FAFC]">
                      Curated TravelMind Catalog
                    </p>
                    {catalogSuggestions.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setShowAutocomplete(false);
                          onOpenDestination(item.slug);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0F9FF] flex items-center justify-between gap-2 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#0F172A]">{item.name}</p>
                          <p className="text-xs text-slate-500">
                            {item.stateOrProvince ? `${item.stateOrProvince}, ` : ''}
                            {item.country} · {item.continent}
                          </p>
                        </div>
                        <span className="text-[11px] font-medium text-[#2563EB] shrink-0">
                          Open Guide
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {externalSuggestions.length > 0 && (
                  <div>
                    <p className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-600 bg-[#F8FAFC] flex items-center justify-between">
                      <span>Google Maps Place Suggestions (External)</span>
                      <span className="text-[10px] font-normal text-slate-400">Powered by Google</span>
                    </p>
                    {externalSuggestions.map((s) => (
                      <button
                        key={s.placeId}
                        type="button"
                        onClick={() => {
                          setShowAutocomplete(false);
                          setQuery(s.name);
                          setDebouncedQuery(s.name);
                          runLivePlacesSearch(s.fullText, false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0F9FF] flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A] truncate">{s.name}</p>
                          {s.secondaryText && (
                            <p className="text-xs text-slate-500 truncate">{s.secondaryText}</p>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">Discover Places</span>
                      </button>
                    ))}
                  </div>
                )}

                {!acLoading && catalogSuggestions.length === 0 && externalSuggestions.length === 0 && (
                  <div className="px-4 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                    <span>Press Enter or search live places for &ldquo;{query.trim()}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAutocomplete(false);
                        runLivePlacesSearch(query.trim(), false);
                      }}
                      className="font-semibold text-[#2563EB] hover:underline shrink-0"
                    >
                      Search Google Places
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Continent */}
          <div className="lg:col-span-2">
            <select
              value={selectedContinent}
              onChange={(e) => handleContinentChange(e.target.value)}
              aria-label="Filter by continent"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="All">All Continents</option>
              {(taxonomy?.continents ?? [
                { name: 'Asia', count: 0 },
                { name: 'Europe', count: 0 },
                { name: 'North America', count: 0 },
                { name: 'South America', count: 0 },
                { name: 'Africa', count: 0 },
                { name: 'Oceania', count: 0 },
              ]).map((cont) => (
                <option key={cont.name} value={cont.name}>
                  {cont.count > 0 ? `${cont.name} (${cont.count})` : cont.name}
                </option>
              ))}
            </select>
          </div>

          {/* Country */}
          <div className="lg:col-span-3">
            <select
              value={selectedCountry}
              onChange={(e) => handleCountryChange(e.target.value)}
              aria-label="Filter by country"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="All">
                All Countries ({filteredCountries.length || '190+'})
              </option>
              {filteredCountries.map((c) => (
                <option key={`${c.continent}-${c.name}`} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>
          </div>

          {/* Budget */}
          <div className="lg:col-span-2">
            <select
              value={selectedBudget}
              onChange={(e) => {
                setSelectedBudget(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by budget tier"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="all">All Budgets</option>
              <option value="budget">
                Budget (&lt;{formatUsdEstimateInCurrency(125, preferences.preferredCurrency, fxRates).formatted}/d)
              </option>
              <option value="moderate">
                Moderate ({formatUsdEstimateInCurrency(125, preferences.preferredCurrency, fxRates).formatted}–{formatUsdEstimateInCurrency(220, preferences.preferredCurrency, fxRates).formatted}/d)
              </option>
              <option value="luxury">
                Luxury ({formatUsdEstimateInCurrency(220, preferences.preferredCurrency, fxRates).formatted}+/d)
              </option>
            </select>
          </div>
        </div>

        {/* India State & Union Territory Hierarchical Selector */}
        {isIndiaMode && (
          <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#0369A1] uppercase tracking-wide">
                India Regional Explorer · 28 States &amp; 8 Union Territories
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Select any Indian state or union territory to discover pilgrimage centres, hill
                stations, heritage cities, beaches, and waterfalls.
              </p>
            </div>
            <div className="sm:w-72 shrink-0">
              <select
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter India by State or Union Territory"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#7DD3FC] text-sm font-medium text-[#0F172A] bg-white focus:outline-none focus:border-[#2563EB]"
              >
                <option value="All">
                  All States &amp; UTs ({taxonomy?.indiaStatesAndUts.length ?? 36})
                </option>
                {(taxonomy?.indiaStatesAndUts ?? []).map((st) => (
                  <option key={st.name} value={st.name}>
                    {st.name} ({st.count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Quick Discovery Categories */}
        <div className="flex items-center gap-2 flex-wrap">
          <SlidersHorizontal className="h-4 w-4 text-[#2563EB] mr-1 shrink-0" aria-hidden="true" />
          {DISCOVERY_FILTERS.map((item) => {
            const isType = 'isType' in item && item.isType;
            const active = isType
              ? selectedType === item.id
              : selectedType === 'all' && selectedCategory.toLowerCase() === item.id.toLowerCase();

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isType) {
                    setSelectedType(item.id);
                    setSelectedCategory('All');
                  } else {
                    setSelectedType('all');
                    setSelectedCategory(item.id);
                  }
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F0F9FF] text-[#0F172A] hover:bg-[#E0F2FE]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Hierarchy Summary & Reset */}
      <div
        ref={resultsTopRef}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-[#0F172A]">
            {loading ? 'Loading destinations...' : `${pagination.total} destinations found`}
          </span>
          {selectedContinent !== 'All' && <span>· {selectedContinent}</span>}
          {selectedCountry !== 'All' && <span>› {selectedCountry}</span>}
          {selectedState !== 'All' && <span>› {selectedState}</span>}
          {selectedType !== 'all' && <span>· Type: {selectedType}</span>}
          {selectedCategory !== 'All' && <span>· {selectedCategory}</span>}
        </div>

        {(query ||
          selectedContinent !== 'All' ||
          selectedCountry !== 'All' ||
          selectedState !== 'All' ||
          selectedBudget !== 'all' ||
          selectedCategory !== 'All' ||
          selectedType !== 'all') && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-[#2563EB] hover:underline self-start sm:self-auto"
          >
            Reset all filters
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 text-sm text-[#0369A1] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Catalog Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="rounded-2xl border border-[#E0F2FE] overflow-hidden animate-pulse">
              <div className="h-52 bg-[#E0F2FE]" />
              <div className="p-5 space-y-3">
                <div className="h-3.5 w-1/2 bg-slate-100 rounded" />
                <div className="h-5 w-2/3 bg-slate-100 rounded" />
                <div className="h-10 w-full bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : destinations.length === 0 ? (
        <div className="sky-card rounded-2xl border border-[#E0F2FE] p-10 text-center space-y-4">
          <Compass className="h-8 w-8 text-[#38BDF8] mx-auto" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            No matching curated destinations
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Reset one of your active filters, search live Google Maps Places for any specific town or
            landmark, or generate an AI trip plan directly.
          </p>
          <div className="pt-1 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 rounded-xl bg-[#F0F9FF] text-[#2563EB] text-sm font-semibold"
            >
              Reset Filters
            </button>
            {query.trim().length >= 2 && (
              <button
                type="button"
                onClick={() => runLivePlacesSearch(query.trim(), false)}
                className="px-4 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-sm font-semibold"
              >
                Search Live Google Places for &ldquo;{query.trim()}&rdquo;
              </button>
            )}
            <button
              type="button"
              onClick={() => onPlanDestination(query || 'Tirupati, India')}
              className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
            >
              Plan Custom Destination
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {destinations.map((dest) => {
              const isSaved = savedPlaces.some(
                (p) => p.placeType === 'destination' && (p.destinationId === dest.id || p.placeName === dest.name)
              );
              const locationLine = dest.stateOrProvince
                ? `${dest.stateOrProvince}, ${dest.country}`
                : `${dest.country} · ${dest.continent || dest.region}`;

              return (
                <article
                  key={dest.id}
                  className="sky-card-hover rounded-2xl border border-[#E0F2FE] overflow-hidden flex flex-col"
                >
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenDestination(dest.slug)}
                      className="w-full text-left block group"
                    >
                      <DestinationVisual
                        imageUrl={dest.imageUrl}
                        name={dest.name}
                        country={dest.country}
                        latitude={dest.latitude}
                        longitude={dest.longitude}
                        className="h-52 w-full"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSave(dest)}
                      aria-label={isSaved ? `Remove ${dest.name} from saved` : `Save ${dest.name}`}
                      className="absolute top-3 right-3 h-9 w-9 rounded-xl bg-white/95 text-[#0F172A] hover:bg-[#E0F2FE] shadow-sm flex items-center justify-center transition-colors"
                    >
                      {isSaved ? (
                        <BookmarkCheck className="h-4 w-4 text-[#2563EB]" />
                      ) : (
                        <Bookmark className="h-4 w-4 text-slate-600" />
                      )}
                    </button>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500 truncate">
                        {locationLine} ·{' '}
                        <span className="font-mono-num text-[#2563EB] font-medium">
                          ~{formatUsdEstimateInCurrency(dest.avgDailyCostUsd, preferences.preferredCurrency, fxRates).formatted}/day est.
                        </span>
                      </p>
                      <h2 className="font-display text-lg font-bold text-[#0F172A]">
                        <button
                          type="button"
                          onClick={() => onOpenDestination(dest.slug)}
                          className="hover:text-[#2563EB] text-left"
                        >
                          {dest.name}
                        </button>
                      </h2>
                      <p className="text-sm text-slate-600 line-clamp-2">{dest.tagline}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {dest.continent} · {dest.categories.slice(0, 3).join(' · ')}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDestination(dest.slug)}
                        className="text-xs font-semibold text-[#0F172A] hover:text-[#2563EB]"
                      >
                        View Guide &amp; Map
                      </button>
                      <button
                        type="button"
                        onClick={() => onPlanDestination(`${dest.name}, ${dest.country}`)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] hover:bg-[#38BDF8] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        Plan Trip
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#E0F2FE]">
              <p className="text-xs text-slate-600">
                Showing page <span className="font-semibold text-[#0F172A]">{pagination.page}</span> of{' '}
                <span className="font-semibold text-[#0F172A]">{pagination.totalPages}</span> (
                {pagination.total} total destinations)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-[#F0F9FF] disabled:opacity-45 disabled:pointer-events-none"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={!pagination.hasMore}
                  onClick={() => handlePageChange(page + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-45 disabled:pointer-events-none"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Dynamic Place Discovery via Google Places API */}
      <section className="sky-card rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF]/70 to-white p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wide text-[#2563EB]">
              Dynamic Place Discovery · Google Maps Places
            </p>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Discover Additional Attractions &amp; Local Landmarks
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Search live places worldwide using Google Places. External places are clearly marked
              as unverified external results separate from our curated TravelMind destination guides.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={placesAttractionsOnly}
              onChange={(e) => setPlacesAttractionsOnly(e.target.checked)}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#38BDF8]"
            />
            <span>Focus on tourist attractions &amp; landmarks</span>
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runLivePlacesSearch(placesQuery, placesAttractionsOnly);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1 flex items-center">
            <MapPin className="h-4 w-4 text-[#2563EB] absolute left-3.5" aria-hidden="true" />
            <input
              type="text"
              value={placesQuery}
              onChange={(e) => setPlacesQuery(e.target.value)}
              placeholder="Search live places (e.g., Lepakshi Temple, Ooty Botanical Garden, Kyoto temples)..."
              aria-label="Search live Google Maps places"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={placesLoading || placesQuery.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {placesLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                <span>Search Places</span>
              </>
            )}
          </button>
        </form>

        {placesNotice && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900">
            {placesNotice}
          </div>
        )}

        {placesAvailable && externalPlaces.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {externalPlaces.length} unverified external place results for &ldquo;
                {placesQuery}&rdquo;
              </span>
              <span className="font-medium text-slate-600">Powered by Google Maps Places</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {externalPlaces.map((place) => (
                <div
                  key={place.placeId}
                  className="rounded-2xl bg-white border border-[#E0F2FE] p-4 flex flex-col justify-between space-y-3 shadow-sm"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                        Unverified External Place
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-medium ${
                          place.touristRelevance === 'likely_attraction'
                            ? 'bg-[#E0F2FE] text-[#0369A1]'
                            : 'bg-slate-50 text-slate-500'
                        }`}
                      >
                        {place.touristRelevance === 'likely_attraction'
                          ? place.primaryTypeLabel || 'Likely Tourist Attraction'
                          : place.primaryTypeLabel || 'General Place'}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-[#0F172A]">{place.name}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{place.formattedAddress}</p>

                    {place.rating !== null && (
                      <p className="text-xs text-slate-600 flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />
                        <span className="font-semibold text-[#0F172A]">{place.rating.toFixed(1)}</span>
                        {place.userRatingCount !== null && (
                          <span className="text-slate-400">
                            ({place.userRatingCount.toLocaleString()} reviews)
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openExternalPlaceDetail(place.placeId)}
                        disabled={detailLoadingId === place.placeId}
                        className="font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                      >
                        {detailLoadingId === place.placeId ? 'Loading...' : 'Quick Info'}
                      </button>
                      {onOpenExternalPlace && (
                        <button
                          type="button"
                          onClick={() => onOpenExternalPlace(place.placeId)}
                          className="font-semibold text-[#0369A1] hover:underline"
                        >
                          Full Guide
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {isSafeExternalHttpUrl(place.googleMapsUri) && (
                        <a
                          href={place.googleMapsUri!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-600 hover:text-[#0F172A] inline-flex items-center gap-1"
                        >
                          <span>Maps</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onPlanDestination(`${place.name}, ${place.formattedAddress}`)}
                        className="px-2.5 py-1 rounded-lg bg-[#E0F2FE] text-[#0369A1] font-semibold hover:bg-[#38BDF8] hover:text-white"
                      >
                        Plan
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Selected External Place Detail Card */}
        {selectedExternalDetail && (
          <div className="rounded-2xl bg-white border-2 border-[#38BDF8] p-5 space-y-3 shadow-md">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#2563EB]">
                  External Google Place Details · {selectedExternalDetail.attribution}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  {selectedExternalDetail.name}
                </h3>
                <p className="text-xs text-slate-600">{selectedExternalDetail.formattedAddress}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExternalDetail(null)}
                aria-label="Close place details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedExternalDetail.editorialSummary && (
              <p className="text-sm text-slate-700">{selectedExternalDetail.editorialSummary}</p>
            )}

            <div className="flex flex-wrap gap-3 text-xs text-slate-600">
              {selectedExternalDetail.openNow !== null && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                  {selectedExternalDetail.openNow ? 'Open now' : 'Currently closed'}
                </span>
              )}
              {selectedExternalDetail.latitude !== null && selectedExternalDetail.longitude !== null && (
                <span className="font-mono-num">
                  Coordinates: {selectedExternalDetail.latitude.toFixed(4)},{' '}
                  {selectedExternalDetail.longitude.toFixed(4)}
                </span>
              )}
            </div>

            {selectedExternalDetail.weekdayDescriptions.length > 0 && (
              <details className="text-xs text-slate-600">
                <summary className="cursor-pointer font-semibold text-[#0F172A]">
                  Opening Hours
                </summary>
                <ul className="mt-1.5 space-y-0.5 pl-2">
                  {selectedExternalDetail.weekdayDescriptions.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </details>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
              {onOpenExternalPlace && (
                <button
                  type="button"
                  onClick={() => onOpenExternalPlace(selectedExternalDetail.placeId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] font-semibold hover:bg-[#BAE6FD]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Open Full Guide, Map &amp; Weather</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onPlanDestination(
                    `${selectedExternalDetail.name}, ${selectedExternalDetail.formattedAddress}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Plan Trip Around This Place</span>
              </button>
              {isSafeExternalHttpUrl(selectedExternalDetail.googleMapsUri) && (
                <a
                  href={selectedExternalDetail.googleMapsUri!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#F0F9FF] text-[#0369A1] font-semibold"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {isSafeExternalHttpUrl(selectedExternalDetail.websiteUri) && (
                <a
                  href={selectedExternalDetail.websiteUri!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-600 hover:text-[#2563EB] underline"
                >
                  Official Website
                </a>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
