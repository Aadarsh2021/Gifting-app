import crypto from 'node:crypto';
import { Server, Socket } from 'socket.io';
import { GIFT_CATALOG } from '../lib/constants';
import { pkSessions, roomHostIds, roomListeners, roomSeats } from '../lib/state';
import { logger } from '../lib/logger';
import { isMissingDbObjectError, isUuid, supabase } from '../lib/supabase';
import { ensureGiftsCatalogSeeded } from '../services/gifts';
import { applyGiftPkScore } from '../services/pk';

export interface GiftSendPayload {
  idempotencyKey: string;
  senderId?: string;
  senderName?: string;
  receiverId: string;
  roomId: string;
  giftId: number;
  combo?: number;
  coins?: number;
  luckyBonus?: number;
  multiplier?: number;
  pkSide?: 'red' | 'blue';
  pkSquadIdx?: number;
  useBackpack?: boolean;
  allSeats?: boolean;
}

export interface GiftHandlerDeps {
  supabaseClient?: typeof supabase;
  seedCatalog?: typeof ensureGiftsCatalogSeeded;
  applyPkScore?: typeof applyGiftPkScore;
}

/**
 * Sustainable weighted Lucky Gift payout table (~13.7% expected sender return).
 * Combined with 75% host points, total outflow stays ~88.7% (<100%) to prevent coin farming.
 */
export function computeLuckyOutcome(
  gift: { isLucky: boolean; maxMultiplier: number },
  unitCoinCost: number,
  unitCount: number,
): { multiplier: number; luckyBonus: number } {
  if (!gift.isLucky || unitCoinCost <= 0 || unitCount <= 0) {
    return { multiplier: 1, luckyBonus: 0 };
  }
  let bestMultiplier = 1;
  let luckyBonus = 0;
  for (let i = 0; i < unitCount; i++) {
    const roll = crypto.randomInt(0, 10_000);
    let tier = 1;
    if (roll >= 9998) tier = 50;
    else if (roll >= 9985) tier = 25;
    else if (roll >= 9920) tier = 10;
    else if (roll >= 9600) tier = 5;
    else if (roll >= 8200) tier = 2;

    const effectiveTier = tier > 1 ? Math.min(tier, gift.maxMultiplier) : 1;
    if (effectiveTier > 1) {
      luckyBonus += Math.floor(unitCoinCost * 0.25 * effectiveTier);
      if (effectiveTier > bestMultiplier) {
        bestMultiplier = effectiveTier;
      }
    }
  }
  return { multiplier: bestMultiplier, luckyBonus };
}

export function deriveServerPkTarget(
  roomId: string,
  receiverId: string,
): { pkSide?: 'red' | 'blue'; pkSquadIdx?: number } {
  const session = pkSessions.get(roomId);
  if (!session || session.status !== 'running') return {};

  const seats = roomSeats.get(roomId) || [];
  const hostId = roomHostIds.get(roomId);
  const receiverSeat = seats.find((s) => s.userId === receiverId);

  if (session.mode === 'fourway') {
    if (receiverSeat && receiverSeat.seatNo >= 1 && receiverSeat.seatNo <= 4) {
      const idx = receiverSeat.seatNo - 1;
      return { pkSquadIdx: idx, pkSide: idx === 0 ? 'red' : 'blue' };
    }
    if (hostId && receiverId === hostId) {
      return { pkSquadIdx: 0, pkSide: 'red' };
    }
    return {};
  }

  const redId = session.challengerId || hostId || seats[0]?.userId;
  if (redId && receiverId === redId) {
    return { pkSide: 'red' };
  }
  const blueId = session.opponentId || seats[1]?.userId;
  if (blueId && receiverId === blueId && blueId !== redId) {
    return { pkSide: 'blue' };
  }
  return {};
}

function unwrapRpcObject<T extends Record<string, unknown>>(data: unknown): T | null {
  const value = Array.isArray(data) ? data[0] : data;
  if (!value || typeof value !== 'object') return null;
  return value as T;
}

export function attachGiftHandlers(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: GiftHandlerDeps = {},
) {
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const seedCatalog = deps.seedCatalog ?? ensureGiftsCatalogSeeded;
  const applyPk = deps.applyPkScore ?? applyGiftPkScore;

  socket.on('gift:send', async (payload: GiftSendPayload) => {
    if (!payload || typeof payload !== 'object') {
      socket.emit('gift:error', { message: 'Invalid gift payload' });
      return;
    }

    const gift = GIFT_CATALOG[Number(payload.giftId)];
    if (!gift) {
      socket.emit('gift:error', { message: 'Unknown gift selected' });
      return;
    }

    const idempotencyKey =
      typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : '';
    if (!idempotencyKey) {
      socket.emit('gift:error', { message: 'Missing idempotency key' });
      return;
    }

    const roomId = typeof payload.roomId === 'string' ? payload.roomId.trim() : '';
    if (!roomId) {
      socket.emit('gift:error', { message: 'Missing room ID' });
      return;
    }

    if (!socket.rooms.has(roomId)) {
      socket.emit('gift:error', { message: 'Join the room before sending gifts' });
      return;
    }

    if (
      payload.combo !== undefined &&
      (!Number.isInteger(payload.combo) || payload.combo < 1 || payload.combo > 188)
    ) {
      socket.emit('gift:error', { message: 'Invalid gift combo' });
      return;
    }
    const safeCombo = payload.combo ?? 1;
    const authoritativeCoins = gift.coinCost * safeCombo;
    const effectiveSenderId = authedUserId || '';

    if (!db) {
      socket.emit('gift:error', { message: 'Gift service unavailable' });
      return;
    }

    if (!isUuid(effectiveSenderId)) {
      socket.emit('gift:error', { message: 'Authentication required to send gifts' });
      return;
    }

    const { data: roomRow, error: roomErr } = await db
      .from('rooms')
      .select('id, host_id, is_live')
      .eq('id', roomId)
      .maybeSingle();
    if (roomErr || !roomRow) {
      socket.emit('gift:error', { message: 'Room not found' });
      return;
    }
    if (!roomRow.is_live) {
      socket.emit('gift:error', { message: 'Room is no longer live' });
      return;
    }

    const roomHostId = roomRow.host_id ? String(roomRow.host_id) : '';
    if (roomHostId) {
      roomHostIds.set(roomId, roomHostId);
    }

    await seedCatalog();

    const useBackpack = Boolean(payload.useBackpack);
    const isAllSeats = payload.receiverId === 'all-seats' || payload.allSeats === true;
    const memSeats = roomSeats.get(roomId) || [];
    const memListeners = roomListeners.get(roomId) || [];
    const activePkSession = pkSessions.get(roomId);

    if (
      activePkSession &&
      (activePkSession.status === 'running' || activePkSession.status === 'countdown') &&
      activePkSession.mode !== 'fourway' &&
      (effectiveSenderId === activePkSession.challengerId ||
        effectiveSenderId === activePkSession.opponentId)
    ) {
      socket.emit('gift:error', {
        message: 'Active PK fighters cannot send gifts during a battle',
      });
      return;
    }

    if (isAllSeats) {
      if (
        activePkSession &&
        (activePkSession.status === 'running' || activePkSession.status === 'countdown') &&
        activePkSession.mode !== 'fourway'
      ) {
        socket.emit('gift:error', {
          message: 'All-seats gifting is disabled during active 1v1 PK battles',
        });
        return;
      }

      const candidateIds = new Set<string>();
      for (const s of memSeats) {
        if (s.userId && isUuid(s.userId) && s.userId !== effectiveSenderId) {
          candidateIds.add(s.userId);
        }
      }
      if (roomHostId && isUuid(roomHostId) && roomHostId !== effectiveSenderId) {
        candidateIds.add(roomHostId);
      }
      if (candidateIds.size === 0) {
        const { data: seatRows } = await db
          .from('room_seats')
          .select('user_id')
          .eq('room_id', roomId)
          .not('user_id', 'is', null);
        for (const r of (seatRows || []) as Array<{ user_id?: string }>) {
          if (r.user_id && isUuid(r.user_id) && r.user_id !== effectiveSenderId) {
            candidateIds.add(String(r.user_id));
          }
        }
      }

      const recipientIds = Array.from(candidateIds);
      if (recipientIds.length === 0) {
        socket.emit('gift:error', { message: 'No eligible seated recipients in this room' });
        return;
      }

      const { multiplier: authoritativeMultiplier, luckyBonus: authoritativeLuckyBonus } =
        computeLuckyOutcome(gift, gift.coinCost, safeCombo * recipientIds.length);
      const totalCoins = gift.coinCost * safeCombo * recipientIds.length;

      const { data: batchData, error: batchError } = await db.rpc('send_all_seats_gift_atomic', {
        p_idempotency_key: idempotencyKey,
        p_sender_id: effectiveSenderId,
        p_receiver_ids: recipientIds,
        p_room_id: roomId,
        p_gift_id: Number(payload.giftId),
        p_combo: safeCombo,
        p_unit_coins: gift.coinCost,
        p_use_inventory: useBackpack,
        p_lucky_bonus: authoritativeLuckyBonus,
      });

      if (batchError) {
        if (isMissingDbObjectError(batchError)) {
          socket.emit('gift:error', {
            code: 'MIGRATION_REQUIRED',
            message: 'All-seats batch gifting requires database migration v16.',
          });
          return;
        }
        socket.emit('gift:error', { message: batchError.message || 'All-seats gift failed' });
        return;
      }

      const batchResult = unwrapRpcObject<{
        status?: string;
        sender_coins?: number;
        inventory_quantity?: number;
        host_points_each?: number;
        total_coins?: number;
      }>(batchData);
      if (!batchResult || (batchResult.status !== 'ok' && batchResult.status !== 'duplicate')) {
        socket.emit('gift:error', { message: 'Failed to process all-seats gift' });
        return;
      }

      const { data: senderRow } = await db
        .from('users')
        .select('coins, name')
        .eq('id', effectiveSenderId)
        .single();
      const senderNewBalance =
        typeof senderRow?.coins === 'number'
          ? senderRow.coins
          : typeof batchResult.sender_coins === 'number'
            ? batchResult.sender_coins
            : null;
      const senderDisplayName =
        typeof senderRow?.name === 'string' && senderRow.name.trim()
          ? senderRow.name.trim()
          : typeof payload.senderName === 'string' && payload.senderName.trim()
            ? payload.senderName.trim()
            : 'Indigo User';

      if (batchResult.status === 'duplicate') {
        socket.emit('gift:ack', {
          idempotencyKey,
          status: 'duplicate',
          senderNewBalance,
          inventoryQuantity: batchResult.inventory_quantity ?? null,
        });
        return;
      }

      socket.emit('gift:ack', {
        idempotencyKey,
        status: 'ok',
        senderNewBalance,
        hostPoints: batchResult.host_points_each,
        luckyBonus: authoritativeLuckyBonus,
        inventoryQuantity: batchResult.inventory_quantity ?? null,
        fromBackpack: useBackpack,
      });

      io.to(roomId).emit('gift:received', {
        ...payload,
        senderId: effectiveSenderId,
        senderName: senderDisplayName,
        receiverId: 'all-seats',
        recipientIds,
        recipientCount: recipientIds.length,
        allSeats: true,
        fromBackpack: useBackpack,
        coins: totalCoins,
        luckyBonus: authoritativeLuckyBonus,
        multiplier: authoritativeMultiplier,
        senderNewBalance,
        ledger: batchResult,
      });

      if (activePkSession && activePkSession.status === 'running' && activePkSession.mode === 'fourway') {
        const perRecipientCoins = gift.coinCost * safeCombo;
        for (const rId of recipientIds) {
          const { pkSide, pkSquadIdx } = deriveServerPkTarget(roomId, rId);
          applyPk(roomId, perRecipientCoins, pkSide, pkSquadIdx, io, {
            userId: effectiveSenderId,
            userName: senderDisplayName,
          });
        }
      }
      return;
    }

    // Single-recipient gifting: require immutable UUID, block self-gifting, verify room membership
    const receiverUuid = typeof payload.receiverId === 'string' ? payload.receiverId.trim() : '';
    if (!isUuid(receiverUuid)) {
      socket.emit('gift:error', { message: 'Invalid recipient ID' });
      return;
    }

    if (receiverUuid === effectiveSenderId) {
      socket.emit('gift:error', { message: 'You cannot send a gift to yourself' });
      return;
    }

    const isPkFighter = Boolean(
      activePkSession &&
        (activePkSession.status === 'running' || activePkSession.status === 'countdown') &&
        (activePkSession.challengerId === receiverUuid || activePkSession.opponentId === receiverUuid),
    );
    let isInRoom =
      receiverUuid === roomHostId ||
      memSeats.some((s) => s.userId === receiverUuid) ||
      memListeners.some((l) => l.userId === receiverUuid) ||
      isPkFighter;
    if (!isInRoom) {
      const { data: seatRow } = await db
        .from('room_seats')
        .select('user_id')
        .eq('room_id', roomId)
        .eq('user_id', receiverUuid)
        .maybeSingle();
      isInRoom = Boolean(seatRow?.user_id);
    }
    logger.info('gift', 'receiver_validation', {
      roomId,
      senderId: effectiveSenderId,
      receiverId: receiverUuid,
      isInRoom,
      isPkFighter,
      useBackpack,
      pkChallengerId: activePkSession?.challengerId,
      pkOpponentId: activePkSession?.opponentId,
    });
    if (!isInRoom) {
      socket.emit('gift:error', { message: 'Recipient is not active in this room' });
      return;
    }

    const { data: receiverRow } = await db
      .from('users')
      .select('id')
      .eq('id', receiverUuid)
      .maybeSingle();
    if (!receiverRow?.id) {
      socket.emit('gift:error', { message: 'Recipient not found' });
      return;
    }

    const { multiplier: authoritativeMultiplier, luckyBonus: authoritativeLuckyBonus } =
      computeLuckyOutcome(gift, gift.coinCost, safeCombo);

    let { data, error } = useBackpack
      ? await db.rpc('send_gift_from_inventory_atomic', {
          p_idempotency_key: idempotencyKey,
          p_sender_id: effectiveSenderId,
          p_receiver_id: receiverUuid,
          p_room_id: roomId,
          p_gift_id: Number(payload.giftId),
          p_combo: safeCombo,
          p_unit_coins: gift.coinCost,
          p_lucky_bonus: authoritativeLuckyBonus,
        })
      : await db.rpc('send_gift_atomic', {
          p_idempotency_key: idempotencyKey,
          p_sender_id: effectiveSenderId,
          p_receiver_id: receiverUuid,
          p_room_id: roomId,
          p_gift_id: Number(payload.giftId),
          p_coins: authoritativeCoins,
          p_lucky_bonus: authoritativeLuckyBonus,
        });

    let errorMessage = error?.message ?? null;
    if (!useBackpack && error && error.message.includes('gift_transactions_gift_id_fkey')) {
      const seedErr = await seedCatalog(true);
      if (!seedErr) {
        const retry = await db.rpc('send_gift_atomic', {
          p_idempotency_key: idempotencyKey,
          p_sender_id: effectiveSenderId,
          p_receiver_id: receiverUuid,
          p_room_id: roomId,
          p_gift_id: Number(payload.giftId),
          p_coins: authoritativeCoins,
          p_lucky_bonus: authoritativeLuckyBonus,
        });
        data = retry.data;
        error = retry.error;
        errorMessage = error?.message ?? null;
      } else {
        errorMessage = `${error.message} (seed failed: ${seedErr})`;
      }
    }
    if (errorMessage) {
      if (useBackpack && isMissingDbObjectError(error)) {
        socket.emit('gift:error', {
          code: 'MIGRATION_REQUIRED',
          message: 'Gift Bag sending requires database migration v16.',
        });
        return;
      }
      socket.emit('gift:error', { message: errorMessage });
      return;
    }

    const rpcResult = unwrapRpcObject<{
      status?: string;
      host_points?: number;
      lucky_bonus?: number;
      inventory_quantity?: number;
    }>(data);
    if (!rpcResult || (rpcResult.status !== 'ok' && rpcResult.status !== 'duplicate')) {
      socket.emit('gift:error', { message: 'Failed to process gift' });
      return;
    }

    let senderNewBalance: number | null = null;
    let senderDisplayName =
      typeof payload.senderName === 'string' && payload.senderName.trim()
        ? payload.senderName.trim()
        : 'Indigo User';
    const { data: senderRow } = await db
      .from('users')
      .select('coins, name')
      .eq('id', effectiveSenderId)
      .single();
    if (senderRow && typeof senderRow.coins === 'number') {
      senderNewBalance = senderRow.coins;
    }
    if (senderRow && typeof (senderRow as { name?: string }).name === 'string' && (senderRow as { name: string }).name.trim()) {
      senderDisplayName = (senderRow as { name: string }).name.trim();
    }

    if (rpcResult.status === 'duplicate') {
      socket.emit('gift:ack', {
        idempotencyKey,
        status: 'duplicate',
        senderNewBalance,
        inventoryQuantity: rpcResult.inventory_quantity ?? null,
      });
      return;
    }

    socket.emit('gift:ack', {
      idempotencyKey,
      status: 'ok',
      senderNewBalance,
      hostPoints: rpcResult.host_points,
      luckyBonus: authoritativeLuckyBonus,
      inventoryQuantity: rpcResult.inventory_quantity ?? null,
      fromBackpack: useBackpack,
    });

    io.to(roomId).emit('gift:received', {
      ...payload,
      senderId: effectiveSenderId,
      senderName: senderDisplayName,
      receiverId: receiverUuid,
      allSeats: false,
      fromBackpack: useBackpack,
      coins: authoritativeCoins,
      luckyBonus: authoritativeLuckyBonus,
      multiplier: authoritativeMultiplier,
      senderNewBalance,
      ledger: rpcResult,
    });

    const { pkSide, pkSquadIdx } = deriveServerPkTarget(roomId, receiverUuid);
    applyPk(roomId, authoritativeCoins, pkSide, pkSquadIdx, io, {
      userId: effectiveSenderId,
      userName: senderDisplayName,
    });
  });
}
