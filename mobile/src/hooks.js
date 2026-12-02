import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { notify } from './dialogs';

/** Load data with an API call; reloads whenever the screen regains focus. */
export function useLoader(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const key = JSON.stringify(deps); // reload when any dependency value changes

  const latest = useRef(0);
  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); // focus reloads keep showing the old data instead of a spinner
    const seq = ++latest.current;
    try {
      const result = await fnRef.current();
      if (seq !== latest.current) return; // a newer request (e.g. the next keystroke) has started
      setData(result);
      setError(null);
    } catch (e) {
      if (seq === latest.current) setError(e);
    } finally {
      if (seq === latest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Load on focus (and refresh when returning to the screen)...
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  // ...and again whenever a dependency (filter, id) changes while the screen is open.
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) load();
    mounted.current = true;
  }, [key, load]);

  return { data, setData, error, loading, refreshing, reload: () => load(false), refresh: () => load(true) };
}

/** Pick photos from the camera or gallery. Returns an array of assets ({ uri, mimeType, fileName }). */
export async function pickImages({ camera: wantCamera, multiple = false } = {}) {
  const camera = wantCamera && Platform.OS !== 'web'; // browsers get a normal photo upload
  const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    notify('Permission needed', camera ? 'Allow camera access to take photos.' : 'Allow photo access to choose images.');
    return [];
  }
  const opts = { mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: !camera && multiple, selectionLimit: 6 };
  const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? [] : res.assets;
}

/** Current GPS position, or null if permission is denied / unavailable. */
export async function getPosition() {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null;
  } catch {
    return null;
  }
}

export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
