import React from 'react';
import type { Trip } from '../types/travel.ts';
import { calculateTripProgress } from '../utils/tripProgress.ts';

interface TripProgressBarProps {
  trip: Pick<Trip, 'departureDate' | 'returnDate' | 'timezone' | 'status'>;
  compact?: boolean;
}

export const TripProgressBar: React.FC<TripProgressBarProps> = ({ trip, compact = false }) => {
  const progress = calculateTripProgress(trip);

  const fillColor =
    progress.phase === 'completed'
      ? 'bg-emerald-500'
      : progress.phase === 'ongoing'
        ? 'bg-[#2563EB]'
        : progress.phase === 'cancelled'
          ? 'bg-rose-400'
          : 'bg-[#38BDF8]';

  const trackColor =
    progress.phase === 'completed'
      ? 'bg-emerald-100'
      : progress.phase === 'cancelled'
        ? 'bg-rose-100'
        : 'bg-[#E0F2FE]';

  const badgeTone =
    progress.phase === 'completed'
      ? 'text-emerald-700'
      : progress.phase === 'ongoing'
        ? 'text-[#2563EB]'
        : progress.phase === 'cancelled'
          ? 'text-rose-600'
          : 'text-[#0369A1]';

  return (
    <div className={compact ? 'space-y-1.5 pt-2' : 'space-y-2 rounded-2xl bg-[#F8FAFC] border border-[#E0F2FE] p-4'}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`font-semibold ${badgeTone}`}>{progress.dayLabel}</span>
          {!compact && (
            <span className="text-slate-500 truncate">· {progress.sublabel}</span>
          )}
        </div>
        <span
          className={`font-mono-num font-bold shrink-0 ${badgeTone}`}
          aria-label={`Trip progress ${progress.percentage} percent`}
        >
          {progress.percentage}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={progress.percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Trip progress: ${progress.dayLabel}, ${progress.percentage}%`}
        className={`w-full ${compact ? 'h-2' : 'h-2.5'} rounded-full overflow-hidden ${trackColor}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${fillColor}`}
          style={{ width: `${progress.percentage}%` }}
        />
      </div>

      {compact && (
        <p className="text-[11px] text-slate-500 truncate">{progress.sublabel}</p>
      )}
    </div>
  );
};
