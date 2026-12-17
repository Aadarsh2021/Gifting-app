import { computePkStageLayout, PkStageLayout, PkStageLayoutInput } from './pkLayout';

export { computePkStageLayout };
export type { PkStageLayout, PkStageLayoutInput };

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export interface VoiceRoomLayoutInput {
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  totalSeats: number;
  hasNotice?: boolean;
  hasAudienceStrip?: boolean;
}

export interface VoiceRoomLayout {
  isLandscape: boolean;
  isCompact: boolean;
  isShort: boolean;
  isTablet: boolean;
  containerPad: number;
  cols: number;
  seatGap: number;
  seatCircleSize: number;
  hostAvatarSize: number;
  seatGridMaxHeight: number;
  chatAreaHeight: number;
}

export function computeVoiceRoomLayout(input: VoiceRoomLayoutInput): VoiceRoomLayout {
  const {
    width,
    height,
    topInset,
    bottomInset,
    totalSeats,
    hasNotice = false,
    hasAudienceStrip = true,
  } = input;

  const isLandscape = width > height;
  const isCompact = width < 360;
  const isShort = height < 660;
  const isTablet = width >= 768;
  const containerPad = isCompact ? 12 : 16;

  const padTop = Math.max(topInset + 8, 16);
  const padBottom = Math.max(bottomInset + 10, 16);
  const usableHeight = Math.max(360, height - padTop - padBottom);

  const cols = totalSeats > 15 ? (isTablet ? 6 : 5) : isTablet ? 6 : 4;
  const seatGap = totalSeats > 15 ? 6 : 8;
  const seatCircleSize = totalSeats > 15 ? (isCompact ? 40 : 46) : isCompact ? 44 : 52;
  const hostAvatarSize = isShort ? 52 : isCompact ? 58 : 66;

  const topBarReserve = isLandscape ? 58 : 76;
  const noticeReserve = hasNotice ? 34 : 0;
  const hostHeroReserve = hostAvatarSize + 44;
  const audienceReserve = hasAudienceStrip ? 36 : 0;
  const chatControlsReserve = 78;
  const bottomDockReserve = 50;

  const remaining = Math.max(
    180,
    usableHeight -
      topBarReserve -
      noticeReserve -
      hostHeroReserve -
      audienceReserve -
      chatControlsReserve -
      bottomDockReserve -
      16,
  );

  const seatGridMaxHeight = clamp(Math.round(remaining * 0.56), 120, 260);
  const chatAreaHeight = clamp(remaining - seatGridMaxHeight, 88, 220);

  return {
    isLandscape,
    isCompact,
    isShort,
    isTablet,
    containerPad,
    cols,
    seatGap,
    seatCircleSize,
    hostAvatarSize,
    seatGridMaxHeight,
    chatAreaHeight,
  };
}

export type VideoGridMode = 'single' | 'split' | 'grid2x2' | 'paginated';

export interface VideoRoomLayoutInput {
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  activeParticipantCount: number;
  hasNotice?: boolean;
}

export interface VideoRoomLayout {
  isLandscape: boolean;
  isCompact: boolean;
  isShort: boolean;
  containerPad: number;
  gridMode: VideoGridMode;
  stageHeight: number;
  tileHeight: number;
  chatAreaHeight: number;
}

export function computeVideoRoomLayout(input: VideoRoomLayoutInput): VideoRoomLayout {
  const {
    width,
    height,
    topInset,
    bottomInset,
    activeParticipantCount,
    hasNotice = false,
  } = input;

  const isLandscape = width > height;
  const isCompact = width < 360;
  const isShort = height < 660;
  const containerPad = isCompact ? 12 : 16;

  const padTop = Math.max(topInset + 8, 16);
  const padBottom = Math.max(bottomInset + 10, 16);
  const usableHeight = Math.max(360, height - padTop - padBottom);

  const topBarReserve = isLandscape ? 58 : 76;
  const noticeReserve = hasNotice ? 34 : 0;
  const chatControlsReserve = 78;
  const bottomDockReserve = 50;

  const chatAreaHeight = isLandscape
    ? clamp(Math.round(usableHeight * 0.2), 72, 110)
    : clamp(Math.round(usableHeight * 0.16), 92, 148);

  const stageBudget = Math.max(
    170,
    usableHeight -
      topBarReserve -
      noticeReserve -
      chatAreaHeight -
      chatControlsReserve -
      bottomDockReserve -
      18,
  );

  const count = Math.max(1, activeParticipantCount);
  const gridMode: VideoGridMode =
    count === 1 ? 'single' : count === 2 ? 'split' : count <= 4 ? 'grid2x2' : 'paginated';

  const stageChromeReserve = 42;
  const innerAvailable = Math.max(120, stageBudget - stageChromeReserve);

  let tileHeight: number;
  if (gridMode === 'single') {
    tileHeight = clamp(innerAvailable, 160, 360);
  } else if (gridMode === 'split') {
    tileHeight = isLandscape
      ? clamp(innerAvailable, 140, 260)
      : clamp(Math.floor((innerAvailable - 8) / 2), 110, 220);
  } else {
    tileHeight = clamp(Math.floor((innerAvailable - 8) / 2), 92, 190);
  }

  return {
    isLandscape,
    isCompact,
    isShort,
    containerPad,
    gridMode,
    stageHeight: stageBudget,
    tileHeight,
    chatAreaHeight,
  };
}
