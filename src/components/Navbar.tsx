import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, Menu, X, User, Bookmark, LogOut, ChevronDown } from 'lucide-react';
import type { AppPage } from '../types/travel.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentPage, onNavigate }) => {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems: Array<{ id: AppPage; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'explore', label: 'Explore' },
    { id: 'planner', label: 'AI Trip Planner' },
    { id: 'trips', label: 'My Trips' },
    { id: 'assistant', label: 'AI Assistant' },
  ];

  const handleNav = (page: AppPage) => {
    setMobileOpen(false);
    setMenuOpen(false);
    onNavigate(page);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    onNavigate('home');
  };

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Account';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E0F2FE]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="group flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-lg py-1"
        >
          <span className="h-8 w-8 rounded-lg bg-[#E0F2FE] flex items-center justify-center text-[#2563EB] transition-transform duration-300 group-hover:scale-105">
            <Compass
              className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12"
              aria-hidden="true"
            />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            TravelMind AI
          </span>
        </button>

        {/* Zone 2: Primary Navigation Links with Animated Active Underline */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {navItems.map((item) => {
            const active =
              currentPage === item.id ||
              (item.id === 'explore' && currentPage === 'destination') ||
              (item.id === 'trips' && currentPage === 'trip-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded ${
                  active ? 'text-[#2563EB]' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="navbar-active-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#38BDF8] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              Sign In
            </button>
          ) : (
            <div className="relative hidden md:block" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F0F9FF] text-[#0F172A] hover:bg-[#E0F2FE] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                <User className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <span className="max-w-[120px] truncate">{displayName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 mt-2 w-52 rounded-xl bg-white border border-[#E0F2FE] shadow-lg py-1.5 z-50 origin-top-right"
                  >
                    <button
                      type="button"
                      onClick={() => handleNav('profile')}
                      className="w-full px-4 py-2.5 text-left text-sm text-[#0F172A] hover:bg-[#F0F9FF] flex items-center gap-2.5"
                    >
                      <User className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                      User Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('saved')}
                      className="w-full px-4 py-2.5 text-left text-sm text-[#0F172A] hover:bg-[#F0F9FF] flex items-center gap-2.5"
                    >
                      <Bookmark className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                      Saved Places
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-4 py-2.5 text-left text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2.5"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-lg text-[#0F172A] hover:bg-[#F0F9FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden overflow-hidden bg-white border-t border-[#E0F2FE]"
          >
            <div className="px-4 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                    currentPage === item.id
                      ? 'bg-[#E0F2FE] text-[#2563EB]'
                      : 'text-[#0F172A] hover:bg-[#F0F9FF]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {user && (
                <>
                  <button
                    type="button"
                    onClick={() => handleNav('saved')}
                    className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F0F9FF]"
                  >
                    Saved Places
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('profile')}
                    className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F0F9FF]"
                  >
                    User Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Sign Out
                  </button>
                </>
              )}
              {!user && (
                <button
                  type="button"
                  onClick={() => handleNav('auth')}
                  className="w-full mt-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold"
                >
                  Login / Sign Up
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
