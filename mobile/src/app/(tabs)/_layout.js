import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useApp } from '../../lib/store';
import { C } from '../../lib/ui';

const icon = (glyph) => ({ focused }) => <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{glyph}</Text>;

export default function TabLayout() {
  const { t } = useApp();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line, height: 62, paddingBottom: 8, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav_find'), tabBarIcon: icon('🔎') }} />
      <Tabs.Screen name="bookings" options={{ title: t('nav_bookings'), tabBarIcon: icon('📅') }} />
      <Tabs.Screen name="reminders" options={{ title: t('nav_reminders'), tabBarIcon: icon('💊') }} />
      <Tabs.Screen name="health" options={{ title: t('nav_health'), tabBarIcon: icon('📖') }} />
      <Tabs.Screen name="profile" options={{ title: t('nav_profile'), tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
