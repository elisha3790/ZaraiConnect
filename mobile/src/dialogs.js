/* Alerts and confirmations that also work in the browser (react-native-web's Alert.alert does nothing). */
import { Alert, Platform } from 'react-native';

export function notify(title, message = '') {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

/** Ask for confirmation, then run onConfirm. */
export function confirmAction(title, message, onConfirm, { okLabel = 'OK', cancelLabel = 'Cancel' } = {}) {
  if (Platform.OS === 'web') {
    if (window.confirm(message ? `${title}\n\n${message}` : title)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    { text: okLabel, onPress: onConfirm },
  ]);
}
