import { useEffect } from 'react';
import { flush, isLoaded, useAppState } from './engine/store';
import { Icon, RestTimer, Toast } from './ui/kit';
import { go, useNav, type Tab } from './ui/nav';
import { Home } from './views/Home';
import { More } from './views/More';
import { Onboarding } from './views/Onboarding';
import { Plan } from './views/Plan';
import { Progress } from './views/Progress';
import { Train } from './views/Train';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'train', label: 'Train', icon: 'train' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'plan', label: 'Plan', icon: 'plan' },
  { id: 'more', label: 'Tools', icon: 'more' }
];

export function App() {
  const state = useAppState();
  const nav = useNav();

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, []);

  if (!isLoaded()) return null;
  if (!state.onboarded) return <Onboarding />;

  return (
    <>
      <Toast />
      <main className="app">
        {nav.tab === 'home' && <Home />}
        {nav.tab === 'train' && <Train />}
        {nav.tab === 'progress' && <Progress />}
        {nav.tab === 'plan' && <Plan />}
        {nav.tab === 'more' && <More />}
      </main>
      <RestTimer sound={state.settings.sound} vibrate={state.settings.vibrate} />
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.id} className={nav.tab === t.id ? 'on' : ''} onClick={() => go(t.id)} aria-current={nav.tab === t.id ? 'page' : undefined}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
