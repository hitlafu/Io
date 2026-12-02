import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface EarlyPromptWindow extends Window {
  __chromaloopInstallPrompt?: Event | null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    (window as EarlyPromptWindow).__chromaloopInstallPrompt = e;
    window.dispatchEvent(new CustomEvent('chromaloop-install-ready'));
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);

