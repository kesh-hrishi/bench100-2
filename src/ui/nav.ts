import { useSyncExternalStore } from 'react';

export type Tab = 'home' | 'train' | 'progress' | 'plan' | 'more';

interface NavState {
  tab: Tab;
  /** Session being viewed or edited in the Train tab. Null = show the next workout. */
  sessionId: string | null;
  /** Workout chosen to preview/start in the Train tab: week key + day. */
  pick: { weekKey: string; day: 1 | 2 | 3 | 4 } | null;
}

let nav: NavState = { tab: 'home', sessionId: null, pick: null };
const subs = new Set<() => void>();

export function go(tab: Tab, extra: Partial<Omit<NavState, 'tab'>> = {}) {
  nav = { tab, sessionId: extra.sessionId ?? null, pick: extra.pick ?? null };
  subs.forEach((f) => f());
  window.scrollTo({ top: 0 });
}

export function useNav(): NavState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => nav
  );
}
