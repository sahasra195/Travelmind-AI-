import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CalendarCheck,
  Compass,
  Globe2,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { apiGet } from '../services/api.ts';
import type { AppPage, Destination } from '../types/travel.ts';
import { DestinationVisual } from '../components/DestinationVisual.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import { formatUsdEstimateInCurrency } from '../utils/currency.ts';

const TravelGlobe3D = lazy(() => import('../components/TravelGlobe3D.tsx'));

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onSearchDestinations: (query: string, category?: string) => void;
  onOpenDestination: (slug: string) => void;
  onPlanDestination: (destinationName: string) => void;
}

const TRAVEL_CATEGORIES = [
  { label: 'Solo', detail: 'Flexible pace & safe transit' },
  { label: 'Family', detail: 'Kid-friendly pacing & stays' },
  { label: 'Couple', detail: 'Scenic escapes & dining' },
  { label: 'Adventure', detail: 'Trails, peaks & outdoor routes' },
  { label: 'Beach', detail: 'Coastal bays & island ferries' },
  { label: 'Budget-Friendly', detail: 'High-value daily budgets' },
  { label: 'Historical', detail: 'Heritage quarters & museums' },
  { label: 'Nature', detail: 'National parks & alpine lakes' },
];

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Elena Rostova',
    role: 'Product Designer · Sample Traveller Story',
    route: '7-day Kyoto & Uji solo trip',
    quote:
      'TravelMind AI balanced morning temple visits with realistic daily meal and rail estimates so I stayed $210 under my $1,800 budget.',
  },
  {
    name: 'Marcus & Priya Patel',
    role: 'Family of Four · Sample Traveller Story',
    route: '5-day Banff National Park trip',
    quote:
      'Having morning, afternoon, and evening pacing built specifically around two kids made every park shuttle and lakeside stop effortless.',
  },
  {
    name: 'Daniel Cho',
    role: 'Software Engineer · Sample Traveller Story',
    route: '6-day Lisbon & Sintra getaway',
    quote:
      'Exporting the full day-wise itinerary as a PDF and revisiting actual spending notes in My Trips kept our group trip completely organized.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onSearchDestinations,
  onOpenDestination,
  onPlanDestination,
}) => {
  const { preferences, fxRates } = usePreferences();
  const [heroSearch, setHeroSearch] = useState('');
  const [featured, setFeatured] = useState<Destination[]>([]);
  const [globeDestinations, setGlobeDestinations] = useState<Destination[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [globeMounted, setGlobeMounted] = useState(false);
  const globeSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<{ destinations: Destination[] }>('/api/destinations?featured=true&limit=6')
      .then((res) => {
        if (!active) return;
        setFeatured(res.destinations.slice(0, 6));
      })
      .catch(() => {
        if (active) setFeatured([]);
      })
      .finally(() => {
        if (active) setLoadingFeatured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Lazy-activate 3D globe data and Three.js chunk only once scrolled near the spotlight section (or clicked)
  useEffect(() => {
    const el = globeSectionRef.current;
    if (!el || globeMounted) return;
    if (typeof IntersectionObserver === 'undefined') {
      setGlobeMounted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setGlobeMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [globeMounted]);

  useEffect(() => {
    if (!globeMounted || globeDestinations.length > 0) return;
    let active = true;
    apiGet<{ destinations: Destination[] }>('/api/destinations?limit=36&page=1')
      .then((res) => {
        if (active) setGlobeDestinations(res.destinations || []);
      })
      .catch(() => {
        // Fallback to featured destinations if needed
      });
    return () => {
      active = false;
    };
  }, [globeMounted, globeDestinations.length]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!heroSearch.trim()) {
      onNavigate('explore');
      return;
    }
    onSearchDestinations(heroSearch.trim());
  };

  return (
    <div className="space-y-24 pb-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F0F9FF] via-white to-white pt-10 pb-12 lg:pt-16 lg:pb-16 border-b border-[#E0F2FE]">
        {/* Subtle Ambient Travel Arc Accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 420"
          className="pointer-events-none absolute inset-x-0 top-0 w-full h-96 opacity-45"
          preserveAspectRatio="none"
        >
          <path
            d="M-40,300 Q320,90 660,240 T1240,120"
            fill="none"
            stroke="#BAE6FD"
            strokeWidth="1.4"
            strokeDasharray="6 6"
          />
          <path
            d="M120,360 Q480,180 860,290 T1260,210"
            fill="none"
            stroke="#E0F2FE"
            strokeWidth="1.2"
          />
        </svg>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center space-y-6"
            >
              <p className="text-sm font-semibold text-[#2563EB]">
                TravelMind AI · Intelligent Trip Architecture
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[#0F172A] leading-[1.08]">
                Your Journey. Your Budget. Your Intelligence.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Discover verified global destinations, generate personalised day-wise itineraries
                powered by Gemini AI, calculate transparent category budgets, and manage every
                upcoming or completed trip in one clean workspace.
              </p>

              {/* Destination Search Bar */}
              <form
                onSubmit={handleHeroSearchSubmit}
                className="flex flex-col sm:flex-row gap-2.5 bg-white p-2 rounded-2xl border border-[#BAE6FD] shadow-sm max-w-xl focus-within:border-[#38BDF8] focus-within:ring-2 focus-within:ring-[#E0F2FE] transition-shadow"
              >
                <div className="relative flex-1 flex items-center">
                  <Search className="h-4 w-4 text-slate-400 ml-3 shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    value={heroSearch}
                    onChange={(e) => setHeroSearch(e.target.value)}
                    placeholder="Search Kyoto, Swiss Alps, Santorini, Bali..."
                    aria-label="Search destinations"
                    className="w-full pl-2.5 pr-3 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none bg-transparent"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  Search Destinations
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#38BDF8] text-[#0F172A] text-sm font-bold hover:bg-[#0EA5E9] hover:text-white active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  <span>Start Planning</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white border border-[#BAE6FD] text-[#0F172A] text-sm font-semibold hover:bg-[#F0F9FF] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  <span>Explore Destinations</span>
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.44, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="depth-card group relative h-72 sm:h-96 lg:h-full min-h-[380px] rounded-3xl overflow-hidden shadow-lg border border-[#E0F2FE]">
                <img
                  src="/src/assets/images/hero_coastal_voyage_1796288543036.jpg"
                  alt="Mediterranean coastal cliffs overlooking clear sky-blue waters"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:transform-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/75 via-[#0F172A]/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
                  <div>
                    <p className="text-xs font-medium text-[#BAE6FD]">
                      Featured Mediterranean Route · Est. ~
                      {
                        formatUsdEstimateInCurrency(
                          270,
                          preferences.preferredCurrency,
                          fxRates
                        ).formatted
                      }
                      /day
                    </p>
                    <p className="font-display text-xl font-bold mt-0.5">
                      Amalfi Coast & Positano Cliff Trail
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlanDestination('Amalfi Coast, Italy')}
                    className="px-4 py-2 rounded-xl bg-white text-[#0F172A] text-xs font-bold hover:bg-[#E0F2FE] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    Plan This Route
                  </button>
                </div>
              </div>
            </motion.div>
          </div>

          {/* 4-column Value Strip below Hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
            {[
              { tag: 'AI Planning Engine', title: 'Day-Wise Structured Plans' },
              { tag: 'Financial Clarity', title: '6-Category Budget Model' },
              { tag: 'Spatial & Weather Context', title: 'Maps & Live Conditions' },
              { tag: 'Lifecycle Tracking', title: 'Upcoming to Memories' },
            ].map((item, idx) => (
              <motion.div
                key={item.tag}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.14 + idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl bg-white border border-[#E0F2FE] p-5 shadow-xs"
              >
                <p className="text-xs text-slate-500">{item.tag}</p>
                <p className="font-display text-lg font-bold text-[#0F172A] mt-1">{item.title}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Popular Travel Categories */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#2563EB]">Curated Discovery</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
              Popular Travel Categories
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-sm font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Browse all filters
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {TRAVEL_CATEGORIES.map((cat, idx) => (
            <motion.button
              key={cat.label}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.28, delay: idx * 0.03 }}
              onClick={() => onSearchDestinations('', cat.label)}
              className="sky-card-hover text-left rounded-2xl border border-[#E0F2FE] p-5 group"
            >
              <p className="font-display text-base font-bold text-[#0F172A] group-hover:text-[#2563EB] transition-colors">
                {cat.label}
              </p>
              <p className="text-xs text-slate-500 mt-1">{cat.detail}</p>
            </motion.button>
          ))}
        </div>
      </motion.section>

      {/* Featured Destinations */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#2563EB]">Destination Intelligence</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
              Featured Destinations
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Explore full catalog</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loadingFeatured ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-[#E0F2FE] overflow-hidden animate-pulse">
                <div className="h-52 bg-[#E0F2FE]" />
                <div className="p-5 space-y-3">
                  <div className="h-4 w-1/2 bg-slate-100 rounded" />
                  <div className="h-5 w-3/4 bg-slate-100 rounded" />
                  <div className="h-4 w-full bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featured.map((dest, idx) => (
              <motion.article
                key={dest.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                className="sky-card-hover rounded-2xl border border-[#E0F2FE] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onOpenDestination(dest.slug)}
                  className="text-left focus-visible:outline-none group"
                >
                  <DestinationVisual
                    imageUrl={dest.imageUrl}
                    name={dest.name}
                    country={dest.country}
                    latitude={dest.latitude}
                    longitude={dest.longitude}
                    className="h-52 w-full"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500">
                      {dest.country} · {dest.region} ·{' '}
                      <span className="font-mono-num text-[#2563EB] font-medium">
                        ~
                        {
                          formatUsdEstimateInCurrency(
                            dest.avgDailyCostUsd,
                            preferences.preferredCurrency,
                            fxRates
                          ).formatted
                        }
                        /day est.
                      </span>
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#0F172A]">
                      <button
                        type="button"
                        onClick={() => onOpenDestination(dest.slug)}
                        className="hover:text-[#2563EB] text-left"
                      >
                        {dest.name}
                      </button>
                    </h3>
                    <p className="text-sm text-slate-600 line-clamp-2">{dest.tagline}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 truncate">
                      Best: {dest.bestTimeToVisit}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDestination(dest.slug)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
                    >
                      View Guide
                    </button>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </motion.section>

      {/* Feature 4: Lazy-Loaded Interactive 3D World Travel Spotlight */}
      <div
        ref={globeSectionRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        {globeMounted && (globeDestinations.length > 0 || featured.length > 0) ? (
          <Suspense
            fallback={
              <div className="sky-card rounded-3xl border border-[#BAE6FD] h-[420px] flex flex-col items-center justify-center gap-3 bg-[#F8FAFC]">
                <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" aria-hidden="true" />
                <p className="text-xs font-medium text-slate-600">
                  Loading interactive 3D world explorer...
                </p>
              </div>
            }
          >
            <TravelGlobe3D
              destinations={globeDestinations.length > 0 ? globeDestinations : featured}
              onOpenDestination={onOpenDestination}
              onPlanDestination={onPlanDestination}
              title="Explore the World in 3D"
              subtitle="Spin the interactive Earth globe, tap destination pins across 6 continents, and jump directly to curated city guides or AI itineraries."
            />
          </Suspense>
        ) : (
          <div className="sky-card rounded-3xl border border-[#BAE6FD] p-8 flex flex-col sm:flex-row items-center justify-between gap-5 bg-gradient-to-r from-[#F0F9FF] to-white">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wide text-[#2563EB] flex items-center gap-1.5">
                <Globe2 className="h-4 w-4" aria-hidden="true" />
                <span>Interactive 3D Experience</span>
              </p>
              <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                Explore the World in 3D
              </h2>
              <p className="text-sm text-slate-600">
                Launch our interactive 3D globe to inspect verified destination markers and budgets worldwide.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGlobeMounted(true)}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] shrink-0"
            >
              Launch 3D Globe
            </button>
          </div>
        )}
      </div>

      {/* How It Works & Why Choose TravelMind AI */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#F8FAFC] border-y border-[#E0F2FE] py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="space-y-8">
            <div>
              <p className="text-sm font-semibold text-[#2563EB]">Workflow</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                How TravelMind AI Works
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="sky-card-hover rounded-2xl bg-white border border-[#E0F2FE] p-6 space-y-3">
                <p className="text-xs font-mono-num font-semibold text-[#2563EB]">01. Configure</p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Define Dates, Group & Budget
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Enter your origin, destination, adults and children count, preferred transit,
                  stay tier, dining style, and target budget.
                </p>
              </div>
              <div className="sky-card-hover rounded-2xl bg-white border border-[#E0F2FE] p-6 space-y-3">
                <p className="text-xs font-mono-num font-semibold text-[#2563EB]">02. Synthesize</p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Gemini Builds Your Itinerary
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Receive structured morning, afternoon, and evening activities, local restaurants,
                  cost estimates, and export-ready PDF schedules.
                </p>
              </div>
              <div className="sky-card-hover rounded-2xl bg-white border border-[#E0F2FE] p-6 space-y-3">
                <p className="text-xs font-mono-num font-semibold text-[#2563EB]">03. Archive</p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Track Trips & Travel Memories
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Trips transition automatically across Upcoming, Ongoing, and Recent history,
                  where you can attach photos and personal notes.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-8">
            <div>
              <p className="text-sm font-semibold text-[#2563EB]">Built for Clarity</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                Why Choose TravelMind AI
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="space-y-2">
                <Sparkles className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Structured AI Planning
                </h3>
                <p className="text-sm text-slate-600">
                  Editable day-by-day itineraries tailored to solo, couple, family, or friend groups.
                </p>
              </div>
              <div className="space-y-2">
                <Wallet className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Honest Budget Modeling
                </h3>
                <p className="text-sm text-slate-600">
                  Category breakdowns clearly separate planning estimates from confirmed bookings.
                </p>
              </div>
              <div className="space-y-2">
                <MapPin className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Maps & Live Weather
                </h3>
                <p className="text-sm text-slate-600">
                  Pinpoint destination coordinates, nearby attractions, and real weather forecasts.
                </p>
              </div>
              <div className="space-y-2">
                <ShieldCheck className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Private Trip Vault
                </h3>
                <p className="text-sm text-slate-600">
                  Authenticated PostgreSQL storage keeps your trips, notes, and saved places private.
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Sample Testimonials */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div>
          <p className="text-sm font-semibold text-[#2563EB]">
            Sample Traveller Feedback (Illustrative Examples)
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
            Designed Around Real Trip Workflows
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {SAMPLE_TESTIMONIALS.map((item) => (
            <blockquote
              key={item.name}
              className="sky-card-hover rounded-2xl border border-[#E0F2FE] p-6 flex flex-col justify-between space-y-4"
            >
              <p className="text-sm text-slate-700 leading-relaxed">“{item.quote}”</p>
              <footer className="pt-4 border-t border-slate-100">
                <p className="text-sm font-bold text-[#0F172A]">{item.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {item.role} · {item.route}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </motion.section>

      {/* Bottom CTA */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-3xl bg-[#E0F2FE] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              Ready to map your next journey with clear numbers?
            </h2>
            <p className="text-sm sm:text-base text-slate-700">
              Generate a multi-day itinerary in seconds or explore destinations tailored to your budget.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              <span>Open AI Trip Planner</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0F172A] text-sm font-semibold hover:bg-[#F8FAFC] active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Compass className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              <span>Ask AI Assistant</span>
            </button>
          </div>
        </div>
      </motion.section>
    </div>
  );
};
