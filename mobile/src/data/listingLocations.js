import { Platform } from 'react-native';
import * as Location from 'expo-location';

export function hasListingPoint({ lat, lng, locationAvailable }) {
  return locationAvailable !== false && Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
}

export function groupListingPoints(items) {
  const groups = new Map();
  for (const item of items) {
    if (!hasListingPoint(item)) continue;
    const key = `${item.lat},${item.lng}`;
    if (!groups.has(key)) groups.set(key, { key, lat: item.lat, lng: item.lng, items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
}

export async function getMapPosition() {
  try {
    if (Platform.OS === 'web') {
      if (!navigator.geolocation) return null;
      return await new Promise((resolve) => navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
        () => resolve(null),
        { timeout: 10000, enableHighAccuracy: true },
      ));
    }
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    return null;
  }
}
