import type { GiftRecipientOption, PKGiftContext } from '../../../components/GiftTrayModal';

export type PKParticipantRole =
  | 'RED_FIGHTER'
  | 'BLUE_FIGHTER'
  | 'ROOM_HOST'
  | 'SEATED_GUEST'
  | 'VIEWER';

export interface PKRoleInfo {
  primaryRole: PKParticipantRole;
  isRoomHost: boolean;
  isRedFighter: boolean;
  isBlueFighter: boolean;
  isActivePkFighter: boolean;
  canSendGifts: boolean;
}

export function resolvePkRole(params: {
  userId?: string;
  hostUserId?: string;
  isPk1v1Active: boolean;
  challengerId?: string;
  opponentId?: string;
  mySeatNo: number | null;
}): PKRoleInfo {
  const { userId, hostUserId, isPk1v1Active, challengerId, opponentId, mySeatNo } = params;
  const isRoomHost = Boolean(userId && hostUserId && userId === hostUserId);
  const redId = challengerId || hostUserId || '';
  const isRedFighter = isPk1v1Active && Boolean(userId && redId && userId === redId);
  const isBlueFighter =
    isPk1v1Active && Boolean(userId && opponentId && userId === opponentId && opponentId !== redId);
  const isActivePkFighter = isRedFighter || isBlueFighter;
  const primaryRole: PKParticipantRole = isRedFighter
    ? 'RED_FIGHTER'
    : isBlueFighter
      ? 'BLUE_FIGHTER'
      : isRoomHost
        ? 'ROOM_HOST'
        : mySeatNo !== null
          ? 'SEATED_GUEST'
          : 'VIEWER';

  return {
    primaryRole,
    isRoomHost,
    isRedFighter,
    isBlueFighter,
    isActivePkFighter,
    canSendGifts: !isActivePkFighter,
  };
}

export interface PkGiftSeatInput {
  seatNo: number;
  userId: string;
  userName: string;
  avatar?: string;
}

export interface PkGiftListenerInput {
  userId: string;
  userName?: string;
  avatar?: string;
}

export interface BuildPkGiftStateParams {
  isPk1v1Active: boolean;
  pkMode: string;
  pkStatus: string;
  challengerId?: string;
  challengerName?: string;
  opponentId?: string;
  opponentName: string;
  opponentAvatar?: string;
  hostUserId?: string;
  hostName: string;
  hostAvatar?: string;
  seats: PkGiftSeatInput[];
  listenersList: PkGiftListenerInput[];
  livekitParticipantIds: Set<string>;
  cameraTrackParticipantIds?: Set<string>;
  currentUserId?: string;
  participantId: string;
}

export function isFighterActiveInRoom(
  uid: string,
  params: Pick<
    BuildPkGiftStateParams,
    'hostUserId' | 'seats' | 'listenersList' | 'livekitParticipantIds' | 'cameraTrackParticipantIds'
  >,
): boolean {
  if (!uid) return false;
  return (
    uid === params.hostUserId ||
    params.seats.some((s) => s.userId === uid) ||
    params.listenersList.some((l) => l.userId === uid) ||
    params.livekitParticipantIds.has(uid) ||
    Boolean(params.cameraTrackParticipantIds?.has(uid))
  );
}

function findUserAvatar(
  uid: string,
  seats: PkGiftSeatInput[],
  listenersList: PkGiftListenerInput[],
  fallback?: string,
): string | undefined {
  if (!uid) return fallback;
  return (
    seats.find((s) => s.userId === uid)?.avatar ||
    listenersList.find((l) => l.userId === uid)?.avatar ||
    fallback
  );
}

export function buildPkGiftState(params: BuildPkGiftStateParams): {
  pkRedId: string;
  pkBlueId: string;
  pkContext: PKGiftContext | undefined;
  recipientOptions: GiftRecipientOption[];
} {
  const {
    isPk1v1Active,
    pkMode,
    pkStatus,
    challengerId,
    challengerName,
    opponentId,
    opponentName,
    opponentAvatar,
    hostUserId,
    hostName,
    hostAvatar,
    seats,
    listenersList,
    livekitParticipantIds,
    cameraTrackParticipantIds,
    currentUserId,
    participantId,
  } = params;

  const pkRedId = challengerId || hostUserId || seats[0]?.userId || '';
  const fallbackSeat2Id =
    !isPk1v1Active && seats[1]?.userId && seats[1].userId !== pkRedId ? seats[1].userId : '';
  const pkBlueId = opponentId || fallbackSeat2Id;

  const availabilityParams = {
    hostUserId,
    seats,
    listenersList,
    livekitParticipantIds,
    cameraTrackParticipantIds,
  };

  const redAvailable = isFighterActiveInRoom(pkRedId, availabilityParams);
  const blueAvailable = Boolean(pkBlueId && pkBlueId !== pkRedId) && isFighterActiveInRoom(pkBlueId, availabilityParams);

  const pkContext: PKGiftContext | undefined = isPk1v1Active
    ? {
        active: true,
        red: {
          id: pkRedId,
          name: challengerName || hostName,
          avatar: findUserAvatar(pkRedId, seats, listenersList, hostAvatar),
          available: redAvailable,
        },
        blue: {
          id: pkBlueId,
          name: opponentName,
          avatar: opponentAvatar || findUserAvatar(pkBlueId, seats, listenersList),
          available: blueAvailable,
        },
      }
    : undefined;

  const seatRecipientOptions: GiftRecipientOption[] = seats
    .filter((s) => s.userId && s.userId !== currentUserId && s.userId !== participantId)
    .map((s) => ({
      id: s.userId,
      name: s.userName,
      avatar: s.avatar,
      badge: s.seatNo === 1 ? 'HOST' : `SEAT #${s.seatNo}`,
      accentColor: s.seatNo === 1 ? '#F5D08A' : '#CBD5E1',
      pkSide:
        pkStatus === 'running' && (pkMode === 'voice' || pkMode === 'video')
          ? s.userId === pkRedId
            ? ('red' as const)
            : s.userId === pkBlueId
              ? ('blue' as const)
              : undefined
          : undefined,
      fourWayIdx:
        pkStatus === 'running' && pkMode === 'fourway' && s.seatNo >= 1 && s.seatNo <= 4
          ? s.seatNo - 1
          : undefined,
    }));

  const recipientOptions: GiftRecipientOption[] = isPk1v1Active
    ? [
        ...(pkContext?.red && pkContext.red.id
          ? [
              {
                id: pkContext.red.id,
                name: pkContext.red.name,
                avatar: pkContext.red.avatar,
                badge: 'RED TEAM',
                accentColor: '#E11D48',
                pkSide: 'red' as const,
                available: pkContext.red.available,
              },
            ]
          : []),
        ...(pkContext?.blue && pkContext.blue.id
          ? [
              {
                id: pkContext.blue.id,
                name: pkContext.blue.name,
                avatar: pkContext.blue.avatar,
                badge: 'BLUE TEAM',
                accentColor: '#9333EA',
                pkSide: 'blue' as const,
                available: pkContext.blue.available,
              },
            ]
          : []),
      ].filter((o) => o.id !== currentUserId && o.id !== participantId)
    : hostUserId &&
        hostUserId !== currentUserId &&
        hostUserId !== participantId &&
        !seatRecipientOptions.some((o) => o.id === hostUserId)
      ? [
          {
            id: hostUserId,
            name: hostName,
            avatar: hostAvatar,
            badge: 'HOST',
            accentColor: '#F5D08A',
            fourWayIdx: pkStatus === 'running' && pkMode === 'fourway' ? 0 : undefined,
          },
          ...seatRecipientOptions,
        ]
      : seatRecipientOptions;

  return {
    pkRedId,
    pkBlueId,
    pkContext,
    recipientOptions,
  };
}
