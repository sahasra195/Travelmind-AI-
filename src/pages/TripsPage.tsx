import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Lock,
  Plus,
  Search,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiGet, apiPatch } from '../services/api.ts';
import type { AppPage, Trip } from '../types/travel.ts';
import { DestinationVisual } from '../components/DestinationVisual.tsx';
import { TripProgressBar } from '../components/TripProgressBar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import { convertUsdToCurrency, formatMoney, getConversionContext } from '../utils/currency.ts';
import { downloadTripsCsv } from '../utils/csvExport.ts';
import {
  filterAndSortTrips,
  resolveTripCountryLabel,
  sortTrips,
  type TripSortOption,
  type TripStatusFilter,
} from '../utils/tripFilters.ts';
import { calculateTripDurationDays } from '../utils/tripProgress.ts';

interface TripsPageProps {
  onOpenTrip: (tripId: number) => void;
  onNavigate: (page: AppPage) => void;
  onRequireAuth?: () => void;
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'ongoing':
      return { label: 'Ongoing', icon: Clock, cls: 'text-[#2563EB]' };
    case 'completed':
      return { label: 'Completed', icon: CheckCircle2, cls: 'text-emerald-700' };
    case 'cancelled':
      return { label: 'Cancelled', icon: XCircle, cls: 'text-rose-600' };
    case 'saved':
      return { label: 'Saved for Later', icon: Bookmark, cls: 'text-slate-600' };
    default:
      return { label: 'Planned', icon: Calendar, cls: 'text-[#0369A1]' };
  }
}

export const TripsPage: React.FC<TripsPageProps> = ({ onOpenTrip, onNavigate, onRequireAuth }) => {
  const { user, loading: authLoading } = useAuth();
  const { fxRates } = usePreferences();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [tab, setTab] = useState<TripStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<TripSortOption>('newest');

  const fetchTrips = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ trips: Trip[] }>('/api/trips', true);
      setTrips(res.trips);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load trips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetchTrips();
  }, [user, authLoading]);

  const handleMarkCompleted = async (tripId: number) => {
    try {
      const res = await apiPatch<{ trip: Trip }>(`/api/trips/${tripId}`, {
        status: 'completed',
        manualStatusOverride: true,
      });
      setTrips((prev) => prev.map((t) => (t.id === tripId ? { ...t, ...res.trip } : t)));
      setFeedback('Trip marked as completed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update trip status.');
    }
  };

  const upcomingCount = useMemo(() => trips.filter((t) => t.status === 'planned').length, [trips]);
  const ongoingCount = useMemo(() => trips.filter((t) => t.status === 'ongoing').length, [trips]);
  const recentCount = useMemo(() => trips.filter((t) => t.status === 'completed').length, [trips]);
  const savedCount = useMemo(
    () => trips.filter((t) => t.status === 'saved' || t.status === 'cancelled').length,
    [trips]
  );

  const visibleTrips = useMemo(
    () =>
      filterAndSortTrips(trips, {
        searchQuery,
        statusFilter: tab,
        sortBy,
      }),
    [trips, searchQuery, tab, sortBy]
  );

  const hasActiveSearchOrFilter =
    searchQuery.trim().length > 0 || tab !== 'all' || sortBy !== 'newest';

  const handleClearSearchAndFilters = () => {
    setSearchQuery('');
    setTab('all');
    setSortBy('newest');
  };

  const handleExportCsv = () => {
    if (visibleTrips.length === 0) return;
    try {
      const filename = downloadTripsCsv(visibleTrips, { filterLabel: tab });
      setFeedback(
        `Exported ${visibleTrips.length} ${visibleTrips.length === 1 ? 'trip' : 'trips'} to ${filename}.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate CSV export.');
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Sign In to View My Trips</h1>
        <p className="text-sm text-slate-600">
          Your upcoming itineraries, ongoing trips, travel memories, and saved drafts are securely
          stored in your private account.
        </p>
        <button
          type="button"
          onClick={() => (onRequireAuth ? onRequireAuth() : onNavigate('auth'))}
          className="px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const upcomingTrips = sortTrips(
    visibleTrips.filter((t) => t.status === 'planned'),
    sortBy
  );
  const ongoingTrips = sortTrips(
    visibleTrips.filter((t) => t.status === 'ongoing'),
    sortBy
  );
  const recentTrips = sortTrips(
    visibleTrips.filter((t) => t.status === 'completed'),
    sortBy
  );
  const savedTrips = sortTrips(
    visibleTrips.filter((t) => t.status === 'saved' || t.status === 'cancelled'),
    sortBy
  );

  const sections: Array<{ key: TripStatusFilter; title: string; subtitle: string; list: Trip[] }> = [
    {
      key: 'upcoming',
      title: 'Upcoming Trips',
      subtitle: 'Planned itineraries scheduled for future departure dates.',
      list: upcomingTrips,
    },
    {
      key: 'ongoing',
      title: 'Ongoing Trips',
      subtitle: 'Trips currently in progress based on your departure and return dates.',
      list: ongoingTrips,
    },
    {
      key: 'recent',
      title: 'Recent Trips',
      subtitle: 'Completed journeys — add travel photos, notes, and revisit expenses.',
      list: recentTrips,
    },
    {
      key: 'saved',
      title: 'Saved Trips',
      subtitle: 'Travel plans saved for later or cancelled.',
      list: savedTrips,
    },
  ];

  const useGroupedSections = tab === 'all' && !searchQuery.trim() && sortBy === 'newest';
  const visibleSections =
    tab === 'all' ? sections : sections.filter((s) => s.key === tab);

  const renderTripCard = (trip: Trip) => {
    const duration = calculateTripDurationDays(trip.departureDate, trip.returnDate);
    const badge = getStatusBadge(trip.status);
    const StatusIcon = badge.icon;
    const fxCtx = getConversionContext(trip.currency, fxRates);
    const estDisplay =
      fxCtx.canConvert && fxCtx.rate !== null
        ? `${formatMoney(convertUsdToCurrency(trip.estimatedTotalUsd, fxCtx.rate), fxCtx.targetCurrency)} ${fxCtx.targetCurrency}`
        : `${formatMoney(trip.estimatedTotalUsd, 'USD')} USD`;
    const budgetDisplay = formatMoney(trip.totalBudget, fxCtx.targetCurrency);
    const countryLabel = resolveTripCountryLabel(trip);

    return (
      <article
        key={trip.id}
        className="sky-card-hover rounded-2xl border border-[#E0F2FE] overflow-hidden flex flex-col"
      >
        <button
          type="button"
          onClick={() => onOpenTrip(trip.id)}
          className="text-left block w-full overflow-hidden group"
        >
          <DestinationVisual
            imageUrl={trip.destinationImageUrl}
            name={trip.destinationName}
            country={countryLabel || trip.travelType}
            latitude={trip.destinationLat}
            longitude={trip.destinationLng}
            className="h-44 w-full"
          />
        </button>

        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${badge.cls}`}>
                <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{badge.label}</span>
              </span>
              <span className="text-xs font-mono-num text-slate-500">
                {duration} {duration === 1 ? 'day' : 'days'}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              <button
                type="button"
                onClick={() => onOpenTrip(trip.id)}
                className="hover:text-[#2563EB] text-left"
              >
                {trip.destinationName}
              </button>
            </h3>
            <p className="text-xs text-slate-600 line-clamp-1">{trip.title}</p>
            {(trip.language && trip.language !== 'English') ||
            (trip.travelPace && trip.travelPace !== 'Balanced') ? (
              <p className="text-[11px] font-medium text-[#0369A1]">
                {[trip.language, trip.travelPace ? `${trip.travelPace} pace` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}

            <div className="pt-2 space-y-1 text-xs text-slate-600 font-mono-num">
              <p>
                {trip.departureDate} → {trip.returnDate}
              </p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
                  {trip.travellersCount}
                </span>
                <span>·</span>
                <span>Est. ~{estDisplay}</span>
                <span>·</span>
                <span>
                  Budget {budgetDisplay} {fxCtx.targetCurrency}
                </span>
              </p>
            </div>

            {/* Feature 1: Non-editable Trip Progress Bar */}
            <TripProgressBar trip={trip} compact />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            {trip.status !== 'completed' && trip.status !== 'cancelled' ? (
              <button
                type="button"
                onClick={() => handleMarkCompleted(trip.id)}
                className="text-xs font-medium text-slate-600 hover:text-emerald-700"
              >
                Mark Completed
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                {trip.status === 'completed' ? 'Memories unlocked' : 'Archived'}
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenTrip(trip.id)}
              className="px-3.5 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] hover:bg-[#38BDF8] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              View Details
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-[#2563EB]">Trip Management Dashboard</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">My Trips</h1>
          <p className="text-sm text-slate-600">
            Track live itinerary progress across Upcoming, Ongoing, and Recent trips, search by
            destination or country, and export trips to CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || visibleTrips.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#BAE6FD] text-[#0369A1] text-sm font-semibold hover:bg-[#F0F9FF] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span>
              Export CSV{visibleTrips.length > 0 ? ` (${visibleTrips.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('planner')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Plan New Trip</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sky-card rounded-2xl border border-[#E0F2FE] p-4">
          <p className="text-xs text-slate-500">Upcoming Trips</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono-num mt-1">{upcomingCount}</p>
        </div>
        <div className="sky-card rounded-2xl border border-[#E0F2FE] p-4">
          <p className="text-xs text-slate-500">Ongoing Trips</p>
          <p className="text-2xl font-bold text-[#2563EB] font-mono-num mt-1">{ongoingCount}</p>
        </div>
        <div className="sky-card rounded-2xl border border-[#E0F2FE] p-4">
          <p className="text-xs text-slate-500">Recent (Completed)</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">{recentCount}</p>
        </div>
        <div className="sky-card rounded-2xl border border-[#E0F2FE] p-4">
          <p className="text-xs text-slate-500">Saved for Later</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono-num mt-1">{savedCount}</p>
        </div>
      </div>

      {/* Feature 3: Search, Filter & Sort Controls */}
      <div className="sky-card rounded-2xl border border-[#E0F2FE] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7 relative flex items-center">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by trip name, destination, or country..."
              aria-label="Search trips by name, destination, or country"
              className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="md:col-span-5 flex items-center gap-2.5">
            <label
              htmlFor="trips-sort-select"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 shrink-0"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Sort:</span>
            </label>
            <select
              id="trips-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TripSortOption)}
              aria-label="Sort trips"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="newest">Newest created</option>
              <option value="oldest">Oldest created</option>
              <option value="departure">Departure date (soonest first)</option>
              <option value="alphabetical">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Trips' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'ongoing', label: 'Ongoing' },
                { id: 'recent', label: 'Recent' },
                { id: 'saved', label: 'Saved' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F0F9FF] text-[#0F172A] hover:bg-[#E0F2FE]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hasActiveSearchOrFilter && (
            <button
              type="button"
              onClick={handleClearSearchAndFilters}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 text-sm text-[#0369A1] flex items-center justify-between"
        >
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-[#E0F2FE] overflow-hidden animate-pulse">
              <div className="h-44 bg-[#E0F2FE]" />
              <div className="p-5 space-y-3">
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
                <div className="h-5 w-3/4 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : trips.length === 0 ? (
        <div className="sky-card rounded-3xl border border-[#E0F2FE] p-12 text-center space-y-4">
          <Compass className="h-9 w-9 text-[#38BDF8] mx-auto" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#0F172A]">No trips planned yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Create your first AI-powered itinerary in the AI Trip Planner to track upcoming dates,
            budget breakdowns, and travel memories here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('planner')}
            className="px-6 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
          >
            Start Planning Your First Trip
          </button>
        </div>
      ) : visibleTrips.length === 0 ? (
        <div className="sky-card rounded-3xl border border-[#E0F2FE] p-10 text-center space-y-4">
          <Search className="h-8 w-8 text-[#38BDF8] mx-auto" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            No trips match your current search or filter
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {searchQuery.trim()
              ? `No saved trips matched "${searchQuery.trim()}" in the selected category.`
              : 'No trips were found in this status category yet.'}
          </p>
          <button
            type="button"
            onClick={handleClearSearchAndFilters}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
          >
            Clear Search &amp; Filters
          </button>
        </div>
      ) : useGroupedSections ? (
        <div className="space-y-12">
          {visibleSections.map((sec) => (
            <section key={sec.key} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">{sec.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{sec.subtitle}</p>
              </div>

              {sec.list.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-[#F8FAFC] px-6 py-8 text-sm text-slate-500">
                  No trips in {sec.title.toLowerCase()} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sec.list.map(renderTripCard)}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <p>
              Showing <span className="font-semibold text-[#0F172A]">{visibleTrips.length}</span>{' '}
              {visibleTrips.length === 1 ? 'trip' : 'trips'}
              {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ''}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleTrips.map(renderTripCard)}
          </div>
        </section>
      )}
    </div>
  );
};
