import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/fraunces/300.css';
import '@fontsource/fraunces/300-italic.css';
import '@fontsource/fraunces/500.css';
import './styles.css';
import { AppProvider } from './store.jsx';
import App from './App.jsx';
import { setToken } from './api.js';

// The mobile app opens pages like /consult#token=...&lang=hi so the patient is already logged in.
if (location.hash.includes('token=')) {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('token')) setToken(p.get('token'));
  if (p.get('lang')) localStorage.setItem('am_lang', p.get('lang'));
  history.replaceState(null, '', location.pathname + location.search);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>
);
