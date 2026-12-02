/*
 * App-wide state: session (token + user), language, reference data (crops/districts) and the
 * Socket.IO connection used for live bids, order updates and notifications.
 */
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { storage } from '../storage';
import { io } from 'socket.io-client';
import { api, setAuthToken, setUnauthorizedHandler } from '../api/client';
import { API_URL } from '../config';
import { I18nContext, translate } from '../i18n';

const TOKEN_KEY = 'zc_token';
const LANG_KEY = 'zc_lang';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }) {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [lang, setLangState] = useState('ur');
  const [meta, setMeta] = useState(null);
  const [unread, setUnread] = useState(0);
  const socketRef = useRef(null);
  const listeners = useRef(new Map());
  const watched = useRef(new Map()); // listing id -> number of screens watching it

  const logout = useCallback(async () => {
    await storage.remove(TOKEN_KEY);
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setUnread(0);
  }, []);

  // Crops and districts. A free-tier backend can take a minute to wake up, so keep retrying.
  const loadMeta = useCallback(async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        setMeta(await api.get('/meta'));
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => logout());
    (async () => {
      const [savedToken, savedLang] = await Promise.all([storage.get(TOKEN_KEY), storage.get(LANG_KEY)]);
      if (savedLang) setLangState(savedLang);
      loadMeta();
      if (savedToken) {
        setAuthToken(savedToken);
        // Retry once when the server is unreachable (sleeping host); only a 401 ends the session.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const { user: u } = await api.get('/auth/me');
            setToken(savedToken);
            setUser(u);
            if (!savedLang && u.language) setLangState(u.language);
            break;
          } catch (e) {
            if (e.status && e.status < 500) {
              setAuthToken(null);
              break;
            }
            if (attempt === 1) setAuthToken(null);
          }
        }
      }
      setBooting(false);
    })();
  }, [logout, loadMeta]);

  const login = useCallback(async (newToken, u) => {
    await storage.set(TOKEN_KEY, newToken);
    setAuthToken(newToken);
    setToken(newToken);
    setUser(u);
    if (!meta) loadMeta();
  }, [meta, loadMeta]);

  const setLang = useCallback(async (l) => {
    setLangState(l);
    await storage.set(LANG_KEY, l);
    if (token) api.patch('/auth/me', { language: l }).catch(() => {});
  }, [token]);

  // ---- realtime ------------------------------------------------------------------------------
  const refreshUnread = useCallback(() => {
    api.get('/notifications').then((r) => setUnread(r.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    const socket = io(API_URL, { auth: { token }, transports: ['websocket'] });
    socketRef.current = socket;
    const dispatch = (event) => (payload) => (listeners.current.get(event) || new Set()).forEach((fn) => fn(payload));
    ['bid:new', 'bid:updated', 'order:updated', 'listing:updated', 'notification'].forEach((e) => socket.on(e, dispatch(e)));
    socket.on('notification', () => setUnread((n) => n + 1));
    // The server forgets room membership when the socket reconnects: re-join every watched listing.
    socket.on('connect', () => watched.current.forEach((_n, id) => socket.emit('listing:watch', id)));
    refreshUnread();
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, refreshUnread]);

  /** Subscribe to a realtime event; returns an unsubscribe function. */
  const subscribe = useCallback((event, fn) => {
    if (!listeners.current.has(event)) listeners.current.set(event, new Set());
    listeners.current.get(event).add(fn);
    return () => listeners.current.get(event)?.delete(fn);
  }, []);

  const watchListing = useCallback((id) => {
    watched.current.set(id, (watched.current.get(id) || 0) + 1);
    socketRef.current?.emit('listing:watch', id);
    return () => {
      const left = (watched.current.get(id) || 1) - 1;
      if (left > 0) {
        watched.current.set(id, left);
        return;
      }
      watched.current.delete(id);
      socketRef.current?.emit('listing:unwatch', id);
    };
  }, []);

  // ---- reference data helpers ------------------------------------------------------------------
  const helpers = useMemo(() => {
    const crops = meta?.crops || [];
    const districts = meta?.districts || [];
    const cropName = (id) => {
      const c = crops.find((x) => x.id === id);
      return c ? c[lang] || c.en : id;
    };
    const districtName = (id) => {
      const d = districts.find((x) => x.id === id);
      return d ? d[lang] || d.en : id;
    };
    return {
      crops,
      districts,
      cropName,
      districtName,
      cropOptions: crops.map((c) => ({ value: c.id, label: c[lang] || c.en })),
      districtOptions: districts.map((d) => ({ value: d.id, label: d[lang] || d.en })),
      categoryOptions: Object.entries(meta?.categories || {}).map(([id, n]) => ({ value: id, label: n[lang] || n.en })),
      districtCoords: (id) => districts.find((d) => d.id === id),
    };
  }, [meta, lang]);

  const i18n = useMemo(() => ({ lang, setLang, t: (k, v) => translate(lang, k, v) }), [lang, setLang]);

  const value = useMemo(
    () => ({ booting, token, user, setUser, login, logout, meta, ...helpers, subscribe, watchListing, unread, setUnread, refreshUnread }),
    [booting, token, user, login, logout, meta, helpers, subscribe, watchListing, unread, refreshUnread]
  );

  return (
    <I18nContext.Provider value={i18n}>
      <AppContext.Provider value={value}>{children}</AppContext.Provider>
    </I18nContext.Provider>
  );
}

/** Subscribe to a realtime event for the lifetime of a component. */
export function useRealtime(event, handler) {
  const { subscribe } = useApp();
  const onEvent = useEffectEvent(handler);
  useEffect(() => subscribe(event, (p) => onEvent(p)), [event, subscribe]);
}
