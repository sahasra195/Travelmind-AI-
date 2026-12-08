import React, { useEffect, useState } from 'react';
import { Bookmark, Compass, Lock, Trash2 } from 'lucide-react';
import { apiDelete, apiGet } from '../services/api.ts';
import type { AppPage, SavedPlace } from '../types/travel.ts';
import { DestinationVisual } from '../components/DestinationVisual.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface SavedPlacesPageProps {
  onOpenDestination: (slug: string) => void;
  onPlanDestination: (destinationName: string) => void;
  onNavigate: (page: AppPage) => void;
  onRequireAuth?: () => void;
}

export const SavedPlacesPage: React.FC<SavedPlacesPageProps> = ({
  onOpenDestination,
  onPlanDestination,
  onNavigate,
  onRequireAuth,
}) => {
  const { user, loading: authLoading } = useAuth();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    apiGet<{ savedPlaces: SavedPlace[] }>('/api/saved-places', true)
      .then((res) => setPlaces(res.savedPlaces))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load saved places.')
      )
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  const handleRemove = async (id: number) => {
    try {
      await apiDelete(`/api/saved-places/${id}`);
      setPlaces((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not remove saved place.');
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">
          Sign In to View Saved Places
        </h1>
        <p className="text-sm text-slate-600">
          Keep track of favorite destinations and must-visit attractions across devices.
        </p>
        <button
          type="button"
          onClick={() => (onRequireAuth ? onRequireAuth() : onNavigate('auth'))}
          className="px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#2563EB]">Favourites Vault</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
            Saved Places
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Destinations and tourist attractions you bookmarked while exploring.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('explore')}
          className="px-4 py-2.5 rounded-xl bg-[#F0F9FF] text-[#2563EB] text-xs font-semibold hover:bg-[#E0F2FE] self-start sm:self-auto"
        >
          Discover More Destinations
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : places.length === 0 ? (
        <div className="sky-card rounded-3xl border border-[#E0F2FE] p-12 text-center space-y-4">
          <Bookmark className="h-8 w-8 text-[#38BDF8] mx-auto" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0F172A]">No saved places yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Browse Explore Destinations and save your favorite cities or landmarks to launch a trip
            plan in one click.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
          >
            Explore Destinations
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {places.map((place) => (
            <article
              key={place.id}
              className="sky-card rounded-2xl border border-[#E0F2FE] overflow-hidden flex flex-col"
            >
              {place.destinationSlug ? (
                <button
                  type="button"
                  onClick={() => onOpenDestination(place.destinationSlug!)}
                  className="text-left block w-full"
                >
                  <DestinationVisual
                    imageUrl={place.imageUrl}
                    name={place.placeName}
                    country={place.countryOrCity}
                    className="h-44 w-full"
                  />
                </button>
              ) : (
                <DestinationVisual
                  imageUrl={place.imageUrl}
                  name={place.placeName}
                  country={place.countryOrCity}
                  className="h-44 w-full"
                />
              )}
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-[#2563EB] font-medium capitalize">
                    {place.placeType} · {place.countryOrCity}
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    {place.destinationSlug ? (
                      <button
                        type="button"
                        onClick={() => onOpenDestination(place.destinationSlug!)}
                        className="hover:text-[#2563EB] text-left"
                      >
                        {place.placeName}
                      </button>
                    ) : (
                      place.placeName
                    )}
                  </h2>
                  {place.notes && <p className="text-xs text-slate-600 line-clamp-2">{place.notes}</p>}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleRemove(place.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                  <div className="flex items-center gap-2">
                    {place.destinationSlug && (
                      <button
                        type="button"
                        onClick={() => onOpenDestination(place.destinationSlug!)}
                        className="px-3 py-1.5 rounded-lg bg-[#F0F9FF] text-[#0369A1] text-xs font-semibold hover:bg-[#E0F2FE]"
                      >
                        View Guide
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onPlanDestination(
                          place.placeType === 'destination' ? place.placeName : place.countryOrCity
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
                    >
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Plan Trip</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
