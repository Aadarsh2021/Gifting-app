export interface PkStageLayoutInput {
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  hasNotice?: boolean;
  hasSupporters?: boolean;
}

export interface PkStageLayout {
  isLandscape: boolean;
  isCompact: boolean;
  isShort: boolean;
  containerPad: number;
  chatAreaHeight: number;
  pkVideoTileHeight: number;
  pkStageMaxHeight: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computePkStageLayout(input: PkStageLayoutInput): PkStageLayout {
  const { width, height, topInset, bottomInset, hasNotice = false, hasSupporters = false } = input;
  const isLandscape = width > height;
  const isCompact = width < 360;
  const isShort = height < 660;
  const containerPad = isCompact ? 12 : 16;

  const padTop = Math.max(topInset + 8, 16);
  const padBottom = Math.max(bottomInset + 10, 16);
  const usableHeight = Math.max(320, height - padTop - padBottom);

  const topBarReserve = isLandscape ? 58 : 74;
  const noticeReserve = hasNotice ? 34 : 0;
  const bottomDockReserve = 48;
  const chatControlsReserve = 78;

  const chatAreaHeight = isLandscape
    ? clamp(Math.round(usableHeight * 0.2), 68, 100)
    : clamp(Math.round(usableHeight * 0.135), 84, 120);

  const stageBudget = Math.max(
    180,
    usableHeight - topBarReserve - noticeReserve - chatAreaHeight - chatControlsReserve - bottomDockReserve - 20,
  );

  const pkChromeReserve = (isLandscape ? 88 : 112) + (hasSupporters ? 26 : 0);
  const availableForTiles = Math.max(120, stageBudget - pkChromeReserve);

  const pkVideoTileHeight = isLandscape
    ? clamp(Math.round(availableForTiles), 116, 220)
    : clamp(Math.floor((availableForTiles - 8) / 2), 96, 230);

  return {
    isLandscape,
    isCompact,
    isShort,
    containerPad,
    chatAreaHeight,
    pkVideoTileHeight,
    pkStageMaxHeight: stageBudget,
  };
}
