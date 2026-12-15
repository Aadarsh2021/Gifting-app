import crypto from 'node:crypto';
import { Server, Socket } from 'socket.io';
import { GIFT_CATALOG } from '../lib/constants';
import { isUuid, supabase } from '../lib/supabase';
import { ensureGiftsCatalogSeeded } from '../services/gifts';
import { applyGiftPkScore } from '../services/pk';

export function attachGiftHandlers(socket: Socket, io: Server, authedUserId: string) {
  socket.on(
    'gift:send',
    async (payload: {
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
    }) => {
      const gift = GIFT_CATALOG[Number(payload.giftId)];
      if (!gift) {
        socket.emit('gift:error', { message: 'Unknown gift selected' });
        return;
      }
      const safeCombo =
        Number.isInteger(payload.combo) && (payload.combo ?? 0) >= 1 && (payload.combo ?? 0) <= 188
          ? Number(payload.combo)
          : 1;
      const authoritativeCoins = gift.coinCost * safeCombo;
      const wonLucky = gift.isLucky && crypto.randomInt(0, 100) >= 65;
      const authoritativeMultiplier = wonLucky
        ? crypto.randomInt(2, gift.maxMultiplier + 1)
        : 1;
      const authoritativeLuckyBonus =
        authoritativeMultiplier > 1
          ? Math.floor(authoritativeCoins * 0.25 * authoritativeMultiplier)
          : 0;
      const effectiveSenderId = authedUserId || payload.senderId || '';

      if (supabase && isUuid(effectiveSenderId)) {
        let resolvedReceiverUuid: string | null = isUuid(payload.receiverId)
          ? payload.receiverId
          : null;

        if (!resolvedReceiverUuid && payload.receiverId && payload.receiverId !== 'all-seats') {
          const { data: targetRow } = await supabase
            .from('users')
            .select('id')
            .ilike('name', payload.receiverId)
            .limit(1)
            .maybeSingle();
          if (targetRow?.id && isUuid(String(targetRow.id))) {
            resolvedReceiverUuid = String(targetRow.id);
          }
        }

        if (resolvedReceiverUuid) {
          await ensureGiftsCatalogSeeded();
          const rpcParams = {
            p_idempotency_key: payload.idempotencyKey,
            p_sender_id: effectiveSenderId,
            p_receiver_id: resolvedReceiverUuid,
            p_room_id: payload.roomId,
            p_gift_id: Number(payload.giftId),
            p_coins: authoritativeCoins,
            p_lucky_bonus: authoritativeLuckyBonus,
          };
          let { data, error } = await supabase.rpc('send_gift_atomic', rpcParams);
          let errorMessage = error?.message ?? null;
          if (error && error.message.includes('gift_transactions_gift_id_fkey')) {
            const seedErr = await ensureGiftsCatalogSeeded(true);
            if (!seedErr) {
              const retry = await supabase.rpc('send_gift_atomic', rpcParams);
              data = retry.data;
              error = retry.error;
              errorMessage = error?.message ?? null;
            } else {
              errorMessage = `${error.message} (seed failed: ${seedErr})`;
            }
          }
          if (errorMessage) {
            socket.emit('gift:error', { message: errorMessage });
            return;
          }
          let senderNewBalance: number | null = null;
          const { data: senderRow } = await supabase
            .from('users')
            .select('coins')
            .eq('id', effectiveSenderId)
            .single();
          if (senderRow && typeof senderRow.coins === 'number') {
            senderNewBalance = senderRow.coins;
          }
          io.to(payload.roomId).emit('gift:received', {
            ...payload,
            senderId: effectiveSenderId,
            coins: authoritativeCoins,
            luckyBonus: authoritativeLuckyBonus,
            multiplier: authoritativeMultiplier,
            senderNewBalance,
            ledger: data,
          });
          applyGiftPkScore(payload.roomId, authoritativeCoins, payload.pkSide, payload.pkSquadIdx, io);
          return;
        }

        // Demo/all-seats recipient: still deduct sender's real coins atomically
        const { error: deductError } = await supabase.rpc('play_room_game_atomic', {
          p_user_id: effectiveSenderId,
          p_bet: authoritativeCoins,
          p_payout: authoritativeLuckyBonus,
          p_idempotency_key: `gift-${payload.idempotencyKey}`,
        });
        if (deductError) {
          socket.emit('gift:error', { message: deductError.message });
          return;
        }
        let senderNewBalance: number | null = null;
        const { data: senderRow } = await supabase
          .from('users')
          .select('coins')
          .eq('id', effectiveSenderId)
          .single();
        if (senderRow && typeof senderRow.coins === 'number') {
          senderNewBalance = senderRow.coins;
        }
        const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
        io.to(payload.roomId).emit('gift:received', {
          ...payload,
          senderId: effectiveSenderId,
          coins: authoritativeCoins,
          luckyBonus: authoritativeLuckyBonus,
          multiplier: authoritativeMultiplier,
          senderNewBalance,
          ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
        });
        applyGiftPkScore(payload.roomId, authoritativeCoins, payload.pkSide, payload.pkSquadIdx, io);
        return;
      }

      const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
      io.to(payload.roomId).emit('gift:received', {
        ...payload,
        senderId: effectiveSenderId,
        coins: authoritativeCoins,
        luckyBonus: authoritativeLuckyBonus,
        multiplier: authoritativeMultiplier,
        senderNewBalance: null,
        ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
      });
      applyGiftPkScore(payload.roomId, authoritativeCoins, payload.pkSide, payload.pkSquadIdx, io);
    },
  );
}
