import { supabase } from '../lib/supabase';

export async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  const validTokens = Array.from(new Set(tokens)).filter(
    (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['),
  );
  if (validTokens.length === 0) return;

  const messages = validTokens.slice(0, 100).map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data: data ?? {},
  }));

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch {
    // Non-fatal push delivery error
  }
}

export async function getPushTokensForUserIds(userIds: string[]): Promise<string[]> {
  if (!supabase || userIds.length === 0) return [];
  try {
    const { data } = await supabase
      .from('users')
      .select('push_token')
      .in('id', userIds)
      .not('push_token', 'is', null);
    if (!data) return [];
    return data.map((r) => String(r.push_token)).filter(Boolean);
  } catch {
    return [];
  }
}
