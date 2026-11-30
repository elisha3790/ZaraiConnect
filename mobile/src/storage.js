/* Key-value storage: SecureStore on phones, localStorage in the browser (SecureStore has no web support). */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const web = Platform.OS === 'web';

export const storage = {
  async get(key) {
    if (!web) return SecureStore.getItemAsync(key);
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    if (!web) return SecureStore.setItemAsync(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // private mode / storage disabled: session simply won't persist
    }
  },
  async remove(key) {
    if (!web) return SecureStore.deleteItemAsync(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};
