import React from 'react';
import { CloudSun, Droplets, Wind, Sun, AlertCircle } from 'lucide-react';
import type { WeatherData } from '../types/travel.ts';

interface WeatherWidgetProps {
  weather: WeatherData | null;
  loading?: boolean;
  locationName: string;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({
  weather,
  loading = false,
  locationName,
}) => {
  if (loading) {
    return (
      <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 animate-pulse space-y-4">
        <div className="h-5 w-44 bg-[#E0F2FE] rounded" />
        <div className="h-12 w-32 bg-slate-100 rounded" />
        <div className="h-16 w-full bg-slate-100 rounded" />
      </div>
    );
  }

  if (!weather || !weather.available) {
    return (
      <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
          <AlertCircle className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <span>Live Weather Status — {locationName}</span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {weather?.message ||
            'Live weather data is currently unavailable for this location. No synthetic forecast values are shown.'}
        </p>
      </div>
    );
  }

  return (
    <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#2563EB]">
            Live Weather · {weather.provider || 'Weather Service'}
          </p>
          <h3 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">{locationName}</h3>
        </div>
        {weather.iconUri ? (
          <img
            src={weather.iconUri}
            alt={weather.condition || 'Weather condition'}
            referrerPolicy="no-referrer"
            className="h-10 w-10 object-contain"
          />
        ) : (
          <CloudSun className="h-8 w-8 text-[#38BDF8]" aria-hidden="true" />
        )}
      </div>

      <div className="flex items-baseline gap-4">
        <span className="text-4xl font-bold text-[#0F172A] font-mono-num">
          {weather.temperatureC !== undefined ? `${weather.temperatureC}°C` : '—'}
        </span>
        <div>
          <p className="text-sm font-semibold text-[#0F172A]">
            {weather.condition || 'Condition unavailable'}
          </p>
          {weather.feelsLikeC !== undefined && (
            <p className="text-xs text-slate-500 font-mono-num">Feels like {weather.feelsLikeC}°C</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
        <div className="flex items-center gap-1.5 text-slate-600">
          <Droplets className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
          <span className="tabular-nums">
            {weather.humidity !== undefined ? `${weather.humidity}% RH` : 'RH N/A'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600">
          <Wind className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
          <span className="tabular-nums">
            {weather.windKmh !== undefined ? `${weather.windKmh} km/h` : 'Wind N/A'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600">
          <Sun className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
          <span className="tabular-nums">
            {weather.uvIndex !== undefined ? `UV ${weather.uvIndex}` : 'UV N/A'}
          </span>
        </div>
      </div>

      {weather.forecast && weather.forecast.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-xs font-semibold text-[#0F172A]">Upcoming Forecast</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {weather.forecast.map((day) => (
              <div
                key={day.date}
                className="rounded-xl bg-[#F8FAFC] p-2.5 text-center border border-slate-100 flex flex-col justify-between"
              >
                <p className="text-[11px] font-mono-num text-slate-500">{day.date.slice(5)}</p>
                {day.iconUri && (
                  <img
                    src={day.iconUri}
                    alt={day.condition || 'Forecast icon'}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 mx-auto my-1 object-contain"
                  />
                )}
                <p
                  className="text-xs font-medium text-[#0F172A] truncate mt-0.5"
                  title={day.condition || 'Condition unavailable'}
                >
                  {day.condition || 'Unavailable'}
                </p>
                <p className="text-xs font-mono-num text-[#2563EB] mt-1">
                  {day.maxTempC ?? '—'}° / {day.minTempC ?? '—'}°
                </p>
                <p className="text-[10px] font-mono-num text-slate-500 mt-0.5">
                  {day.precipitationChance !== null
                    ? `${day.precipitationChance}%${day.precipitationType ? ` ${day.precipitationType}` : ' precip'}`
                    : 'Precip N/A'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {weather.travelAdvice && (
        <div className="rounded-xl bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1]">
          {weather.travelAdvice}
        </div>
      )}
    </div>
  );
};
