import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '../services/api.ts';
import type {
  BudgetBreakdown,
  DayPlan,
  Trip,
  TripMemory,
  WeatherData,
} from '../types/travel.ts';
import { SmartBudgetCalculator } from '../components/SmartBudgetCalculator.tsx';
import { DestinationMap } from '../components/DestinationMap.tsx';
import { WeatherWidget } from '../components/WeatherWidget.tsx';
import { DayItineraryCard } from '../components/DayItineraryCard.tsx';
import { NumericInput } from '../components/NumericInput.tsx';
import { TripProgressBar } from '../components/TripProgressBar.tsx';
import { downloadItineraryPdf } from '../utils/pdfExport.ts';
import { formatUsdEstimateInCurrency } from '../utils/currency.ts';
import { isSafeDataImageUrl } from '../utils/urlValidation.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';

interface TripDetailPageProps {
  tripId: number;
  onBack: () => void;
  onPlanSimilar: (destinationName: string) => void;
  onRequireAuth: () => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1000;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed reading file'));
    reader.readAsDataURL(file);
  });
}

export const TripDetailPage: React.FC<TripDetailPageProps> = ({
  tripId,
  onBack,
  onPlanSimilar,
  onRequireAuth,
}) => {
  const { user, loading: authLoading } = useAuth();
  const { fxRates } = usePreferences();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [days, setDays] = useState<DayPlan[]>([]);
  const [memories, setMemories] = useState<TripMemory[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [deletingMemoryId, setDeletingMemoryId] = useState<number | null>(null);
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);
  const [confirmDeleteMemoryId, setConfirmDeleteMemoryId] = useState<number | null>(null);

  // Memory form state
  const [noteTitle, setNoteTitle] = useState('');
  const [journalEntry, setJournalEntry] = useState('');
  const [actualSpent, setActualSpent] = useState<number | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [savingMemory, setSavingMemory] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    apiGet<{ trip: Trip; days: DayPlan[]; memories: TripMemory[] }>(`/api/trips/${tripId}`, true)
      .then((res) => {
        if (!active) return;
        setTrip(res.trip);
        setDays(res.days);
        setMemories(res.memories);

        if (
          typeof res.trip.destinationLat === 'number' &&
          typeof res.trip.destinationLng === 'number'
        ) {
          apiGet<{ weather: WeatherData }>(
            `/api/weather?lat=${res.trip.destinationLat}&lng=${res.trip.destinationLng}`
          )
            .then((w) => active && setWeather(w.weather))
            .catch(() => active && setWeather(null));
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load trip details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tripId, user, authLoading]);

  const handleStatusChange = async (newStatus: Trip['status']) => {
    if (!trip || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await apiPatch<{ trip: Trip }>(`/api/trips/${trip.id}`, {
        status: newStatus,
        manualStatusOverride: true,
      });
      setTrip((prev) => (prev ? { ...prev, ...res.trip } : res.trip));
      setFeedback(`Trip status updated to ${newStatus}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!trip || savingEdit) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await apiPatch<{ trip: Trip; days?: DayPlan[] }>(`/api/trips/${trip.id}`, {
        title: trip.title,
        overview: trip.overview,
        totalBudget: trip.totalBudget,
        budgetBreakdown: trip.budgetBreakdown,
        days,
      });
      setTrip((prev) => (prev ? { ...prev, ...res.trip } : res.trip));
      if (res.days) setDays(res.days);
      setEditing(false);
      setFeedback('Trip itinerary and budget updates saved to PostgreSQL.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTrip = async () => {
    if (!trip || deletingTrip) return;
    setDeletingTrip(true);
    try {
      await apiDelete(`/api/trips/${trip.id}`);
      onBack();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete trip.');
      setDeletingTrip(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPEG, PNG, or WebP images are supported.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Please select an image smaller than 10 MB.');
      e.target.value = '';
      return;
    }
    try {
      setError(null);
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip || !noteTitle.trim() || !journalEntry.trim()) return;
    setSavingMemory(true);
    setError(null);

    try {
      const res = await apiPost<{ memory: TripMemory }>(`/api/trips/${trip.id}/memories`, {
        noteTitle: noteTitle.trim(),
        journalEntry: journalEntry.trim(),
        photoDataUrl,
        photoCaption: photoCaption.trim() || null,
        actualSpentUsd: actualSpent,
      });
      setMemories((prev) => [res.memory, ...prev]);
      setNoteTitle('');
      setJournalEntry('');
      setActualSpent(null);
      setPhotoCaption('');
      setPhotoDataUrl(null);
      setFeedback('Travel memory added to this trip.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save travel memory.');
    } finally {
      setSavingMemory(false);
    }
  };

  const handleDeleteMemory = async (memoryId: number) => {
    if (!trip || deletingMemoryId !== null) return;
    setDeletingMemoryId(memoryId);
    try {
      await apiDelete(`/api/trips/${trip.id}/memories/${memoryId}`);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete memory.');
    } finally {
      setDeletingMemoryId(null);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">
          Sign In to View This Trip
        </h1>
        <p className="text-sm text-slate-600">
          Your saved itineraries, budget breakdowns, and personal travel memories are private to your account.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  if (loading || authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-slate-100 rounded" />
        <div className="h-44 rounded-3xl bg-[#E0F2FE]" />
        <div className="h-80 rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-rose-600">{error}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
        >
          Back to My Trips
        </button>
      </div>
    );
  }

  if (!trip) return null;

  const updateBudget = (next: BudgetBreakdown) => {
    const sum =
      next.transportation +
      next.accommodation +
      next.food +
      next.activities +
      next.shopping +
      next.other;
    setTrip({ ...trip, budgetBreakdown: next, estimatedTotalUsd: sum });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to My Trips</span>
      </button>

      {feedback && (
        <div role="status" className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 text-sm text-[#0369A1] flex items-center justify-between">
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

      {/* Header Card */}
      <div className="sky-card rounded-3xl border border-[#E0F2FE] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold text-[#2563EB]">
              {trip.startingLocation} → {trip.destinationName} · {trip.departureDate} to{' '}
              {trip.returnDate} · {trip.travellersCount} Traveller(s) · {trip.travelType}
            </p>
            {editing ? (
              <input
                type="text"
                value={trip.title}
                onChange={(e) => setTrip({ ...trip, title: e.target.value })}
                className="w-full rounded-xl border border-[#38BDF8] px-3 py-2 font-display text-2xl font-bold text-[#0F172A]"
              />
            ) : (
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                {trip.title}
              </h1>
            )}
            {editing ? (
              <textarea
                rows={3}
                value={trip.overview}
                onChange={(e) => setTrip({ ...trip, overview: e.target.value })}
                className="w-full rounded-xl border border-[#38BDF8] px-3 py-2 text-sm text-slate-700"
              />
            ) : (
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{trip.overview}</p>
            )}
            <p className="text-xs text-slate-500 pt-1">
              Preferences: {trip.language || 'English'} · {trip.explanationStyle || 'Standard'} style ·{' '}
              {trip.travelPace || 'Balanced'} pace · {trip.budgetCategory || 'Moderate'} budget ·{' '}
              {trip.foodPref} · {trip.accommodationPref}
              {trip.accessibilityOptions && trip.accessibilityOptions.length > 0
                ? ` · ${trip.accessibilityOptions.join(', ')}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={trip.status}
              disabled={updatingStatus}
              onChange={(e) => handleStatusChange(e.target.value as Trip['status'])}
              aria-label="Trip status"
              className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2 text-xs font-semibold text-[#0369A1] disabled:opacity-60"
            >
              <option value="planned">Status: Planned</option>
              <option value="ongoing">Status: Ongoing</option>
              <option value="completed">Status: Completed</option>
              <option value="saved">Status: Saved for Later</option>
              <option value="cancelled">Status: Cancelled</option>
            </select>

            {editing ? (
              <button
                type="button"
                onClick={handleSaveEdits}
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingEdit ? 'Saving...' : 'Save Changes'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC]"
              >
                <Edit3 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                downloadItineraryPdf({
                  title: trip.title,
                  startingLocation: trip.startingLocation,
                  destinationName: trip.destinationName,
                  departureDate: trip.departureDate,
                  returnDate: trip.returnDate,
                  travellersCount: trip.travellersCount,
                  travelType: trip.travelType,
                  totalBudget: trip.totalBudget,
                  currency: trip.currency,
                  estimatedTotalUsd: trip.estimatedTotalUsd,
                  overview: trip.overview,
                  budgetBreakdown: trip.budgetBreakdown,
                  travelTips: trip.travelTips,
                  days,
                  fxRates,
                  language: trip.language,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC]"
            >
              <Download className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => onPlanSimilar(trip.destinationName)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Plan Similar Trip</span>
            </button>

            {confirmDeleteTrip ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrip(false)}
                  className="text-xs font-semibold text-slate-600 px-1.5 py-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingTrip}
                  onClick={handleDeleteTrip}
                  className="text-xs font-semibold bg-rose-600 text-white px-2.5 py-1 rounded-lg hover:bg-rose-700 disabled:opacity-60"
                >
                  {deletingTrip ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteTrip(true)}
                aria-label="Delete trip"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Feature 1: Read-only Trip Progress Bar */}
        <TripProgressBar trip={trip} />
      </div>

      {/* Budget & Map Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7">
          <SmartBudgetCalculator
            breakdown={trip.budgetBreakdown}
            totalBudget={trip.totalBudget}
            travellersCount={trip.travellersCount}
            currency={trip.currency}
            fxRates={fxRates}
            editable={editing}
            onChange={updateBudget}
          />
        </div>
        <div className="lg:col-span-5 space-y-6">
          {typeof trip.destinationLat === 'number' && typeof trip.destinationLng === 'number' && (
            <DestinationMap
              center={{ lat: trip.destinationLat, lng: trip.destinationLng }}
              title={trip.destinationName}
              heightClass="h-72"
            />
          )}
          <WeatherWidget weather={weather} locationName={trip.destinationName} />
        </div>
      </div>

      {/* Recent Trips Feature: Travel Memories, Photos & Notes */}
      <section className="sky-card rounded-3xl border border-[#E0F2FE] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#2563EB]">Travel Journal & Archive</p>
            <h2 className="font-display text-2xl font-bold text-[#0F172A]">
              Trip Memories & Personal Notes
            </h2>
          </div>
          {trip.status !== 'completed' && (
            <button
              type="button"
              onClick={() => handleStatusChange('completed')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Mark Trip as Completed</span>
            </button>
          )}
        </div>

        <form onSubmit={handleAddMemory} className="rounded-2xl bg-[#F8FAFC] border border-slate-100 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Memory title (e.g. Sunrise at Fushimi Inari)"
              className="md:col-span-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
            />
            <NumericInput
              value={actualSpent}
              min={0}
              max={1_000_000}
              maxDigits={7}
              allowEmpty
              onValueChange={(nextVal) => setActualSpent(nextVal)}
              placeholder="Actual spent (USD, optional)"
              aria-label="Actual spent in USD (optional)"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono-num focus:outline-none focus:border-[#38BDF8]"
            />
          </div>

          <textarea
            rows={3}
            required
            value={journalEntry}
            onChange={(e) => setJournalEntry(e.target.value)}
            placeholder="Write your personal travel notes, highlights, or tips for next time..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] cursor-pointer hover:bg-[#F0F9FF]">
                <Camera className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <span>{photoDataUrl ? 'Change Photo' : 'Attach Travel Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {photoDataUrl && (
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Photo caption (optional)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={savingMemory}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{savingMemory ? 'Saving...' : 'Save Memory'}</span>
            </button>
          </div>
        </form>

        {memories.length === 0 ? (
          <p className="text-sm text-slate-500">
            No personal travel notes or photos saved for this trip yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {memories.map((mem) => (
              <article
                key={mem.id}
                className="rounded-2xl border border-[#E0F2FE] bg-white overflow-hidden flex flex-col"
              >
                {mem.photoDataUrl && isSafeDataImageUrl(mem.photoDataUrl) && (
                  <img
                    src={mem.photoDataUrl}
                    alt={mem.photoCaption || mem.noteTitle}
                    className="h-48 w-full object-cover"
                  />
                )}
                <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#0F172A]">
                        {mem.noteTitle}
                      </h3>
                      {confirmDeleteMemoryId === mem.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMemoryId(null)}
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteMemoryId(null);
                              void handleDeleteMemory(mem.id);
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:underline"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMemoryId(mem.id)}
                          aria-label="Delete memory"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {mem.photoCaption && (
                      <p className="text-xs text-[#2563EB]">{mem.photoCaption}</p>
                    )}
                    <p className="text-sm text-slate-600 leading-relaxed">{mem.journalEntry}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono-num">
                    <span>{new Date(mem.createdAt).toLocaleDateString()}</span>
                    {mem.actualSpentUsd !== null && (
                      <span className="text-[#0F172A] font-semibold">
                        Actual spent:{' '}
                        {
                          formatUsdEstimateInCurrency(mem.actualSpentUsd, trip.currency, fxRates)
                            .formatted
                        }
                        {trip.currency !== 'USD'
                          ? ` ($${mem.actualSpentUsd.toLocaleString()} USD)`
                          : ''}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Saved Day-Wise Itinerary */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">Saved Itinerary</h2>
          {editing && (
            <button
              type="button"
              onClick={handleSaveEdits}
              disabled={savingEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{savingEdit ? 'Saving...' : 'Save Itinerary Changes'}</span>
            </button>
          )}
        </div>
        <div className="space-y-5">
          {days.map((day, idx) => (
            <DayItineraryCard
              key={day.dayNumber}
              day={day}
              editing={editing}
              currency={trip.currency}
              fxRates={fxRates}
              onChange={(updatedDay) =>
                setDays((prev) =>
                  prev.map((d, dIdx) => (dIdx === idx ? updatedDay : d))
                )
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
};
