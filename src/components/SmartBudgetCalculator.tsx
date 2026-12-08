import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Wallet } from 'lucide-react';
import type { BudgetBreakdown, ExchangeRatesData } from '../types/travel.ts';
import { NumericInput } from './NumericInput.tsx';
import {
  convertCurrencyToUsd,
  convertUsdToCurrency,
  formatMoney,
  getConversionContext,
  getCurrencySymbol,
} from '../utils/currency.ts';

interface SmartBudgetCalculatorProps {
  breakdown: BudgetBreakdown;
  totalBudget: number;
  travellersCount: number;
  currency?: string;
  fxRates?: ExchangeRatesData | null;
  editable?: boolean;
  onChange?: (next: BudgetBreakdown) => void;
}

const CATEGORY_META: Array<{
  key: keyof BudgetBreakdown;
  label: string;
  barColor: string;
  tip: string;
}> = [
  {
    key: 'transportation',
    label: 'Transportation',
    barColor: '#2563EB',
    tip: 'Compare regional rail passes or off-peak flights to reduce transit costs.',
  },
  {
    key: 'accommodation',
    label: 'Accommodation',
    barColor: '#0284C7',
    tip: 'Staying one transit stop outside the historic core typically saves 20–30%.',
  },
  {
    key: 'food',
    label: 'Food & Dining',
    barColor: '#38BDF8',
    tip: 'Pair local market lunches with one sit-down dinner per day.',
  },
  {
    key: 'activities',
    label: 'Activities & Entry',
    barColor: '#7DD3FC',
    tip: 'Bundle museum city passes and book timed landmark tickets directly.',
  },
  {
    key: 'shopping',
    label: 'Shopping',
    barColor: '#BAE6FD',
    tip: 'Set aside a capped souvenir allowance before browsing local markets.',
  },
  {
    key: 'other',
    label: 'Other & Contingency',
    barColor: '#94A3B8',
    tip: 'Keep a 5–10% buffer for SIM cards, local transit cards, and tips.',
  },
];

export const SmartBudgetCalculator: React.FC<SmartBudgetCalculatorProps> = ({
  breakdown,
  totalBudget,
  travellersCount,
  currency = 'USD',
  fxRates = null,
  editable = false,
  onChange,
}) => {
  const conv = getConversionContext(currency, fxRates);
  const displayCurrency = conv.canConvert ? conv.targetCurrency : 'USD';
  const rate = conv.canConvert && conv.rate ? conv.rate : 1;

  const totalEstimatedUsd =
    breakdown.transportation +
    breakdown.accommodation +
    breakdown.food +
    breakdown.activities +
    breakdown.shopping +
    breakdown.other;

  const totalEstimatedDisplay = convertUsdToCurrency(totalEstimatedUsd, rate);
  const safeTravellers = Math.max(1, travellersCount || 1);
  const perPersonDisplay = Math.round(totalEstimatedDisplay / safeTravellers);

  const canCompare = conv.canConvert;
  const remainingDisplay = canCompare ? Math.round(totalBudget - totalEstimatedDisplay) : null;
  const isOverBudget = remainingDisplay !== null && remainingDisplay < 0;

  const handleFieldChange = (key: keyof BudgetBreakdown, enteredDisplayVal: number) => {
    if (!onChange) return;
    const safeDisplayVal = Math.max(0, Math.round(enteredDisplayVal));
    const usdValue = conv.canConvert && conv.rate
      ? convertCurrencyToUsd(safeDisplayVal, conv.rate)
      : safeDisplayVal;
    onChange({
      ...breakdown,
      [key]: usdValue,
    });
  };

  const highestCategory = CATEGORY_META.reduce((prev, curr) =>
    breakdown[curr.key] > breakdown[prev.key] ? curr : prev
  );

  return (
    <div className="sky-card rounded-2xl border border-[#E0F2FE] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E0F2FE] flex items-center justify-center text-[#2563EB]">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#0F172A]">Smart Budget Calculator</h3>
            <p className="text-xs text-slate-500">
              Planning estimates ({displayCurrency}) · Not live booking quotes
              {conv.canConvert && conv.targetCurrency !== 'USD' && conv.rateLabel
                ? ` · ${conv.rateLabel}`
                : ''}
            </p>
            {conv.canConvert && conv.targetCurrency !== 'USD' && conv.timestamp && (
              <p className="text-[11px] text-slate-400">
                FX source: {conv.provider || 'Live FX'} · Updated {conv.timestamp}
              </p>
            )}
          </div>
        </div>

        {canCompare && remainingDisplay !== null ? (
          <div
            className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-lg ${
              isOverBudget ? 'bg-amber-50 text-amber-800' : 'bg-[#F0F9FF] text-[#0369A1]'
            }`}
          >
            {isOverBudget ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isOverBudget
                ? `Over target by ${formatMoney(Math.abs(remainingDisplay), conv.targetCurrency)} est.`
                : `Within budget (${formatMoney(remainingDisplay, conv.targetCurrency)} remaining est.)`}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>FX Conversion Unavailable</span>
          </div>
        )}
      </div>

      {!canCompare && conv.unavailableMessage && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
          {conv.unavailableMessage}
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
          <p className="text-xs text-slate-500">Estimated Total ({displayCurrency})</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono-num mt-1">
            {formatMoney(totalEstimatedDisplay, displayCurrency)}
          </p>
          {conv.targetCurrency !== 'USD' && conv.canConvert && (
            <p className="text-[11px] text-slate-400 font-mono-num mt-0.5">
              ≈ ${totalEstimatedUsd.toLocaleString()} USD est.
            </p>
          )}
        </div>
        <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
          <p className="text-xs text-slate-500">Est. Cost Per Person</p>
          <p className="text-2xl font-bold text-[#2563EB] font-mono-num mt-1">
            {formatMoney(perPersonDisplay, displayCurrency)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
          <p className="text-xs text-slate-500">Target Budget ({conv.targetCurrency})</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono-num mt-1">
            {formatMoney(totalBudget, conv.targetCurrency)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
          <p className="text-xs text-slate-500">Remaining Budget</p>
          {canCompare && remainingDisplay !== null ? (
            <p
              className={`text-2xl font-bold font-mono-num mt-1 ${
                isOverBudget ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatMoney(remainingDisplay, conv.targetCurrency)}
            </p>
          ) : (
            <p className="text-sm font-semibold text-amber-700 mt-2">
              FX rate needed ({conv.targetCurrency} vs USD)
            </p>
          )}
        </div>
      </div>

      {/* Visual Stacked Allocation Bar */}
      <div>
        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
          {CATEGORY_META.map((cat) => {
            const valUsd = breakdown[cat.key];
            const valDisplay = convertUsdToCurrency(valUsd, rate);
            const pct = totalEstimatedUsd > 0 ? (valUsd / totalEstimatedUsd) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={cat.key}
                style={{ width: `${pct}%`, backgroundColor: cat.barColor }}
                title={`${cat.label}: ${formatMoney(valDisplay, displayCurrency)} (${Math.round(pct)}%)`}
              />
            );
          })}
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="divide-y divide-slate-100">
        {CATEGORY_META.map((cat) => {
          const valUsd = breakdown[cat.key];
          const valDisplay = convertUsdToCurrency(valUsd, rate);
          const pct = totalEstimatedUsd > 0 ? Math.round((valUsd / totalEstimatedUsd) * 100) : 0;
          return (
            <div key={cat.key} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-3 w-3 rounded-sm shrink-0"
                  style={{ backgroundColor: cat.barColor }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A]">{cat.label}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{pct}% of estimated spend</p>
                </div>
              </div>

              {editable ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-slate-500">
                    {getCurrencySymbol(displayCurrency)}
                  </span>
                  <NumericInput
                    value={valDisplay}
                    min={0}
                    max={100_000_000}
                    fallback={0}
                    maxDigits={9}
                    commitEmptyAsZero
                    onValueChange={(nextVal) => handleFieldChange(cat.key, nextVal ?? 0)}
                    aria-label={`${cat.label} estimated cost in ${displayCurrency}`}
                    className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm font-mono-num text-[#0F172A] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
                  />
                </div>
              ) : (
                <span className="text-sm font-semibold text-[#0F172A] font-mono-num shrink-0">
                  {formatMoney(valDisplay, displayCurrency)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Optimization Guidance */}
      <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 flex items-start gap-3">
        <Info className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs text-slate-700 leading-relaxed space-y-1">
          <p className="font-semibold text-[#0F172A]">
            Budget Intelligence: Largest category is {highestCategory.label} (
            {formatMoney(convertUsdToCurrency(breakdown[highestCategory.key], rate), displayCurrency)}{' '}
            est.)
          </p>
          <p>
            {canCompare && remainingDisplay !== null
              ? isOverBudget
                ? `Your estimated plan exceeds your target by ${formatMoney(Math.abs(remainingDisplay), conv.targetCurrency)}. ${highestCategory.tip}`
                : `You have ${formatMoney(remainingDisplay, conv.targetCurrency)} buffer remaining. ${highestCategory.tip}`
              : highestCategory.tip}
          </p>
        </div>
      </div>
    </div>
  );
};
