import type { Trip } from '../types/travel.ts';

export type TripProgressPhase = 'upcoming' | 'ongoing' | 'completed' | 'saved' | 'cancelled';

export interface TripProgressInfo {
  percentage: number;
  currentDay: number;
  totalDays: number;
  dayLabel: string;
  statusLabel: string;
  sublabel: string;
  phase: TripProgressPhase;
  hasValidDates: boolean;
}

const DAY_MS = 86_400_000;

export function parseIsoCalendarDayNumber(dateStr: string | null | undefined): number | null {
  if (typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (
    utc.getUTCFullYear() !== y ||
    utc.getUTCMonth() !== m - 1 ||
    utc.getUTCDate() !== d
  ) {
    return null;
  }
  return Math.floor(utc.getTime() / DAY_MS);
}

export function getTodayIsoInTimezone(
  timezone: string | null | undefined,
  referenceNow: Date = new Date()
): string {
  const safeTz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'UTC';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(referenceNow);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(referenceNow);
  }
}

export function calculateTripDurationDays(
  departureDate: string | null | undefined,
  returnDate: string | null | undefined
): number {
  const depDay = parseIsoCalendarDayNumber(departureDate);
  const retDay = parseIsoCalendarDayNumber(returnDate);
  if (depDay === null || retDay === null || retDay < depDay) {
    return 1;
  }
  return Math.max(1, retDay - depDay + 1);
}

export function calculateTripProgress(
  trip: Pick<Trip, 'departureDate' | 'returnDate' | 'timezone' | 'status'>,
  referenceNow: Date = new Date()
): TripProgressInfo {
  const depDay = parseIsoCalendarDayNumber(trip.departureDate);
  const retDay = parseIsoCalendarDayNumber(trip.returnDate);
  const hasValidDates = depDay !== null && retDay !== null && retDay >= depDay;
  const totalDays = hasValidDates ? Math.max(1, retDay - depDay + 1) : 1;

  const todayIso = getTodayIsoInTimezone(trip.timezone, referenceNow);
  const todayDay = parseIsoCalendarDayNumber(todayIso) ?? depDay ?? 0;

  if (trip.status === 'completed') {
    return {
      percentage: 100,
      currentDay: totalDays,
      totalDays,
      dayLabel: `Day ${totalDays} of ${totalDays}`,
      statusLabel: 'Completed',
      sublabel: 'Journey completed',
      phase: 'completed',
      hasValidDates,
    };
  }

  if (trip.status === 'cancelled') {
    return {
      percentage: 0,
      currentDay: 0,
      totalDays,
      dayLabel: `Day 0 of ${totalDays}`,
      statusLabel: 'Cancelled',
      sublabel: 'Trip cancelled',
      phase: 'cancelled',
      hasValidDates,
    };
  }

  if (trip.status === 'saved') {
    return {
      percentage: 0,
      currentDay: 0,
      totalDays,
      dayLabel: `Day 0 of ${totalDays}`,
      statusLabel: 'Saved Draft',
      sublabel: `${totalDays}-${totalDays === 1 ? 'day' : 'day'} saved plan`,
      phase: 'saved',
      hasValidDates,
    };
  }

  const isExplicitOngoing = trip.status === 'ongoing';
  const isDateOngoing =
    hasValidDates &&
    trip.status !== 'planned' &&
    todayDay >= depDay &&
    todayDay <= retDay;

  if (isExplicitOngoing || isDateOngoing) {
    const rawElapsed = hasValidDates ? todayDay - depDay + 1 : 1;
    const currentDay = Math.min(totalDays, Math.max(1, rawElapsed));
    const percentage = Math.min(100, Math.max(1, Math.round((currentDay / totalDays) * 100)));

    return {
      percentage,
      currentDay,
      totalDays,
      dayLabel: `Day ${currentDay} of ${totalDays}`,
      statusLabel: 'Ongoing',
      sublabel:
        currentDay === totalDays
          ? 'Final day of your itinerary'
          : `${totalDays - currentDay} ${totalDays - currentDay === 1 ? 'day' : 'days'} remaining`,
      phase: 'ongoing',
      hasValidDates,
    };
  }

  // Upcoming ('planned') trips always remain 0% until departure
  let sublabel = 'Scheduled upcoming departure';
  if (hasValidDates) {
    const daysUntil = depDay - todayDay;
    if (daysUntil > 1) {
      sublabel = `Starts in ${daysUntil} days`;
    } else if (daysUntil === 1) {
      sublabel = 'Starts tomorrow';
    } else if (daysUntil === 0) {
      sublabel = 'Starts today';
    } else {
      sublabel = 'Scheduled departure';
    }
  }

  return {
    percentage: 0,
    currentDay: 0,
    totalDays,
    dayLabel: `Day 0 of ${totalDays}`,
    statusLabel: 'Upcoming',
    sublabel,
    phase: 'upcoming',
    hasValidDates,
  };
}
