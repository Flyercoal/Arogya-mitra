import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { translator } from './i18n.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState(localStorage.getItem('am_lang') || 'en');
  const [largeText, setLargeText] = useState(localStorage.getItem('am_large') === '1');
  const [toasts, setToasts] = useState([]);
  const [location, setLocation] = useState(() => {
    try { return JSON.parse(localStorage.getItem('am_loc')); } catch { return null; }
  });

  const t = useMemo(() => translator(lang), [lang]);

  const toast = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setToasts((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4500);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) return setUser(null);
    try {
      const { user } = await api('/me');
      setUser(user);
      setLangState(user.lang);
      setLargeText(user.large_text);
    } catch (e) {
      if (e.status === 401) setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    Promise.all([refreshUser(), api('/meta').then(setMeta).catch(() => {})]).finally(() => setReady(true));
  }, [refreshUser]);

  useEffect(() => {
    localStorage.setItem('am_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    localStorage.setItem('am_large', largeText ? '1' : '0');
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText]);
  useEffect(() => {
    if (location) localStorage.setItem('am_loc', JSON.stringify(location));
  }, [location]);

  const setLang = useCallback(async (l) => {
    setLangState(l);
    if (getToken()) await api('/me', { method: 'PATCH', body: { lang: l } }).catch(() => {});
  }, []);
  const toggleLarge = useCallback(async () => {
    const v = !largeText;
    setLargeText(v);
    if (getToken()) await api('/me', { method: 'PATCH', body: { large_text: v } }).catch(() => {});
  }, [largeText]);

  const login = useCallback(async (token, u) => {
    setToken(token);
    setUser(u);
    setLangState(u.lang);
    setLargeText(u.large_text);
  }, []);
  const logout = useCallback(async () => {
    // Clear locally first so no in-flight request uses a token the server is about to revoke.
    const old = getToken();
    setToken(null);
    setUser(null);
    if (old) await api('/auth/logout', { method: 'POST', token: old }).catch(() => {});
  }, []);

  /** Browser Geolocation API — runs on the device, no external service. */
  const locate = useCallback(() => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location not supported'));
    navigator.geolocation.getCurrentPosition(
      (p) => { const loc = { lat: p.coords.latitude, lng: p.coords.longitude, label: 'my_location' }; setLocation(loc); resolve(loc); },
      (e) => reject(e),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }), []);

  const specLabel = useCallback((s) => t(`spec_${s}`), [t]);

  const value = { user, setUser, refreshUser, login, logout, meta, ready, lang, setLang, t, largeText, toggleLarge, toast, toasts, location, setLocation, locate, specLabel };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
