import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { AuthProvider } from './context/AuthContext.tsx';
import { PreferencesProvider } from './context/PreferencesContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { WelcomeIntro } from './components/WelcomeIntro.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ExplorePage } from './pages/ExplorePage.tsx';
import { DestinationDetailPage } from './pages/DestinationDetailPage.tsx';
import { PlannerPage } from './pages/PlannerPage.tsx';
import { TripsPage } from './pages/TripsPage.tsx';
import { TripDetailPage } from './pages/TripDetailPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { SavedPlacesPage } from './pages/SavedPlacesPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import type { AppPage, Destination } from './types/travel.ts';

interface RouteState {
  page: AppPage;
  exploreQuery: string;
  exploreCategory: string;
  selectedSlug: string;
  selectedPlaceId: string | null;
  selectedTripId: number | null;
  plannerDest: string;
}

function parseUrlToState(pathname: string, search: string): RouteState {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  const base: RouteState = {
    page: 'home',
    exploreQuery: params.get('q') || '',
    exploreCategory: params.get('category') || 'All',
    selectedSlug: 'kyoto-japan',
    selectedPlaceId: null,
    selectedTripId: null,
    plannerDest: params.get('dest') || '',
  };

  if (cleanPath === '/' || cleanPath === '/home') {
    return { ...base, page: 'home' };
  }
  if (cleanPath === '/explore') {
    return { ...base, page: 'explore' };
  }
  if (cleanPath.startsWith('/destinations/place/')) {
    const placeId = decodeURIComponent(cleanPath.slice('/destinations/place/'.length));
    if (placeId) {
      return { ...base, page: 'destination', selectedPlaceId: placeId };
    }
  }
  if (cleanPath.startsWith('/destinations/')) {
    const slug = decodeURIComponent(cleanPath.slice('/destinations/'.length));
    if (slug) {
      return { ...base, page: 'destination', selectedSlug: slug, selectedPlaceId: null };
    }
  }
  if (cleanPath === '/planner') {
    return { ...base, page: 'planner' };
  }
  if (cleanPath === '/trips') {
    return { ...base, page: 'trips' };
  }
  if (cleanPath.startsWith('/trips/')) {
    const idRaw = cleanPath.slice('/trips/'.length);
    const idNum = Number(idRaw);
    if (Number.isInteger(idNum) && idNum > 0) {
      return { ...base, page: 'trip-detail', selectedTripId: idNum };
    }
    return { ...base, page: 'trips' };
  }
  if (cleanPath === '/assistant') {
    return { ...base, page: 'assistant' };
  }
  if (cleanPath === '/saved') {
    return { ...base, page: 'saved' };
  }
  if (cleanPath === '/auth' || cleanPath === '/login') {
    return { ...base, page: 'auth' };
  }
  if (cleanPath === '/profile') {
    return { ...base, page: 'profile' };
  }

  return base;
}

function buildUrlForPage(
  nextPage: AppPage,
  opts?: {
    exploreQuery?: string;
    exploreCategory?: string;
    selectedSlug?: string;
    selectedPlaceId?: string | null;
    selectedTripId?: number | null;
    plannerDest?: string;
  }
): string {
  switch (nextPage) {
    case 'home':
      return '/';
    case 'explore': {
      const p = new URLSearchParams();
      if (opts?.exploreQuery?.trim()) p.set('q', opts.exploreQuery.trim());
      if (opts?.exploreCategory && opts.exploreCategory !== 'All') {
        p.set('category', opts.exploreCategory);
      }
      const qs = p.toString();
      return qs ? `/explore?${qs}` : '/explore';
    }
    case 'destination':
      if (opts?.selectedPlaceId) {
        return `/destinations/place/${encodeURIComponent(opts.selectedPlaceId)}`;
      }
      return `/destinations/${encodeURIComponent(opts?.selectedSlug || 'kyoto-japan')}`;
    case 'planner': {
      const p = new URLSearchParams();
      if (opts?.plannerDest?.trim()) p.set('dest', opts.plannerDest.trim());
      const qs = p.toString();
      return qs ? `/planner?${qs}` : '/planner';
    }
    case 'trips':
      return '/trips';
    case 'trip-detail':
      return opts?.selectedTripId ? `/trips/${opts.selectedTripId}` : '/trips';
    case 'assistant':
      return '/assistant';
    case 'saved':
      return '/saved';
    case 'auth':
      return '/auth';
    case 'profile':
      return '/profile';
    default:
      return '/';
  }
}

function AppShell() {
  const initial = parseUrlToState(window.location.pathname, window.location.search);

  const [page, setPage] = useState<AppPage>(initial.page);
  const [exploreQuery, setExploreQuery] = useState(initial.exploreQuery);
  const [exploreCategory, setExploreCategory] = useState(initial.exploreCategory);
  const [selectedSlug, setSelectedSlug] = useState(initial.selectedSlug);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(initial.selectedPlaceId);
  const [selectedTripId, setSelectedTripId] = useState<number | null>(initial.selectedTripId);
  const [plannerDest, setPlannerDest] = useState(initial.plannerDest);
  const [plannerDestObj, setPlannerDestObj] = useState<Destination | null>(null);
  const [postAuthUrl, setPostAuthUrl] = useState<string>('/trips');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = parseUrlToState(window.location.pathname, window.location.search);
      setPage(next.page);
      setExploreQuery(next.exploreQuery);
      setExploreCategory(next.exploreCategory);
      setSelectedSlug(next.selectedSlug);
      setSelectedPlaceId(next.selectedPlaceId);
      setSelectedTripId(next.selectedTripId);
      setPlannerDest(next.plannerDest);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const pushRoute = useCallback(
    (
      nextPage: AppPage,
      overrides?: {
        exploreQuery?: string;
        exploreCategory?: string;
        selectedSlug?: string;
        selectedPlaceId?: string | null;
        selectedTripId?: number | null;
        plannerDest?: string;
        plannerDestObj?: Destination | null;
      }
    ) => {
      const nextEq = overrides?.exploreQuery !== undefined ? overrides.exploreQuery : exploreQuery;
      const nextEc =
        overrides?.exploreCategory !== undefined ? overrides.exploreCategory : exploreCategory;
      const nextSlug = overrides?.selectedSlug !== undefined ? overrides.selectedSlug : selectedSlug;
      const nextPlaceId =
        overrides?.selectedPlaceId !== undefined ? overrides.selectedPlaceId : selectedPlaceId;
      const nextTripId =
        overrides?.selectedTripId !== undefined ? overrides.selectedTripId : selectedTripId;
      const nextPlannerDest =
        overrides?.plannerDest !== undefined ? overrides.plannerDest : plannerDest;

      if (overrides?.exploreQuery !== undefined) setExploreQuery(nextEq);
      if (overrides?.exploreCategory !== undefined) setExploreCategory(nextEc);
      if (overrides?.selectedSlug !== undefined) setSelectedSlug(nextSlug);
      if (overrides?.selectedPlaceId !== undefined) setSelectedPlaceId(nextPlaceId);
      if (overrides?.selectedTripId !== undefined) setSelectedTripId(nextTripId);
      if (overrides?.plannerDest !== undefined) setPlannerDest(nextPlannerDest);
      if (overrides?.plannerDestObj !== undefined) setPlannerDestObj(overrides.plannerDestObj);

      const url = buildUrlForPage(nextPage, {
        exploreQuery: nextEq,
        exploreCategory: nextEc,
        selectedSlug: nextSlug,
        selectedPlaceId: nextPlaceId,
        selectedTripId: nextTripId,
        plannerDest: nextPlannerDest,
      });

      if (`${window.location.pathname}${window.location.search}` !== url) {
        window.history.pushState(null, '', url);
      }
      setPage(nextPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [exploreQuery, exploreCategory, selectedSlug, selectedPlaceId, selectedTripId, plannerDest]
  );

  const navigate = (nextPage: AppPage) => {
    if (nextPage === 'explore') {
      pushRoute('explore', { exploreQuery: '', exploreCategory: 'All' });
      return;
    }
    if (nextPage === 'planner') {
      pushRoute('planner', { plannerDest: '', plannerDestObj: null });
      return;
    }
    pushRoute(nextPage);
  };

  const handleRequireAuth = (returnUrl?: string) => {
    const rawTarget = returnUrl || `${window.location.pathname}${window.location.search}` || '/trips';
    const safeTarget =
      rawTarget.startsWith('/') && !rawTarget.startsWith('//') && rawTarget !== '/auth'
        ? rawTarget
        : '/trips';
    setPostAuthUrl(safeTarget);
    pushRoute('auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A]">
      <WelcomeIntro initialPath={window.location.pathname} />

      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar currentPage={page} onNavigate={navigate} />

      <main className="flex-1">
        <motion.div
          key={`${page}-${selectedSlug || ''}-${selectedPlaceId || ''}-${selectedTripId || ''}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
        {page === 'home' && (
          <HomePage
            onNavigate={navigate}
            onSearchDestinations={(q, category) => {
              pushRoute('explore', {
                exploreQuery: q,
                exploreCategory: category || 'All',
              });
            }}
            onOpenDestination={(slug) => {
              pushRoute('destination', { selectedSlug: slug, selectedPlaceId: null });
            }}
            onPlanDestination={(destName) => {
              pushRoute('planner', { plannerDest: destName, plannerDestObj: null });
            }}
          />
        )}

        {page === 'explore' && (
          <ExplorePage
            initialQuery={exploreQuery}
            initialCategory={exploreCategory}
            onOpenDestination={(slug) => {
              pushRoute('destination', { selectedSlug: slug, selectedPlaceId: null });
            }}
            onOpenExternalPlace={(placeId) => {
              pushRoute('destination', { selectedPlaceId: placeId });
            }}
            onPlanDestination={(destName) => {
              pushRoute('planner', { plannerDest: destName, plannerDestObj: null });
            }}
            onRequireAuth={() => handleRequireAuth('/explore')}
          />
        )}

        {page === 'destination' && (
          <DestinationDetailPage
            slug={selectedSlug}
            placeId={selectedPlaceId}
            onBack={() => navigate('explore')}
            onOpenExternalPlace={(placeId) => {
              pushRoute('destination', { selectedPlaceId: placeId });
            }}
            onPlanDestination={(destName, destObj) => {
              pushRoute('planner', {
                plannerDest: destName,
                plannerDestObj: destObj || null,
              });
            }}
            onRequireAuth={() =>
              handleRequireAuth(
                selectedPlaceId
                  ? `/destinations/place/${encodeURIComponent(selectedPlaceId)}`
                  : `/destinations/${encodeURIComponent(selectedSlug)}`
              )
            }
          />
        )}

        {page === 'planner' && (
          <PlannerPage
            prefillDestination={plannerDest}
            prefillDestObj={plannerDestObj}
            onTripSaved={(tripId) => {
              pushRoute('trip-detail', { selectedTripId: tripId });
            }}
            onRequireAuth={() => handleRequireAuth('/planner')}
          />
        )}

        {page === 'trips' && (
          <TripsPage
            onOpenTrip={(tripId) => {
              pushRoute('trip-detail', { selectedTripId: tripId });
            }}
            onNavigate={navigate}
            onRequireAuth={() => handleRequireAuth('/trips')}
          />
        )}

        {page === 'trip-detail' && selectedTripId !== null && (
          <TripDetailPage
            tripId={selectedTripId}
            onBack={() => navigate('trips')}
            onPlanSimilar={(destName) => {
              pushRoute('planner', { plannerDest: destName, plannerDestObj: null });
            }}
            onRequireAuth={() => handleRequireAuth(`/trips/${selectedTripId}`)}
          />
        )}

        {page === 'assistant' && (
          <AssistantPage
            onNavigate={navigate}
            onRequireAuth={() => handleRequireAuth('/assistant')}
          />
        )}

        {page === 'saved' && (
          <SavedPlacesPage
            onOpenDestination={(slug) => {
              pushRoute('destination', { selectedSlug: slug, selectedPlaceId: null });
            }}
            onPlanDestination={(destName) => {
              pushRoute('planner', { plannerDest: destName, plannerDestObj: null });
            }}
            onNavigate={navigate}
            onRequireAuth={() => handleRequireAuth('/saved')}
          />
        )}

        {page === 'auth' && (
          <AuthPage
            onSuccess={() => {
              const rawTarget = postAuthUrl || '/trips';
              const safeTarget =
                rawTarget.startsWith('/') && !rawTarget.startsWith('//') ? rawTarget : '/trips';
              const parsedUrl = new URL(safeTarget, window.location.origin);
              const targetUrl = `${parsedUrl.pathname}${parsedUrl.search}`;
              const next = parseUrlToState(parsedUrl.pathname, parsedUrl.search);
              if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
                window.history.pushState(null, '', targetUrl);
              }
              setExploreQuery(next.exploreQuery);
              setExploreCategory(next.exploreCategory);
              setSelectedSlug(next.selectedSlug);
              setSelectedPlaceId(next.selectedPlaceId);
              setSelectedTripId(next.selectedTripId);
              setPlannerDest(next.plannerDest);
              setPage(next.page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {page === 'profile' && (
          <ProfilePage
            onNavigate={navigate}
            onRequireAuth={() => handleRequireAuth('/profile')}
          />
        )}
        </motion.div>
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <PreferencesProvider>
          <AppShell />
        </PreferencesProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
