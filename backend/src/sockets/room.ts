import { Server, Socket } from 'socket.io';
import { createRoomSocketContext, RoomHandlerDeps } from './room/context';
import { attachLifecycleHandlers, leaveRoomAndCleanup } from './room/lifecycleHandlers';
import { attachSeatHandlers } from './room/seatHandlers';
import { attachMediaHandlers } from './room/mediaHandlers';

export { RoomHandlerDeps, leaveRoomAndCleanup };

/**
 * Registers all room-scoped Socket.IO event handlers (lifecycle, seats/mic, chat/media).
 */
export function attachRoomHandlers(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: RoomHandlerDeps = {},
): void {
  const ctx = createRoomSocketContext(socket, io, authedUserId, deps);
  attachLifecycleHandlers(ctx);
  attachSeatHandlers(ctx);
  attachMediaHandlers(ctx);
}
