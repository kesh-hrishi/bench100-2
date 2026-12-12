import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { loadState } from './engine/store';
import { toast } from './ui/kit';
import './styles.css';

const updateSW = registerSW({
  onNeedRefresh() {
    // A new version was deployed. Apply it on the next calm moment instead of mid-set.
    toast('Update available. It will apply next time you open the app.');
    window.addEventListener('pagehide', () => void updateSW(true), { once: true });
  }
});

void loadState().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
