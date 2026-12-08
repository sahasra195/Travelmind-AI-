import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, X } from 'lucide-react';

export const WELCOME_INTRO_STORAGE_KEY = 'travelmind_intro_seen_v1';

interface WelcomeIntroProps {
  initialPath: string;
}

function shouldDisplayIntro(initialPath: string): boolean {
  if (typeof window === 'undefined') return false;
  if (initialPath === '/auth' || initialPath === '/login') return false;
  try {
    if (window.sessionStorage.getItem(WELCOME_INTRO_STORAGE_KEY) === '1') {
      return false;
    }
  } catch {
    return false;
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    try {
      window.sessionStorage.setItem(WELCOME_INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
    return false;
  }
  return true;
}

export const WelcomeIntro: React.FC<WelcomeIntroProps> = ({ initialPath }) => {
  const [visible, setVisible] = useState<boolean>(() => shouldDisplayIntro(initialPath));

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(WELCOME_INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setVisible(false);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const autoTimer = window.setTimeout(() => {
      dismiss();
    }, 2200);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(autoTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, dismiss]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="TravelMind AI welcome introduction"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[100] bg-gradient-to-b from-[#F0F9FF] via-white to-[#E0F2FE]/60 flex flex-col items-center justify-center px-6 text-center select-none"
        >
          {/* Skip Intro button always immediately accessible */}
          <button
            type="button"
            onClick={dismiss}
            className="absolute top-5 right-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/95 border border-[#BAE6FD] text-xs font-semibold text-[#0369A1] hover:bg-[#E0F2FE] hover:text-[#0F172A] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <span>Skip Intro</span>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Animated Travel Orbit & Brand Showcase */}
          <div className="relative max-w-lg w-full flex flex-col items-center space-y-6">
            <div className="relative flex items-center justify-center">
              <svg
                viewBox="0 0 220 110"
                aria-hidden="true"
                className="w-56 h-28 overflow-visible pointer-events-none"
              >
                <motion.path
                  d="M 16 84 Q 110 4 204 80"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.2"
                  strokeDasharray="5 5"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.85 }}
                  transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
                />
                <motion.circle
                  cx="16"
                  cy="84"
                  r="4"
                  fill="#2563EB"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.3 }}
                />
                <motion.circle
                  cx="204"
                  cy="80"
                  r="4.5"
                  fill="#38BDF8"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.85, duration: 0.3 }}
                />
              </svg>

              <motion.div
                initial={{ scale: 0.72, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="absolute h-16 w-16 rounded-2xl bg-white border-2 border-[#BAE6FD] shadow-lg flex items-center justify-center text-[#2563EB]"
              >
                <motion.div
                  initial={{ rotate: -35 }}
                  animate={{ rotate: 0 }}
                  transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Compass className="h-9 w-9" aria-hidden="true" />
                </motion.div>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-2.5"
            >
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#2563EB]">
                Intelligent Trip Architecture
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A]">
                TravelMind AI
              </h1>
              <p className="text-sm sm:text-base font-medium text-slate-600">
                Your Journey. Your Budget. Your Intelligence.
              </p>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
