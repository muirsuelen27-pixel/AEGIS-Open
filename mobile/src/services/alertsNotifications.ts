import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';

const PREF_KEY = 'aegis.mobile.alert-notifications.v1';
let configured = false;

export async function notificationsPreference(): Promise<boolean> {
  return Platform.OS !== 'web' && await SecureStore.getItemAsync(PREF_KEY) === '1';
}

export async function setNotificationsPreference(enabled: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (enabled) {
    const Notifications = await import('expo-notifications');
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('aegis-alerts', {
      name: 'Alertas AEGIS', importance: Notifications.AndroidImportance.HIGH,
    });
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) throw Error('Activa las notificaciones de AEGIS en la configuración del teléfono.');
  }
  await SecureStore.setItemAsync(PREF_KEY, enabled ? '1' : '0');
  return enabled;
}

export async function notifyNewAlerts(count: number): Promise<void> {
  if (Platform.OS === 'web' || count < 1) return;
  const Notifications = await import('expo-notifications');
  if (!configured) {
    Notifications.setNotificationHandler({handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    })});
    configured = true;
  }
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {title: 'AEGIS · Nueva alerta', body: 'Abre la app para revisar la actividad detectada.',
      data: {screen: 'alerts'}},
    trigger: null,
  });
}
