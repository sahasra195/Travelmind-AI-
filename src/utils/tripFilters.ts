import type { Trip } from '../types/travel.ts';
import { calculateTripProgress } from './tripProgress.ts';

export type TripStatusFilter = 'all' | 'upcoming' | 'ongoing' | 'recent' | 'saved';
export type TripSortOption = 'newest' | 'oldest' | 'departure' | 'alphabetical';

export function resolveTripCountryLabel(trip: Pick<Trip, 'destinationName' | 'destinationCountry'>): string {
  if (trip.destinationCountry && trip.destinationCountry.trim()) {
    return trip.destinationCountry.trim();
  }
  const parts = trip.destinationName
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts[parts.length - 1];
  }
  return '';
}

export function formatDestinationAndCountry(
  trip: Pick<Trip, 'destinationName' | 'destinationCountry'>
): string {
  const dest = (trip.destinationName || '').trim();
  const country = resolveTripCountryLabel(trip);
  if (!country) return dest;
  if (dest.toLowerCase().includes(country.toLowerCase())) {
    return dest;
  }
  return `${dest}, ${country}`;
}

export function matchesTripStatusFilter(trip: Pick<Trip, 'status'>, filter: TripStatusFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'upcoming':
      return trip.status === 'planned';
    case 'ongoing':
      return trip.status === 'ongoing';
    case 'recent':
      return trip.status === 'completed';
    case 'saved':
      return trip.status === 'saved' || trip.status === 'cancelled';
    default:
      return true;
  }
}

export function matchesTripSearch(trip: Trip, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const country = resolveTripCountryLabel(trip).toLowerCase();
  const haystack = [
    trip.title,
    trip.destinationName,
    country,
    trip.startingLocation,
    trip.travelType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(q);
}

export function sortTrips(list: Trip[], sortBy: TripSortOption): Trip[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sortBy === 'oldest') {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return diff !== 0 ? diff : a.id - b.id;
    }
    if (sortBy === 'departure') {
      const cmp = a.departureDate.localeCompare(b.departureDate);
      if (cmp !== 0) return cmp;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (sortBy === 'alphabetical') {
      const nameCmp = (a.title || a.destinationName).localeCompare(
        b.title || b.destinationName,
        undefined,
        { sensitivity: 'base' }
      );
      if (nameCmp !== 0) return nameCmp;
      return a.destinationName.localeCompare(b.destinationName, undefined, { sensitivity: 'base' });
    }
    // 'newest'
    const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return diff !== 0 ? diff : b.id - a.id;
  });
  return copy;
}

export function filterAndSortTrips(
  trips: Trip[],
  options: {
    searchQuery: string;
    statusFilter: TripStatusFilter;
    sortBy: TripSortOption;
  }
): Trip[] {
  const filtered = trips.filter(
    (trip) =>
      matchesTripStatusFilter(trip, options.statusFilter) &&
      matchesTripSearch(trip, options.searchQuery)
  );
  return sortTrips(filtered, options.sortBy);
}

export function getTripProgressPercentForSort(trip: Trip): number {
  return calculateTripProgress(trip).percentage;
}
