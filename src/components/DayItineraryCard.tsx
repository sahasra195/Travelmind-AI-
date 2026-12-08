import React from 'react';
import { BedDouble, Plus, Train, Trash2, Utensils } from 'lucide-react';
import type { ActivityItem, DayPlan, ExchangeRatesData, RestaurantItem } from '../types/travel.ts';
import { NumericInput } from './NumericInput.tsx';
import {
  convertCurrencyToUsd,
  convertUsdToCurrency,
  formatMoney,
  getConversionContext,
  getCurrencySymbol,
} from '../utils/currency.ts';

interface DayItineraryCardProps {
  day: DayPlan;
  editing: boolean;
  currency?: string;
  fxRates?: ExchangeRatesData | null;
  onChange: (updatedDay: DayPlan) => void;
}

type SlotKey = 'morningActivities' | 'afternoonActivities' | 'eveningActivities';

const SLOTS: Array<{ key: SlotKey; label: string }> = [
  { key: 'morningActivities', label: 'Morning' },
  { key: 'afternoonActivities', label: 'Afternoon' },
  { key: 'eveningActivities', label: 'Evening' },
];

export const DayItineraryCard: React.FC<DayItineraryCardProps> = ({
  day,
  editing,
  currency = 'USD',
  fxRates = null,
  onChange,
}) => {
  const conv = getConversionContext(currency, fxRates);
  const displayCurrency = conv.canConvert ? conv.targetCurrency : 'USD';
  const rate = conv.canConvert && conv.rate ? conv.rate : 1;

  const formatCost = (usd: number) =>
    formatMoney(convertUsdToCurrency(usd, rate), displayCurrency);

  const recalculateDayCostUsd = (candidate: DayPlan): number => {
    const actSum = [
      ...candidate.morningActivities,
      ...candidate.afternoonActivities,
      ...candidate.eveningActivities,
    ].reduce((acc, a) => acc + (Number(a.estimatedCostUsd) || 0), 0);
    const restSum = candidate.restaurants.reduce(
      (acc, r) => acc + (Number(r.estimatedCostUsd) || 0),
      0
    );
    return Math.round(actSum + restSum);
  };

  const updateActivity = (
    slotKey: SlotKey,
    index: number,
    patch: Partial<ActivityItem>
  ) => {
    const nextList = day[slotKey].map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    const nextDay = { ...day, [slotKey]: nextList };
    nextDay.estimatedDayCostUsd = recalculateDayCostUsd(nextDay);
    onChange(nextDay);
  };

  const addActivity = (slotKey: SlotKey) => {
    const newItem: ActivityItem = {
      time: slotKey === 'morningActivities' ? '09:30 AM' : slotKey === 'afternoonActivities' ? '02:00 PM' : '07:00 PM',
      title: 'New Activity',
      description: 'Add activity details...',
      location: 'City Center',
      estimatedCostUsd: 0,
    };
    const nextDay = { ...day, [slotKey]: [...day[slotKey], newItem] };
    onChange(nextDay);
  };

  const removeActivity = (slotKey: SlotKey, index: number) => {
    const nextDay = {
      ...day,
      [slotKey]: day[slotKey].filter((_, idx) => idx !== index),
    };
    nextDay.estimatedDayCostUsd = recalculateDayCostUsd(nextDay);
    onChange(nextDay);
  };

  const updateRestaurant = (index: number, patch: Partial<RestaurantItem>) => {
    const nextRests = day.restaurants.map((r, idx) =>
      idx === index ? { ...r, ...patch } : r
    );
    const nextDay = { ...day, restaurants: nextRests };
    nextDay.estimatedDayCostUsd = recalculateDayCostUsd(nextDay);
    onChange(nextDay);
  };

  const addRestaurant = () => {
    const newRest: RestaurantItem = {
      name: 'New Restaurant',
      cuisine: 'Local',
      priceRange: '$$',
      specialty: 'Regional specialty',
      estimatedCostUsd: 25,
    };
    const nextDay = { ...day, restaurants: [...day.restaurants, newRest] };
    nextDay.estimatedDayCostUsd = recalculateDayCostUsd(nextDay);
    onChange(nextDay);
  };

  const removeRestaurant = (index: number) => {
    const nextDay = {
      ...day,
      restaurants: day.restaurants.filter((_, idx) => idx !== index),
    };
    nextDay.estimatedDayCostUsd = recalculateDayCostUsd(nextDay);
    onChange(nextDay);
  };

  return (
    <article className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div className="flex-1">
          <p className="text-xs font-mono-num font-semibold text-[#2563EB]">
            Day {day.dayNumber} · {day.dateLabel}
          </p>
          {editing ? (
            <input
              type="text"
              value={day.themeTitle}
              onChange={(e) => onChange({ ...day, themeTitle: e.target.value })}
              aria-label={`Day ${day.dayNumber} theme title`}
              className="mt-1 rounded-lg border border-[#38BDF8] px-2.5 py-1.5 font-display text-lg font-bold text-[#0F172A] w-full sm:w-96"
            />
          ) : (
            <h3 className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
              {day.themeTitle}
            </h3>
          )}
        </div>
        <span className="text-xs font-mono-num font-semibold text-slate-600 shrink-0">
          Est. Day Spend: ~{formatCost(day.estimatedDayCostUsd)} {displayCurrency}
        </span>
      </div>

      {/* Morning / Afternoon / Evening */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SLOTS.map((slot) => (
          <div key={slot.key} className="rounded-xl bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#2563EB]">{slot.label}</p>
              {editing && (
                <button
                  type="button"
                  onClick={() => addActivity(slot.key)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Add</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              {day[slot.key].map((act, aIdx) =>
                editing ? (
                  <div
                    key={aIdx}
                    className="rounded-lg bg-white border border-[#BAE6FD] p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={act.time}
                        onChange={(e) =>
                          updateActivity(slot.key, aIdx, { time: e.target.value })
                        }
                        placeholder="Time"
                        aria-label="Activity time"
                        className="w-24 rounded border border-slate-200 px-2 py-1 text-xs font-mono-num"
                      />
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-slate-500">
                          {getCurrencySymbol(displayCurrency)}
                        </span>
                        <NumericInput
                          value={convertUsdToCurrency(act.estimatedCostUsd, rate)}
                          min={0}
                          max={1_000_000}
                          fallback={0}
                          maxDigits={7}
                          commitEmptyAsZero
                          onValueChange={(nextVal) =>
                            updateActivity(slot.key, aIdx, {
                              estimatedCostUsd: convertCurrencyToUsd(
                                Math.max(0, nextVal ?? 0),
                                rate
                              ),
                            })
                          }
                          aria-label={`Activity cost in ${displayCurrency}`}
                          className="w-16 rounded border border-slate-200 px-1.5 py-1 text-right text-xs font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => removeActivity(slot.key, aIdx)}
                          aria-label="Remove activity"
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={act.title}
                      onChange={(e) =>
                        updateActivity(slot.key, aIdx, { title: e.target.value })
                      }
                      placeholder="Activity title"
                      aria-label="Activity title"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-[#0F172A]"
                    />
                    <input
                      type="text"
                      value={act.location}
                      onChange={(e) =>
                        updateActivity(slot.key, aIdx, { location: e.target.value })
                      }
                      placeholder="Location"
                      aria-label="Activity location"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] text-[#0369A1]"
                    />
                    <textarea
                      rows={2}
                      value={act.description}
                      onChange={(e) =>
                        updateActivity(slot.key, aIdx, { description: e.target.value })
                      }
                      placeholder="Description"
                      aria-label="Activity description"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-600"
                    />
                  </div>
                ) : (
                  <div key={aIdx} className="space-y-1">
                    <p className="text-xs font-mono-num text-slate-500">
                      {act.time} · ~{formatCost(act.estimatedCostUsd)} est.
                    </p>
                    <p className="text-sm font-semibold text-[#0F172A]">{act.title}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{act.description}</p>
                    <p className="text-[11px] text-[#0369A1]">{act.location}</p>
                  </div>
                )
              )}
              {day[slot.key].length === 0 && (
                <p className="text-xs text-slate-400 italic">No activities scheduled.</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Restaurants, Accommodation & Transit */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <Utensils className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Restaurant Recommendations</span>
            </div>
            {editing && (
              <button
                type="button"
                onClick={addRestaurant}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add</span>
              </button>
            )}
          </div>

          {day.restaurants.map((r, rIdx) =>
            editing ? (
              <div
                key={rIdx}
                className="rounded-lg bg-[#F8FAFC] border border-[#BAE6FD] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={r.name}
                    onChange={(e) => updateRestaurant(rIdx, { name: e.target.value })}
                    placeholder="Restaurant name"
                    aria-label="Restaurant name"
                    className="flex-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => removeRestaurant(rIdx)}
                    aria-label="Remove restaurant"
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={r.cuisine}
                    onChange={(e) => updateRestaurant(rIdx, { cuisine: e.target.value })}
                    placeholder="Cuisine"
                    aria-label="Cuisine"
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    value={r.priceRange}
                    onChange={(e) => updateRestaurant(rIdx, { priceRange: e.target.value })}
                    placeholder="$$"
                    aria-label="Price range"
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  />
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">
                      {getCurrencySymbol(displayCurrency)}
                    </span>
                    <NumericInput
                      value={convertUsdToCurrency(r.estimatedCostUsd, rate)}
                      min={0}
                      max={1_000_000}
                      fallback={0}
                      maxDigits={7}
                      commitEmptyAsZero
                      onValueChange={(nextVal) =>
                        updateRestaurant(rIdx, {
                          estimatedCostUsd: convertCurrencyToUsd(
                            Math.max(0, nextVal ?? 0),
                            rate
                          ),
                        })
                      }
                      aria-label={`Restaurant cost in ${displayCurrency}`}
                      className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-right text-[11px] font-mono-num"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={r.specialty}
                  onChange={(e) => updateRestaurant(rIdx, { specialty: e.target.value })}
                  placeholder="Specialty dish or note"
                  aria-label="Restaurant specialty"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                />
              </div>
            ) : (
              <p key={rIdx} className="text-xs text-slate-600">
                <span className="font-semibold text-[#0F172A]">{r.name}</span> ({r.cuisine},{' '}
                {r.priceRange}, ~{formatCost(r.estimatedCostUsd)} est.) — {r.specialty}
              </p>
            )
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <BedDouble className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Accommodation Suggestion</span>
          </div>
          {editing ? (
            <textarea
              rows={3}
              value={day.accommodationSuggestion}
              onChange={(e) =>
                onChange({ ...day, accommodationSuggestion: e.target.value })
              }
              aria-label={`Day ${day.dayNumber} accommodation suggestion`}
              className="w-full rounded-lg border border-[#38BDF8] px-2.5 py-1.5 text-xs text-slate-700"
            />
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed">
              {day.accommodationSuggestion}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <Train className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Transportation</span>
          </div>
          {editing ? (
            <textarea
              rows={3}
              value={day.transportationSuggestion}
              onChange={(e) =>
                onChange({ ...day, transportationSuggestion: e.target.value })
              }
              aria-label={`Day ${day.dayNumber} transportation suggestion`}
              className="w-full rounded-lg border border-[#38BDF8] px-2.5 py-1.5 text-xs text-slate-700"
            />
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed">
              {day.transportationSuggestion}
            </p>
          )}
        </div>
      </div>
    </article>
  );
};
