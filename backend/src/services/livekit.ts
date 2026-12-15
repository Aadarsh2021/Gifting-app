import { AccessToken } from 'livekit-server-sdk';

export interface MintLiveKitTokenParams {
  identity: string;
  name?: string;
  room: string;
  canPublish?: boolean;
}

export async function mintLiveKitToken(params: MintLiveKitTokenParams): Promise<string> {
  const apiKey = process.env.LIVEKIT_API_KEY || 'devkey';
  const apiSecret = process.env.LIVEKIT_API_SECRET || 'secretsecretsecretsecretsecretsecretsecretsecret';

  const at = new AccessToken(apiKey, apiSecret, {
    identity: params.identity,
    name: params.name || params.identity,
  });

  at.addGrant({
    roomJoin: true,
    room: params.room,
    canPublish: params.canPublish !== false,
    canSubscribe: true,
  });

  return await at.toJwt();
}
