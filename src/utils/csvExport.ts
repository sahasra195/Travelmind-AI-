import type { Trip } from '../types/travel.ts';
import { formatDestinationAndCountry, resolveTripCountryLabel } from './tripFilters.ts';
import { calculateTripProgress } from './tripProgress.ts';

function neutralizeFormulaPrefix(text: string): string {
  // Neutralize spreadsheet formula triggers unless it's a valid plain negative/positive number string
  if (/^[=+\t\r@]/.test(text)) {
    return `'${text}`;
  }
  if (text.startsWith('-') && !/^-\d+(\.\d+)?$/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  str = neutralizeFormulaPrefix(str);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatIsoDateForCsv(value: string | null | undefined): string {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toISOString().slice(0, 10);
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'planned':
      return 'Upcoming (Planned)';
    case 'ongoing':
      return 'Ongoing';
    case 'completed':
      return 'Completed';
    case 'saved':
      return 'Saved for Later';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export const TRIP_CSV_HEADERS = [
  'Trip Name',
  'Destination & Country',
  'Destination',
  'Country',
  'Departure Date',
  'Return Date',
  'Adults',
  'Children',
  'Total Travellers',
  'Total Budget',
  'Currency',
  'Actual Expenses (USD)',
  'Trip Status',
  'Trip Progress',
  'Created Date',
] as const;

export function buildTripsCsv(trips: Trip[]): string {
  const rows: string[] = [];
  rows.push(TRIP_CSV_HEADERS.map((h) => escapeCsvCell(h)).join(','));

  for (const trip of trips) {
    const progress = calculateTripProgress(trip);
    const destinationAndCountry = formatDestinationAndCountry(trip);
    const country = resolveTripCountryLabel(trip);
    const actualExpenses =
      typeof trip.actualExpensesUsd === 'number' && Number.isFinite(trip.actualExpensesUsd)
        ? trip.actualExpensesUsd
        : '';

    const record = [
      trip.title,
      destinationAndCountry,
      trip.destinationName,
      country,
      trip.departureDate,
      trip.returnDate,
      trip.adultsCount,
      trip.childrenCount,
      trip.travellersCount,
      trip.totalBudget,
      trip.currency,
      actualExpenses,
      formatStatusLabel(trip.status),
      `${progress.percentage}% (${progress.dayLabel})`,
      formatIsoDateForCsv(trip.createdAt),
    ];

    rows.push(record.map((cell) => escapeCsvCell(cell)).join(','));
  }

  // UTF-8 BOM ensures Excel and mobile viewers preserve Telugu, Hindi, Japanese, and currency glyphs
  return `\uFEFF${rows.join('\r\n')}`;
}

export function buildTripsCsvFilename(filterLabel?: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const cleanFilter = (filterLabel || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (cleanFilter && cleanFilter !== 'all') {
    return `travelmind-trips-${cleanFilter}-${datePart}.csv`;
  }
  return `travelmind-trips-${datePart}.csv`;
}

export function downloadTripsCsv(
  trips: Trip[],
  options?: { filterLabel?: string; filename?: string }
): string {
  const csv = buildTripsCsv(trips);
  const filename = options?.filename || buildTripsCsvFilename(options?.filterLabel);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return filename;
}
