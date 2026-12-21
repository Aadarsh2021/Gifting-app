-- =============================================================================
-- Migration v23 (PROPOSED — DO NOT APPLY TO PRODUCTION WITHOUT APPROVAL):
-- VoiceRoom Seat Lifecycle Hardening — Consolidated Forward Migration
--
-- Why this exists:
-- Live dev Supabase audit showed public.mutate_room_seat_atomic is still on v11
-- (missing v15 atomic 'switch', v17 'toggle_lock', HOST_SEAT_RESERVED guard,
-- and occupied-seat lock eviction).
--
-- This forward migration replaces public.mutate_room_seat_atomic idempotently
-- without editing historical migrations (v11, v15, v16, v17).
-- Preserves:
--   - Exact 7-arg signature & service_role-only GRANT
--   - Both prevUserId (v16/v17) and previous_user_id (v11/v15) response keys
--   - coinsEarned: 0 field in seats JSON payload for client/test compatibility
--   - effectiveAction ('lock' | 'unlock') for toggle_lock callers
--   - p_from_seat_no is NOT added to preserve backward compatibility with all
--     existing backend callers and tests.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.mutate_room_seat_atomic(
  p_room_id TEXT,
  p_action TEXT,
  p_seat_no INT,
  p_user_id UUID DEFAULT NULL,
  p_user_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL,
  p_via_invite BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room RECORD;
  v_seat public.room_seats%ROWTYPE;
  v_resolved_action TEXT;
  v_other_seat_no INT;
  v_other_muted BOOLEAN := FALSE;
  v_max_seats INT := 12;
  v_i INT;
  v_changed BOOLEAN := FALSE;
  v_prev_user_id UUID := NULL;
  v_seats JSONB;
BEGIN
  IF p_room_id IS NULL OR length(trim(p_room_id)) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_ROOM_ID', 'message', 'Invalid room ID');
  END IF;

  IF p_seat_no IS NULL OR p_seat_no < 1 OR p_seat_no > 30 THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_SEAT', 'message', 'Invalid seat number');
  END IF;

  IF p_action IS NULL OR p_action NOT IN ('take', 'switch', 'leave', 'lock', 'unlock', 'toggle_lock', 'mute', 'unmute', 'kick') THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_ACTION', 'message', 'Invalid seat action');
  END IF;

  SELECT id, host_id, is_live, max_seats
  INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'ROOM_NOT_FOUND', 'message', 'Room does not exist');
  END IF;

  IF NOT v_room.is_live AND p_action <> 'leave' THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'ROOM_ENDED', 'message', 'Room is no longer live');
  END IF;

  v_max_seats := LEAST(30, GREATEST(2, COALESCE(v_room.max_seats, 12)));
  IF p_seat_no > v_max_seats THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_NOT_FOUND', 'message', 'Seat does not exist');
  END IF;

  FOR v_i IN 1..v_max_seats LOOP
    INSERT INTO public.room_seats (room_id, seat_no, is_locked, is_muted)
    VALUES (p_room_id, v_i, (v_i = v_max_seats), TRUE)
    ON CONFLICT (room_id, seat_no) DO NOTHING;
  END LOOP;

  PERFORM 1
  FROM public.room_seats
  WHERE room_id = p_room_id
  ORDER BY seat_no
  FOR UPDATE;

  SELECT *
  INTO v_seat
  FROM public.room_seats
  WHERE room_id = p_room_id AND seat_no = p_seat_no;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_NOT_FOUND', 'message', 'Seat does not exist');
  END IF;

  IF p_action = 'toggle_lock' THEN
    v_resolved_action := CASE WHEN v_seat.is_locked THEN 'unlock' ELSE 'lock' END;
  ELSE
    v_resolved_action := p_action;
  END IF;

  IF p_seat_no = 1 AND v_resolved_action IN ('take', 'switch') THEN
    IF v_room.host_id IS NULL OR p_user_id IS NULL OR v_room.host_id <> p_user_id THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'HOST_SEAT_RESERVED',
        'message', 'Seat #1 is reserved for the room host'
      );
    END IF;
  END IF;

  IF v_resolved_action = 'lock' THEN
    IF p_seat_no = 1 THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'FORBIDDEN',
        'message', 'Host seat #1 cannot be locked'
      );
    END IF;

    IF v_seat.user_id IS NOT NULL AND v_room.host_id IS NOT NULL AND v_seat.user_id = v_room.host_id THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'FORBIDDEN',
        'message', 'Host seat cannot be locked'
      );
    END IF;
  END IF;

  IF v_resolved_action = 'take' THEN
    IF p_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'UNAUTHORIZED', 'message', 'Authenticated user required');
    END IF;
    IF v_seat.is_locked AND NOT COALESCE(p_via_invite, FALSE) THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_LOCKED', 'message', 'Seat is locked; request mic from host');
    END IF;
    IF v_seat.user_id IS NOT NULL AND v_seat.user_id <> p_user_id THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_TAKEN', 'message', 'Seat already taken');
    END IF;
    IF v_seat.user_id = p_user_id THEN
      v_changed := FALSE;
    ELSE
      SELECT seat_no
      INTO v_other_seat_no
      FROM public.room_seats
      WHERE room_id = p_room_id AND seat_no <> p_seat_no AND user_id = p_user_id
      LIMIT 1;

      IF FOUND THEN
        RETURN jsonb_build_object(
          'ok', FALSE,
          'code', 'ALREADY_SEATED',
          'message', format('Already seated on Seat #%s; leave it first', v_other_seat_no)
        );
      END IF;

      UPDATE public.room_seats
      SET
        user_id = p_user_id,
        user_name = COALESCE(NULLIF(trim(p_user_name), ''), 'Speaker'),
        avatar_url = NULLIF(trim(COALESCE(p_avatar_url, '')), ''),
        is_locked = FALSE,
        is_muted = FALSE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;

      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'switch' THEN
    IF p_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'UNAUTHORIZED', 'message', 'Authenticated user required');
    END IF;
    IF v_seat.is_locked AND NOT COALESCE(p_via_invite, FALSE) THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_LOCKED', 'message', 'Destination seat is locked');
    END IF;
    IF v_seat.user_id IS NOT NULL AND v_seat.user_id <> p_user_id THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_OCCUPIED', 'message', 'Destination seat is already occupied');
    END IF;
    IF v_seat.user_id = p_user_id THEN
      v_changed := FALSE;
    ELSE
      SELECT seat_no, is_muted
      INTO v_other_seat_no, v_other_muted
      FROM public.room_seats
      WHERE room_id = p_room_id AND user_id = p_user_id
      LIMIT 1;

      IF NOT FOUND THEN
        RETURN jsonb_build_object(
          'ok', FALSE,
          'code', 'NOT_SEATED',
          'message', 'You must occupy a seat before switching'
        );
      END IF;

      UPDATE public.room_seats
      SET
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = v_other_seat_no;

      UPDATE public.room_seats
      SET
        user_id = p_user_id,
        user_name = COALESCE(NULLIF(trim(p_user_name), ''), 'Speaker'),
        avatar_url = NULLIF(trim(COALESCE(p_avatar_url, '')), ''),
        is_locked = FALSE,
        is_muted = COALESCE(v_other_muted, FALSE),
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;

      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action IN ('leave', 'kick') THEN
    IF v_seat.user_id IS NOT NULL THEN
      v_prev_user_id := v_seat.user_id;
      UPDATE public.room_seats
      SET
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'lock' THEN
    IF NOT v_seat.is_locked OR v_seat.user_id IS NOT NULL THEN
      v_prev_user_id := v_seat.user_id;
      UPDATE public.room_seats
      SET
        is_locked = TRUE,
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'unlock' THEN
    IF v_seat.is_locked THEN
      UPDATE public.room_seats
      SET is_locked = FALSE, updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'mute' THEN
    IF NOT v_seat.is_muted THEN
      UPDATE public.room_seats
      SET is_muted = TRUE, updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'unmute' THEN
    IF v_seat.user_id IS NULL THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_EMPTY', 'message', 'Cannot unmute an empty seat');
    END IF;
    IF v_seat.is_muted THEN
      UPDATE public.room_seats
      SET is_muted = FALSE, updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSE
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_ACTION', 'message', 'Invalid seat action');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'seatNo', rs.seat_no,
        'userId', COALESCE(rs.user_id::text, ''),
        'userName', COALESCE(rs.user_name, CASE WHEN rs.user_id IS NOT NULL THEN 'Speaker' ELSE 'Open' END),
        'avatar', COALESCE(rs.avatar_url, ''),
        'locked', rs.is_locked,
        'muted', rs.is_muted,
        'speaking', (rs.user_id IS NOT NULL AND NOT rs.is_muted),
        'coinsEarned', 0
      )
      ORDER BY rs.seat_no
    ),
    '[]'::jsonb
  )
  INTO v_seats
  FROM public.room_seats rs
  WHERE rs.room_id = p_room_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'changed', v_changed,
    'prevUserId', CASE WHEN v_prev_user_id IS NOT NULL THEN v_prev_user_id::text ELSE NULL END,
    'previous_user_id', CASE WHEN v_prev_user_id IS NOT NULL THEN v_prev_user_id::text ELSE NULL END,
    'effectiveAction', CASE WHEN v_resolved_action IN ('lock', 'unlock') THEN v_resolved_action ELSE NULL END,
    'seats', v_seats
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mutate_room_seat_atomic(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_room_seat_atomic(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

COMMIT;
