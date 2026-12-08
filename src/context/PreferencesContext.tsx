import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiGet, apiPost, apiPut } from '../services/api.ts';
import type { DbUser, ExchangeRatesData, UserProfile } from '../types/travel.ts';
import {
  DEFAULT_TRAVEL_PREFERENCES,
  normalizeProfilePreferences,
  type TravelPreferences,
} from '../shared/preferences.ts';
import { useAuth } from './AuthContext.tsx';

export interface SavePreferencesInput extends Partial<TravelPreferences> {
  displayName?: string;
  homeCity?: string;
  bio?: string;
  travelStyle?: string;
}

interface PreferencesContextValue {
  dbUser: DbUser | null;
  profile: UserProfile | null;
  preferences: TravelPreferences;
  loading: boolean;
  revision: number;
  fxRates: ExchangeRatesData | null;
  refreshPreferences: () => Promise<void>;
  savePreferences: (payload: SavePreferencesInput) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<TravelPreferences>({
    ...DEFAULT_TRAVEL_PREFERENCES,
  });
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [fxRates, setFxRates] = useState<ExchangeRatesData | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<ExchangeRatesData>('/api/currency/rates')
      .then((res) => {
        if (active) setFxRates(res);
      })
      .catch(() => {
        if (active) {
          setFxRates({
            available: false,
            base: 'USD',
            rates: null,
            fetchedAt: new Date().toISOString(),
            message: 'Live currency conversion rates are unavailable.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshPreferences = useCallback(async () => {
    if (!user) {
      setDbUser(null);
      setProfile(null);
      setPreferences({ ...DEFAULT_TRAVEL_PREFERENCES });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await apiGet<{ user: DbUser; profile: UserProfile | null }>('/api/profile', true);
      setDbUser(res.user);
      setProfile(res.profile);
      setPreferences(normalizeProfilePreferences(res.profile));
    } catch {
      // Keep safe defaults if profile endpoint transiently fails
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    void refreshPreferences();
  }, [authLoading, user?.uid, refreshPreferences]);

  const savePreferences = useCallback(async (payload: SavePreferencesInput) => {
    const res = await apiPut<{ user: DbUser; profile: UserProfile | null }>('/api/profile', payload);
    setDbUser(res.user);
    setProfile(res.profile);
    setPreferences(normalizeProfilePreferences(res.profile));
    setRevision((n) => n + 1);
  }, []);

  const resetPreferences = useCallback(async () => {
    const res = await apiPost<{ user: DbUser; profile: UserProfile | null }>(
      '/api/profile/reset',
      {}
    );
    setDbUser(res.user);
    setProfile(res.profile);
    setPreferences(normalizeProfilePreferences(res.profile));
    setRevision((n) => n + 1);
  }, []);

  return (
    <PreferencesContext.Provider
      value={{
        dbUser,
        profile,
        preferences,
        loading,
        revision,
        fxRates,
        refreshPreferences,
        savePreferences,
        resetPreferences,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
