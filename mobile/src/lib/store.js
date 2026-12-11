import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { api, initApi, setToken, getToken } from './api';
import { translator } from '../i18n';
import { cancelAllAlarms, syncReminderAlarms } from './notifications';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [lang, setLangState] = useState('en');
  const [largeText, setLargeText] = useState(false);
  const [location, setLocation] = useState(null);
  const [online, setOnline] = useState(true);
  const t = useMemo(() => translator(lang), [lang]);

  const refreshUser = useCallback(async () => {
    if (!getToken()) { setUser(null); return null; }
    try {
      const { user } = await api('/me');
      setUser(user);
      setLangState(user.lang);
      setLargeText(user.large_text);
      return user;
    } catch (e) {
      if (e.status === 401) await setToken(null);
      if (e.status === 0) setOnline(false);
      setUser(null);
      return null;
    }
  }, []);

  const loadMeta = useCallback(async () => {
    try { setMeta(await api('/meta')); setOnline(true); } catch { setOnline(false); }
  }, []);

  useEffect(() => {
    (async () => {
      await initApi();
      const [l, lt, loc] = await Promise.all([AsyncStorage.getItem('am_lang'), AsyncStorage.getItem('am_large'), AsyncStorage.getItem('am_loc')]);
      if (l) setLangState(l);
      if (lt) setLargeText(lt === '1');
      if (loc) setLocation(JSON.parse(loc));
      await Promise.all([loadMeta(), refreshUser()]);
      setReady(true);
    })();
  }, [loadMeta, refreshUser]);

  useEffect(() => { AsyncStorage.setItem('am_lang', lang); }, [lang]);
  useEffect(() => { AsyncStorage.setItem('am_large', largeText ? '1' : '0'); }, [largeText]);

  const setLang = useCallback(async (l) => {
    setLangState(l);
    if (getToken()) await api('/me', { method: 'PATCH', body: { lang: l } }).catch(() => {});
  }, []);
  const toggleLarge = useCallback(async () => {
    const v = !largeText;
    setLargeText(v);
    if (getToken()) await api('/me', { method: 'PATCH', body: { large_text: v } }).catch(() => {});
  }, [largeText]);

  /** Re-schedules on-device alarms from the server copy of reminders. */
  const syncAlarms = useCallback(async () => {
    try {
      const { reminders } = await api('/reminders');
      return await syncReminderAlarms(reminders);
    } catch { return null; }
  }, []);

  const login = useCallback(async (token, u) => {
    await setToken(token);
    setUser(u);
    setLangState(u.lang);
    setLargeText(u.large_text);
    if (u.role === 'patient') syncAlarms();
  }, [syncAlarms]);

  const logout = useCallback(async () => {
    const old = getToken();
    await setToken(null);
    setUser(null);
    await cancelAllAlarms();
    if (old) await api('/auth/logout', { method: 'POST', token: old }).catch(() => {});
  }, []);

  /** Device GPS via expo-location (on-device; no external geocoding service). */
  const locate = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') throw new Error('Location permission denied');
    const last = await Location.getLastKnownPositionAsync();
    const pos = last || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'my_location' };
    setLocation(loc);
    await AsyncStorage.setItem('am_loc', JSON.stringify(loc));
    return loc;
  }, []);
  const chooseCity = useCallback(async (c) => {
    const loc = { lat: c.lat, lng: c.lng, label: c.city };
    setLocation(loc);
    await AsyncStorage.setItem('am_loc', JSON.stringify(loc));
  }, []);

  const specLabel = useCallback((s) => t(`spec_${s}`), [t]);
  const fs = useCallback((n) => (largeText ? Math.round(n * 1.2) : n), [largeText]);

  const value = { ready, user, setUser, refreshUser, meta, loadMeta, online, lang, setLang, t, largeText, toggleLarge, fs, location, locate, chooseCity, login, logout, syncAlarms, specLabel };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
