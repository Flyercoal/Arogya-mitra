// API client for the locally hosted ArogyaMitra server.
// The phone and the laptop must be on the same Wi-Fi. In Expo Go the server address
// is derived automatically from the laptop's IP (Constants.expoConfig.hostUri);
// it can be changed any time in Profile → Server address.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const PORT = Constants.expoConfig?.extra?.apiPort || 4000;
let baseUrl = null;
let token = null;

export function defaultServerUrl() {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:${PORT}` : `http://192.168.1.2:${PORT}`;
}

export async function initApi() {
  baseUrl = (await AsyncStorage.getItem('am_server')) || defaultServerUrl();
  token = await AsyncStorage.getItem('am_token');
  return { baseUrl, token };
}
export const getServerUrl = () => baseUrl;
export async function setServerUrl(url) {
  baseUrl = url.replace(/\/+$/, '');
  await AsyncStorage.setItem('am_server', baseUrl);
}
export const getToken = () => token;
export async function setToken(t) {
  token = t;
  if (t) await AsyncStorage.setItem('am_token', t);
  else await AsyncStorage.removeItem('am_token');
}

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, timeout = 15000, token: explicitToken } = {}) {
  if (!baseUrl) await initApi();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${baseUrl}/api${path}`, {
      method,
      signal: ctrl.signal,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...((explicitToken ?? token) ? { Authorization: `Bearer ${explicitToken ?? token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Cannot reach the server at ${baseUrl}. Check Wi-Fi and Profile → Server address.`);
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data);
  return data;
}

export const todayStr = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return todayStr(d);
};
export const fmtTime = (hm) => {
  const [h, m] = hm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const fmtDate = (s) => new Date(s + 'T00:00:00').toDateString().slice(0, 10);
