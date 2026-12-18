import { io, Socket } from 'socket.io-client';
import { ENV } from '../config/env';
import { getSupabaseAccessToken } from './supabase';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(ENV.API_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
    });
  }
  return socketInstance;
}

export async function connectSocketWithAuth(): Promise<Socket> {
  const socket = getSocket();
  const token = await getSupabaseAccessToken();
  const prevToken =
    typeof (socket.auth as { token?: string } | undefined)?.token === 'string'
      ? (socket.auth as { token?: string }).token
      : undefined;
  socket.auth = token ? { token } : {};
  if ((socket.connected || socket.active) && prevToken !== token) {
    socket.disconnect();
  }
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.auth = {};
    if (socketInstance.connected || socketInstance.active) {
      socketInstance.disconnect();
    }
  }
}
