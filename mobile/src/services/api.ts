import { ENV } from '../config/env';

export async function fetchLiveKitToken(params: {
  roomId: string;
  userId: string;
  userName: string;
  canPublish: boolean;
}): Promise<string> {
  const res = await fetch(`${ENV.API_URL}/api/livekit/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`LiveKit token request failed (${res.status})`);
  }

  const data = (await res.json()) as { token: string };
  return data.token;
}
