import React, {useEffect} from 'react';
import {Platform} from 'react-native';
import {router, Stack} from 'expo-router';
import {StatusBar} from 'expo-status-bar';
import {AegisProvider} from '../state/AegisContext';
import {C} from '../ui/theme';

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    let subscription: {remove: () => void} | undefined;
    import('expo-notifications').then(Notifications => {
      if (!active) return;
      subscription = Notifications.addNotificationResponseReceivedListener(response => {
        if (response.notification.request.content.data?.screen === 'alerts') router.push('/(tabs)/alerts');
      });
    }).catch(() => {});
    return () => {active = false; subscription?.remove();};
  }, []);
  return <AegisProvider><StatusBar style="light" /><Stack screenOptions={{headerShown:false, contentStyle:{backgroundColor:C.bg}}}>
    <Stack.Screen name="index" /><Stack.Screen name="(tabs)" />
    <Stack.Screen name="alert/[id]" /><Stack.Screen name="event/[id]" /><Stack.Screen name="server/[id]" /><Stack.Screen name="server/new" />
  </Stack></AegisProvider>;
}
