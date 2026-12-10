import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type * as NotificationsTypes from 'expo-notifications';
import Constants from 'expo-constants';
import { isUuid, supabase } from './supabase';

let handlerConfigured = false;

function getNotificationsModule(): typeof NotificationsTypes | null {
  if (Platform.OS === 'web') return null;
  try {
    if (!requireOptionalNativeModule('ExpoPushTokenManager')) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof NotificationsTypes;
  } catch {
    return null;
  }
}

export function configureForegroundNotifications() {
  if (handlerConfigured) return;
  const Notifications = getNotificationsModule();
  if (!Notifications) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore in environments without notification module
  }
}

export async function registerAndSavePushToken(userId?: string): Promise<string | null> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return null;
  try {
    configureForegroundNotifications();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Indigo Live & Messages',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#F5D08A',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const pushToken = tokenRes.data;

    if (pushToken && supabase && isUuid(userId)) {
      await supabase.from('users').update({ push_token: pushToken }).eq('id', userId);
    }
    return pushToken ?? null;
  } catch {
    return null;
  }
}
