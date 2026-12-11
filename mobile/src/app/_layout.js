import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { AppProvider, useApp } from '../lib/store';
import { setupNotifications, handleResponse } from '../lib/notifications';
import { C } from '../lib/ui';

function Boot() {
  const { ready, user, syncAlarms } = useApp();

  useEffect(() => {
    setupNotifications().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(async (resp) => {
      const open = await handleResponse(resp);
      if (open) router.push('/(tabs)/reminders');
    });
    return () => sub.remove();
  }, []);

  // Keep on-device alarms in step with the server whenever a patient opens the app.
  useEffect(() => {
    if (ready && user?.role === 'patient') syncAlarms();
  }, [ready, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar style="light" backgroundColor={C.terra} />
      <Boot />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.paper },
          headerTintColor: C.green,
          headerTitleStyle: { fontFamily: 'serif' },
          contentStyle: { backgroundColor: C.paper },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="clinic/[id]" options={{ title: '' }} />
        <Stack.Screen name="article/[slug]" options={{ title: '' }} />
        <Stack.Screen name="ai" options={{ title: 'AI helper' }} />
        <Stack.Screen name="login" options={{ title: 'ArogyaMitra' }} />
        <Stack.Screen name="family" options={{ title: 'Family' }} />
        <Stack.Screen name="premium" options={{ title: 'Premium' }} />
        <Stack.Screen name="vitals" options={{ title: 'Vitals' }} />
        <Stack.Screen name="notifications" options={{ title: 'Messages' }} />
        <Stack.Screen name="server" options={{ title: 'Server address' }} />
      </Stack>
    </AppProvider>
  );
}
