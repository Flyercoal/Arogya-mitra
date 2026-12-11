// On-device medicine alarms with expo-notifications (local notifications work in Expo Go).
// Every reminder time becomes a DAILY local notification with "Taken" / "Snooze" buttons,
// so alarms fire even when the phone is offline.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api, todayStr } from './api';

const CHANNEL = 'medicine';
const CATEGORY = 'dose';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setupNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Medicine reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 200, 300],
      lightColor: '#C8553D',
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: 'taken', buttonTitle: '✓ Taken', options: { opensAppToForeground: false } },
    { identifier: 'snooze', buttonTitle: 'Snooze 10 min', options: { opensAppToForeground: false } },
  ]).catch(() => {});
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    const r = await Notifications.requestPermissionsAsync();
    return r.status === 'granted';
  }
  return true;
}

const MEAL = { before: 'before food', after: 'after food', with: 'with food', any: '' };

/** Re-creates all daily alarms from the server's reminder list. */
export async function syncReminderAlarms(reminders) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (n.content.data?.type === 'dose') await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  const today = todayStr();
  let count = 0;
  for (const r of reminders) {
    if (!r.active || (r.end_date && r.end_date < today)) continue;
    for (const t of r.times) {
      const [hour, minute] = t.split(':').map(Number);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `💊 ${r.medicine}${r.dose ? ' · ' + r.dose : ''}`,
          body: [MEAL[r.meal], r.member_name].filter(Boolean).join(' · ') || 'Time for your medicine',
          data: { type: 'dose', reminder_id: r.id, time: t, medicine: r.medicine },
          categoryIdentifier: CATEGORY,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
      });
      count++;
    }
  }
  return count;
}

export async function scheduleSnooze(data, minutes = 10) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `⏰ ${data.medicine} (snoozed)`,
      body: 'Time for your medicine',
      data: { ...data, type: 'dose_snooze' },
      categoryIdentifier: CATEGORY,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: minutes * 60, channelId: CHANNEL },
  });
}

export async function cancelAllAlarms() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Handles the Taken / Snooze buttons and plain taps. Returns true if the app should open Reminders. */
export async function handleResponse(response) {
  const data = response.notification.request.content.data || {};
  if (!data.reminder_id) return false;
  const body = { date: todayStr(), time: data.time };
  if (response.actionIdentifier === 'taken') {
    await api(`/reminders/${data.reminder_id}/log`, { method: 'POST', body: { ...body, status: 'taken' } }).catch(() => {});
    return false;
  }
  if (response.actionIdentifier === 'snooze') {
    await api(`/reminders/${data.reminder_id}/log`, { method: 'POST', body: { ...body, status: 'snoozed' } }).catch(() => {});
    await scheduleSnooze(data);
    return false;
  }
  return true;
}
