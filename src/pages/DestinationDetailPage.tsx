import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../services/api.ts';
import type {
  Attraction,
  Destination,
  ExternalPlaceDetails,
  ExternalPlaceResult,
  SavedPlace,
  WeatherData,
} from '../types/travel.ts';
import { DestinationVisual } from '../components/DestinationVisual.tsx';
import { DestinationMap, type MapMarkerPoint } from '../components/DestinationMap.tsx';
import { WeatherWidget } from '../components/WeatherWidget.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import { formatUsdEstimateInCurrency } from '../utils/currency.ts';
import { isSafeExternalHttpUrl } from '../utils/urlValidation.ts';

interface DestinationDetailPageProps {
  slug: string;
  placeId?: string | null;
  onBack: () => void;
  onOpenExternalPlace?: (placeId: string) => void;
  onPlanDestination: (destinationName: string, dest?: Destination) => void;
  onRequireAuth: () => void;
}

export const DestinationDetailPage: React.FC<DestinationDetailPageProps> = ({
  slug,
  placeId = null,
  onBack,
  onOpenExternalPlace,
  onPlanDestination,
  onRequireAuth,
}) => {
  const { user } = useAuth();
  const { preferences, fxRates } = usePreferences();
  const [destination, setDestination] = useState<Destination | null>(null);
  const [externalPlacePage, setExternalPlacePage] = useState<ExternalPlaceDetails | null>(null);
  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savingPlaceKey, setSavingPlaceKey] = useState<string | null>(null);

  // Dynamic Google Places nearby discovery state
  const [nearbyExternal, setNearbyExternal] = useState<ExternalPlaceResult[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyAvailable, setNearbyAvailable] = useState<boolean | null>(null);
  const [nearbyNotice, setNearbyNotice] = useState<string | null>(null);
  const [nearbyAttractionsOnly, setNearbyAttractionsOnly] = useState(true);
  const [selectedPlaceDetail, setSelectedPlaceDetail] = useState<ExternalPlaceDetails | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setDestination(null);
    setExternalPlacePage(null);
    setAttractions([]);
    setWeather(null);
    setNearbyExternal([]);
    setNearbyNotice(null);
    setNearbyAvailable(null);
    setSelectedPlaceDetail(null);

    if (placeId) {
      apiGet<{ available: boolean; reason?: string; place: ExternalPlaceDetails | null }>(
        `/api/places/${encodeURIComponent(placeId)}`
      )
        .then(async (res) => {
          if (!active) return;
          if (!res.place) {
            setError(res.reason || 'External place details are currently unavailable.');
            return;
          }
          setExternalPlacePage(res.place);
          if (typeof res.place.latitude === 'number' && typeof res.place.longitude === 'number') {
            try {
              const w = await apiGet<{ weather: WeatherData }>(
                `/api/weather?lat=${res.place.latitude}&lng=${res.place.longitude}`
              );
              if (active) setWeather(w.weather);
            } catch {
              if (active) setWeather(null);
            }
          }
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : 'Unable to load place.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }

    apiGet<{ destination: Destination; attractions: Attraction[]; weather: WeatherData }>(
      `/api/destinations/${encodeURIComponent(slug)}`
    )
      .then((res) => {
        if (!active) return;
        setDestination(res.destination);
        setAttractions(res.attractions);
        setWeather(res.weather);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load destination.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, placeId]);

  // Fetch nearby dynamic attractions from Google Places API once destination loads
  useEffect(() => {
    if (!destination) return;
    let active = true;
    setNearbyLoading(true);
    setNearbyNotice(null);

    const searchQuery = [destination.name, destination.stateOrProvince, destination.country]
      .filter(Boolean)
      .join(' ');

    apiGet<{
      external: {
        available: boolean;
        reason?: string;
        places: ExternalPlaceResult[];
      };
    }>(
      `/api/places/search?q=${encodeURIComponent(searchQuery)}&lat=${destination.latitude}&lng=${destination.longitude}&attractionsOnly=${nearbyAttractionsOnly ? 'true' : 'false'}&limit=8`
    )
      .then((res) => {
        if (!active) return;
        setNearbyAvailable(res.external.available);
        if (!res.external.available) {
          setNearbyNotice(
            res.external.reason ||
              'Live Google Places discovery is unavailable with the current API key configuration.'
          );
          setNearbyExternal([]);
        } else {
          setNearbyExternal(res.external.places || []);
        }
      })
      .catch(() => {
        if (active) {
          setNearbyAvailable(false);
          setNearbyNotice('Could not load additional live places from Google Maps right now.');
        }
      })
      .finally(() => {
        if (active) setNearbyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [destination, nearbyAttractionsOnly]);

  useEffect(() => {
    if (!user) {
      setSavedPlaces([]);
      return;
    }
    apiGet<{ savedPlaces: SavedPlace[] }>('/api/saved-places', true)
      .then((res) => setSavedPlaces(res.savedPlaces))
      .catch(() => setSavedPlaces([]));
  }, [user]);

  const mapMarkers = useMemo<MapMarkerPoint[]>(() => {
    const curated: MapMarkerPoint[] = attractions.map((a) => ({
      id: `curated-${a.id}`,
      name: a.name,
      lat: a.latitude,
      lng: a.longitude,
      subtitle: `${a.category} · ${a.recommendedDuration}`,
    }));

    const external: MapMarkerPoint[] = nearbyExternal
      .filter((p) => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .slice(0, 6)
      .map((p) => ({
        id: `ext-${p.placeId}`,
        name: p.name,
        lat: p.latitude!,
        lng: p.longitude!,
        subtitle: `${p.primaryTypeLabel || 'External Google Place'} · Unverified`,
      }));

    return [...curated, ...external];
  }, [attractions, nearbyExternal]);

  const toggleSaveDestination = async () => {
    if (!destination) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    const key = `dest-${destination.id}`;
    if (savingPlaceKey === key) return;
    setSavingPlaceKey(key);

    const existing = savedPlaces.find(
      (p) => p.placeType === 'destination' && p.destinationId === destination.id
    );
    try {
      if (existing) {
        await apiDelete(`/api/saved-places/${existing.id}`);
        setSavedPlaces((prev) => prev.filter((p) => p.id !== existing.id));
        setFeedback(`Removed ${destination.name} from Saved Places.`);
      } else {
        const res = await apiPost<{ savedPlace: SavedPlace }>('/api/saved-places', {
          placeType: 'destination',
          destinationId: destination.id,
          placeName: destination.name,
          countryOrCity: destination.stateOrProvince
            ? `${destination.stateOrProvince}, ${destination.country}`
            : `${destination.country} · ${destination.region}`,
          imageUrl: destination.imageUrl,
          notes: destination.tagline,
        });
        setSavedPlaces((prev) => [res.savedPlace, ...prev]);
        setFeedback(`Saved ${destination.name} to your Saved Places.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save destination.');
    } finally {
      setSavingPlaceKey(null);
    }
  };

  const toggleSaveAttraction = async (attr: Attraction) => {
    if (!destination) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    const key = `attr-${attr.id}`;
    if (savingPlaceKey === key) return;
    setSavingPlaceKey(key);

    const existing = savedPlaces.find(
      (p) => p.placeType === 'attraction' && p.attractionId === attr.id
    );
    try {
      if (existing) {
        await apiDelete(`/api/saved-places/${existing.id}`);
        setSavedPlaces((prev) => prev.filter((p) => p.id !== existing.id));
        setFeedback(`Removed ${attr.name} from Saved Places.`);
      } else {
        const res = await apiPost<{ savedPlace: SavedPlace }>('/api/saved-places', {
          placeType: 'attraction',
          destinationId: destination.id,
          attractionId: attr.id,
          placeName: attr.name,
          countryOrCity: `${destination.name}, ${destination.country}`,
          imageUrl: destination.imageUrl,
          notes: attr.description,
        });
        setSavedPlaces((prev) => [res.savedPlace, ...prev]);
        setFeedback(`Saved attraction "${attr.name}" to your favourites.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save attraction.');
    } finally {
      setSavingPlaceKey(null);
    }
  };

  const handleOpenExternalDetails = async (placeId: string) => {
    setDetailLoadingId(placeId);
    try {
      const res = await apiGet<{
        available: boolean;
        reason?: string;
        place: ExternalPlaceDetails | null;
      }>(`/api/places/${encodeURIComponent(placeId)}`);
      if (res.place) {
        setSelectedPlaceDetail(res.place);
      } else {
        setNearbyNotice(res.reason || 'Detailed place info unavailable.');
      }
    } catch {
      setNearbyNotice('Unable to fetch detailed place info right now.');
    } finally {
      setDetailLoadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-slate-100 rounded" />
        <div className="h-80 w-full bg-[#E0F2FE] rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-64 bg-slate-100 rounded-2xl" />
          <div className="h-64 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (externalPlacePage) {
    const isExtSaved = savedPlaces.some(
      (p) => p.placeType === 'attraction' && p.placeName === externalPlacePage.name
    );

    const handleToggleSaveExternal = async () => {
      if (!user) {
        onRequireAuth();
        return;
      }
      const key = `ext-${externalPlacePage.placeId}`;
      if (savingPlaceKey === key) return;
      setSavingPlaceKey(key);
      const existing = savedPlaces.find(
        (p) => p.placeType === 'attraction' && p.placeName === externalPlacePage.name
      );
      try {
        if (existing) {
          await apiDelete(`/api/saved-places/${existing.id}`);
          setSavedPlaces((prev) => prev.filter((p) => p.id !== existing.id));
          setFeedback(`Removed ${externalPlacePage.name} from Saved Places.`);
        } else {
          const res = await apiPost<{ savedPlace: SavedPlace }>('/api/saved-places', {
            placeType: 'attraction',
            placeName: externalPlacePage.name,
            countryOrCity: externalPlacePage.formattedAddress || 'Google Maps Place',
            notes:
              externalPlacePage.editorialSummary ||
              externalPlacePage.primaryTypeLabel ||
              'External Google Place',
          });
          setSavedPlaces((prev) => [res.savedPlace, ...prev]);
          setFeedback(`Saved ${externalPlacePage.name} to your Saved Places.`);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to save place.');
      } finally {
        setSavingPlaceKey(null);
      }
    };

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Explore Destinations</span>
        </button>

        {feedback && (
          <div role="status" className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 text-sm text-[#0369A1] flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="sky-card rounded-3xl border border-[#BAE6FD] p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                  External Google Place · Unverified External Data
                </span>
                {externalPlacePage.primaryTypeLabel && (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0369A1] font-semibold">
                    {externalPlacePage.primaryTypeLabel}
                  </span>
                )}
              </div>
              <h1 className="font-display text-3xl font-bold text-[#0F172A]">
                {externalPlacePage.name}
              </h1>
              <p className="text-sm text-slate-600 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#2563EB] shrink-0" aria-hidden="true" />
                <span>{externalPlacePage.formattedAddress}</span>
              </p>
              {externalPlacePage.editorialSummary && (
                <p className="text-sm text-slate-700 leading-relaxed pt-1">
                  {externalPlacePage.editorialSummary}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                {externalPlacePage.rating !== null && (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />
                    <strong className="text-[#0F172A]">{externalPlacePage.rating.toFixed(1)}</strong>
                    {externalPlacePage.userRatingCount !== null && (
                      <span>({externalPlacePage.userRatingCount.toLocaleString()} reviews)</span>
                    )}
                  </span>
                )}
                {externalPlacePage.openNow !== null && (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                    {externalPlacePage.openNow ? 'Open now' : 'Currently closed'}
                  </span>
                )}
                {externalPlacePage.phoneNumber && (
                  <span className="font-mono-num">{externalPlacePage.phoneNumber}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onPlanDestination(
                    `${externalPlacePage.name}, ${externalPlacePage.formattedAddress}`
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Plan Trip Here</span>
              </button>
              <button
                type="button"
                disabled={savingPlaceKey === `ext-${externalPlacePage.placeId}`}
                onClick={handleToggleSaveExternal}
                className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-sm font-semibold disabled:opacity-60 ${
                  isExtSaved
                    ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1]'
                    : 'bg-white border-slate-200 text-[#0F172A] hover:bg-[#F0F9FF]'
                }`}
              >
                {isExtSaved ? (
                  <BookmarkCheck className="h-4 w-4 text-[#2563EB]" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                <span>{isExtSaved ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-slate-100 text-xs">
            {isSafeExternalHttpUrl(externalPlacePage.googleMapsUri) && (
              <a
                href={externalPlacePage.googleMapsUri!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {isSafeExternalHttpUrl(externalPlacePage.websiteUri) && (
              <a
                href={externalPlacePage.websiteUri!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#2563EB] underline"
              >
                <span>Official Website</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <span className="text-slate-400 ml-auto">{externalPlacePage.attribution}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            {externalPlacePage.weekdayDescriptions.length > 0 && (
              <section className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">Opening Hours</h2>
                <ul className="space-y-1.5 text-sm text-slate-600">
                  {externalPlacePage.weekdayDescriptions.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </section>
            )}
            {typeof externalPlacePage.latitude === 'number' &&
              typeof externalPlacePage.longitude === 'number' && (
                <section className="space-y-3">
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">
                    Interactive Location Map
                  </h2>
                  <DestinationMap
                    center={{
                      lat: externalPlacePage.latitude,
                      lng: externalPlacePage.longitude,
                    }}
                    title={externalPlacePage.name}
                    heightClass="h-80"
                  />
                </section>
              )}
          </div>
          <div className="lg:col-span-5">
            <WeatherWidget weather={weather} locationName={externalPlacePage.name} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !destination) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-rose-600 font-medium">{error || 'Destination not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
        >
          Back to Explore
        </button>
      </div>
    );
  }

  const isDestSaved = savedPlaces.some(
    (p) => p.placeType === 'destination' && p.destinationId === destination.id
  );

  const hierarchyPath = [
    destination.continent || destination.region,
    destination.country,
    destination.stateOrProvince,
    destination.city && destination.city !== destination.name ? destination.city : null,
  ]
    .filter(Boolean)
    .join(' › ');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Explore Destinations</span>
      </button>

      {feedback && (
        <div role="status" className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 text-sm text-[#0369A1] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 rounded-3xl overflow-hidden border border-[#E0F2FE] min-h-[320px]">
          <DestinationVisual
            imageUrl={destination.imageUrl}
            name={destination.name}
            country={destination.country}
            latitude={destination.latitude}
            longitude={destination.longitude}
            className="h-full min-h-[320px] w-full"
          />
        </div>

        <div className="lg:col-span-5 sky-card rounded-3xl border border-[#E0F2FE] p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#2563EB]">{hierarchyPath}</p>
            <h1 className="font-display text-3xl font-bold text-[#0F172A]">{destination.name}</h1>
            <p className="text-xs text-slate-500">{destination.categories.join(' · ')}</p>
            <p className="text-sm text-slate-600 leading-relaxed">{destination.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Wallet className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Est. Daily Cost</span>
              </div>
              <p className="text-lg font-bold text-[#0F172A] font-mono-num mt-1">
                ~{formatUsdEstimateInCurrency(destination.avgDailyCostUsd, preferences.preferredCurrency, fxRates).formatted}/day est.
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Best Season</span>
              </div>
              <p className="text-sm font-semibold text-[#0F172A] mt-1">
                {destination.bestTimeToVisit}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onPlanDestination(`${destination.name}, ${destination.country}`, destination)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Plan Trip Here</span>
            </button>
            <button
              type="button"
              disabled={savingPlaceKey === `dest-${destination.id}`}
              onClick={toggleSaveDestination}
              className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                isDestSaved
                  ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1]'
                  : 'bg-white border-slate-200 text-[#0F172A] hover:bg-[#F0F9FF]'
              }`}
            >
              {isDestSaved ? (
                <BookmarkCheck className="h-4 w-4 text-[#2563EB]" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
              <span>{isDestSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-8">
          {/* Curated Verified Attractions */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                Curated Popular Attractions
              </h2>
              <span className="text-xs font-medium text-[#2563EB] bg-[#F0F9FF] px-2.5 py-1 rounded-lg">
                TravelMind Verified
              </span>
            </div>
            <div className="space-y-3">
              {attractions.map((attr) => {
                const isAttrSaved = savedPlaces.some(
                  (p) => p.placeType === 'attraction' && p.attractionId === attr.id
                );
                return (
                  <div
                    key={attr.id}
                    className="sky-card rounded-2xl border border-[#E0F2FE] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-500">
                        {attr.category} · {attr.recommendedDuration} · Best: {attr.bestTime} ·{' '}
                        <span className="font-mono-num text-[#2563EB]">
                          {attr.estimatedCostUsd === 0
                            ? 'Free entry est.'
                            : `~${formatUsdEstimateInCurrency(attr.estimatedCostUsd, preferences.preferredCurrency, fxRates).formatted} est.`}
                        </span>
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">{attr.name}</h3>
                      <p className="text-sm text-slate-600">{attr.description}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 pt-1">
                        <MapPin className="h-3.5 w-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
                        <span>{attr.address}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingPlaceKey === `attr-${attr.id}`}
                      onClick={() => toggleSaveAttraction(attr)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 whitespace-nowrap disabled:opacity-60 ${
                        isAttrSaved
                          ? 'bg-[#E0F2FE] text-[#2563EB]'
                          : 'bg-[#F8FAFC] text-slate-700 hover:bg-[#E0F2FE]'
                      }`}
                    >
                      {isAttrSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                      <span>{isAttrSaved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Dynamic External Google Places Discovery */}
          <section className="sky-card rounded-2xl border border-[#BAE6FD] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#2563EB]">
                  External Google Maps Discovery
                </p>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  More Places &amp; Attractions Around {destination.name}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setNearbyAttractionsOnly(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    nearbyAttractionsOnly
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F0F9FF] text-[#0F172A]'
                  }`}
                >
                  Attractions
                </button>
                <button
                  type="button"
                  onClick={() => setNearbyAttractionsOnly(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    !nearbyAttractionsOnly
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F0F9FF] text-[#0F172A]'
                  }`}
                >
                  All Places
                </button>
              </div>
            </div>

            {nearbyLoading ? (
              <div className="py-6 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                <span>Discovering additional places via Google Maps...</span>
              </div>
            ) : nearbyNotice ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-4 py-3 text-xs text-slate-600">
                {nearbyNotice}
              </div>
            ) : nearbyAvailable && nearbyExternal.length > 0 ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {nearbyExternal.map((place) => (
                    <div
                      key={place.placeId}
                      className="rounded-xl bg-[#F8FAFC] border border-[#E0F2FE] p-4 flex flex-col justify-between space-y-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-medium">
                            Unverified External Place
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] font-medium">
                            {place.touristRelevance === 'likely_attraction'
                              ? place.primaryTypeLabel || 'Likely Attraction'
                              : place.primaryTypeLabel || 'General Place'}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-[#0F172A]">{place.name}</h3>
                        <p className="text-xs text-slate-500 line-clamp-2">{place.formattedAddress}</p>
                        {place.rating !== null && (
                          <p className="text-xs text-slate-600 flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-500 fill-amber-400" />
                            <span className="font-semibold">{place.rating.toFixed(1)}</span>
                            {place.userRatingCount !== null && (
                              <span className="text-slate-400">
                                ({place.userRatingCount.toLocaleString()})
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleOpenExternalDetails(place.placeId)}
                            disabled={detailLoadingId === place.placeId}
                            className="font-semibold text-[#2563EB] hover:underline"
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
                        {isSafeExternalHttpUrl(place.googleMapsUri) && (
                          <a
                            href={place.googleMapsUri!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0F172A]"
                          >
                            <span>View on Google Maps</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 text-right">Powered by Google Maps Places</p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No additional unverified external places found nearby.
              </p>
            )}

            {selectedPlaceDetail && (
              <div className="rounded-xl bg-white border-2 border-[#38BDF8] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-[#2563EB]">
                      External Place Details · Unverified External Data
                    </p>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      {selectedPlaceDetail.name}
                    </h4>
                    <p className="text-xs text-slate-600">{selectedPlaceDetail.formattedAddress}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlaceDetail(null)}
                    aria-label="Close external place details"
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {selectedPlaceDetail.editorialSummary && (
                  <p className="text-xs text-slate-700">{selectedPlaceDetail.editorialSummary}</p>
                )}

                <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                  {selectedPlaceDetail.openNow !== null && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                      {selectedPlaceDetail.openNow ? 'Open now' : 'Currently closed'}
                    </span>
                  )}
                  {isSafeExternalHttpUrl(selectedPlaceDetail.googleMapsUri) && (
                    <a
                      href={selectedPlaceDetail.googleMapsUri!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2563EB] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Directions</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Recommended Activities & Travel Tips */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">Recommended Activities</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                {destination.recommendedActivities.map((act, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Compass className="h-4 w-4 text-[#38BDF8] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">Local Travel Tips</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                {destination.travelTips.map((tip, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {tip}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Nearby Places */}
          <section className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">Nearby Day Trips &amp; Places</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {destination.nearbyPlaces.map((place, idx) => (
                <div key={idx} className="rounded-xl bg-[#F0F9FF] px-4 py-3 text-sm font-medium text-[#0F172A]">
                  {place}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Map & Live Weather Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-[#0F172A]">Interactive Location Map</h2>
            <DestinationMap
              center={{ lat: destination.latitude, lng: destination.longitude }}
              title={`${destination.name}, ${destination.country}`}
              markers={mapMarkers}
              heightClass="h-80"
            />
          </div>

          <WeatherWidget weather={weather} locationName={destination.name} />
        </div>
      </div>
    </div>
  );
};
