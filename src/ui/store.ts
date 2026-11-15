import { create } from 'zustand';
import { GameDB } from '../game/db';
import { Game } from '../game/game';
import { mathsG4 } from '../packs/maths-g4';

export type Screen =
  | { name: 'profiles' }
  | { name: 'onboarding' }
  | { name: 'home' }
  | { name: 'jobs' }
  | { name: 'run'; runId: string }
  | { name: 'shop' }
  | { name: 'goals' }
  | { name: 'parent' };

export const game = new Game(new GameDB(), mathsG4);

interface AppState {
  profileId: string | null;
  screen: Screen;
  toast: string | null;
  version: number; // bump to refresh data views
  go(screen: Screen): void;
  setProfile(id: string | null): void;
  notify(msg: string): void;
  refresh(): void;
}

const saved = (() => {
  try {
    return localStorage.getItem('mc.profile');
  } catch {
    return null;
  }
})();

export const useApp = create<AppState>((set) => ({
  profileId: saved,
  screen: { name: 'profiles' },
  toast: null,
  version: 0,
  go: (screen) => set({ screen }),
  setProfile: (id) => {
    try {
      if (id) localStorage.setItem('mc.profile', id);
      else localStorage.removeItem('mc.profile');
    } catch {
      /* storage unavailable */
    }
    set({ profileId: id });
  },
  notify: (msg) => {
    set({ toast: msg });
    setTimeout(() => set((s) => (s.toast === msg ? { toast: null } : s)), 3200);
  },
  refresh: () => set((s) => ({ version: s.version + 1 })),
}));

// Test hook for development and end-to-end tests (?e2e in the URL). Exposes nothing personal.
const e2e = typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');
if (import.meta.env.DEV || e2e) (window as unknown as { __mc: unknown }).__mc = { game, useApp };
