import React from 'react';
import { Compass } from 'lucide-react';
import type { AppPage } from '../types/travel.ts';

interface FooterProps {
  onNavigate: (page: AppPage) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="bg-[#F8FAFC] border-t border-[#E0F2FE] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg bg-[#E0F2FE] flex items-center justify-center text-[#2563EB]">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-lg font-bold text-[#0F172A]">TravelMind AI</span>
            </div>
            <p className="text-sm text-slate-600 max-w-md leading-relaxed">
              Your Journey. Your Budget. Your Intelligence. Plan personalised multi-day itineraries,
              model realistic trip budgets, and archive every journey in one clean workspace.
            </p>
            <p className="text-xs text-slate-500">
              All itinerary costs and smart budget figures are planning estimates, not live booking quotes.
              Interactive maps integrate Google Maps Platform subject to{' '}
              <a
                href="https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[#2563EB]"
              >
                Google Maps Terms
              </a>
              .
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Platform</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <button type="button" onClick={() => onNavigate('explore')} className="hover:text-[#2563EB]">
                  Explore Destinations
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('planner')} className="hover:text-[#2563EB]">
                  AI Trip Planner
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('trips')} className="hover:text-[#2563EB]">
                  My Trips Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('assistant')} className="hover:text-[#2563EB]">
                  AI Travel Assistant
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Account</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <button type="button" onClick={() => onNavigate('saved')} className="hover:text-[#2563EB]">
                  Saved Places
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('profile')} className="hover:text-[#2563EB]">
                  Traveler Profile
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('auth')} className="hover:text-[#2563EB]">
                  Login / Sign Up
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} TravelMind AI. All rights reserved.</p>
          <p>Sample destinations and sample traveller testimonials are clearly labelled.</p>
        </div>
      </div>
    </footer>
  );
};
