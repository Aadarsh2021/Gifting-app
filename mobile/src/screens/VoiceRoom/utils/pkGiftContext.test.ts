import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPkGiftState, BuildPkGiftStateParams, resolvePkRole } from './pkGiftContext';
import { computePkStageLayout, computeVideoRoomLayout, computeVoiceRoomLayout } from './roomLayout';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const BLUE_ID = '22222222-2222-4222-8222-222222222222';
const VIEWER_ID = '33333333-3333-4333-8333-333333333333';

function baseParams(): BuildPkGiftStateParams {
  return {
    isPk1v1Active: true,
    pkMode: 'voice',
    pkStatus: 'running',
    challengerId: HOST_ID,
    challengerName: 'RedHost',
    opponentId: BLUE_ID,
    opponentName: 'BlueFighter',
    opponentAvatar: 'https://cdn.example/blue.png',
    hostUserId: HOST_ID,
    hostName: 'RedHost',
    hostAvatar: 'https://cdn.example/red.png',
    seats: [
      { seatNo: 1, userId: HOST_ID, userName: 'RedHost', avatar: 'https://cdn.example/red.png' },
    ],
    listenersList: [{ userId: HOST_ID }, { userId: BLUE_ID }, { userId: VIEWER_ID }],
    livekitParticipantIds: new Set<string>(),
    cameraTrackParticipantIds: new Set<string>(),
    currentUserId: VIEWER_ID,
    participantId: VIEWER_ID,
  };
}

test('1. Blue active in listenersList but not in seats[1] is available and selectable', () => {
  const { pkContext, recipientOptions } = buildPkGiftState(baseParams());
  assert.equal(pkContext?.red?.id, HOST_ID);
  assert.equal(pkContext?.red?.available, true);
  assert.equal(pkContext?.blue?.id, BLUE_ID);
  assert.equal(pkContext?.blue?.available, true);
  const blueOpt = recipientOptions.find((o) => o.pkSide === 'blue');
  assert.equal(blueOpt?.id, BLUE_ID);
  assert.equal(blueOpt?.available, true);
});

test('2. Blue active and seated elsewhere (seatNo 4) is available with seat avatar', () => {
  const p = baseParams();
  p.opponentAvatar = undefined;
  p.listenersList = [{ userId: HOST_ID }, { userId: VIEWER_ID }];
  p.seats.push({
    seatNo: 4,
    userId: BLUE_ID,
    userName: 'BlueFighter',
    avatar: 'https://cdn.example/blue-seat4.png',
  });
  const { pkContext } = buildPkGiftState(p);
  assert.equal(pkContext?.blue?.id, BLUE_ID);
  assert.equal(pkContext?.blue?.available, true);
  assert.equal(pkContext?.blue?.avatar, 'https://cdn.example/blue-seat4.png');
});

test('3. Blue active via LiveKit participant connection is available even if listenersList is stale', () => {
  const p = baseParams();
  p.listenersList = [{ userId: HOST_ID }, { userId: VIEWER_ID }];
  p.livekitParticipantIds = new Set([HOST_ID, BLUE_ID, VIEWER_ID]);
  const { pkContext } = buildPkGiftState(p);
  assert.equal(pkContext?.blue?.id, BLUE_ID);
  assert.equal(pkContext?.blue?.available, true);
});

test('4. Blue disconnecting disables only Blue while Red stays available', () => {
  const p = baseParams();
  p.listenersList = [{ userId: HOST_ID }, { userId: VIEWER_ID }];
  p.livekitParticipantIds = new Set([HOST_ID, VIEWER_ID]);
  const { pkContext, recipientOptions } = buildPkGiftState(p);
  assert.equal(pkContext?.red?.available, true);
  assert.equal(pkContext?.blue?.available, false);
  assert.equal(recipientOptions.find((o) => o.pkSide === 'red')?.available, true);
  assert.equal(recipientOptions.find((o) => o.pkSide === 'blue')?.available, false);
});

test('5. Blue reconnecting restores Blue availability', () => {
  const p = baseParams();
  p.listenersList = [{ userId: HOST_ID }, { userId: VIEWER_ID }];
  let state = buildPkGiftState(p);
  assert.equal(state.pkContext?.blue?.available, false);

  p.livekitParticipantIds = new Set([HOST_ID, BLUE_ID, VIEWER_ID]);
  state = buildPkGiftState(p);
  assert.equal(state.pkContext?.blue?.available, true);
});

test('6. Red and Blue expose distinct authoritative receiver IDs', () => {
  const { pkRedId, pkBlueId, recipientOptions } = buildPkGiftState(baseParams());
  assert.equal(pkRedId, HOST_ID);
  assert.equal(pkBlueId, BLUE_ID);
  assert.notEqual(pkRedId, pkBlueId);
  assert.equal(recipientOptions.find((o) => o.pkSide === 'red')?.id, HOST_ID);
  assert.equal(recipientOptions.find((o) => o.pkSide === 'blue')?.id, BLUE_ID);
});

test('7. resolvePkRole classifies RED_FIGHTER, BLUE_FIGHTER, SEATED_GUEST, VIEWER, and restores gifts after PK', () => {
  const GUEST_ID = '44444444-4444-4444-8444-444444444444';

  const redRole = resolvePkRole({
    userId: HOST_ID,
    hostUserId: HOST_ID,
    isPk1v1Active: true,
    challengerId: HOST_ID,
    opponentId: BLUE_ID,
    mySeatNo: 1,
  });
  assert.equal(redRole.primaryRole, 'RED_FIGHTER');
  assert.equal(redRole.isRoomHost, true);
  assert.equal(redRole.canSendGifts, false);

  const blueRole = resolvePkRole({
    userId: BLUE_ID,
    hostUserId: HOST_ID,
    isPk1v1Active: true,
    challengerId: HOST_ID,
    opponentId: BLUE_ID,
    mySeatNo: null,
  });
  assert.equal(blueRole.primaryRole, 'BLUE_FIGHTER');
  assert.equal(blueRole.isRoomHost, false);
  assert.equal(blueRole.canSendGifts, false);

  const seatedGuestRole = resolvePkRole({
    userId: GUEST_ID,
    hostUserId: HOST_ID,
    isPk1v1Active: true,
    challengerId: HOST_ID,
    opponentId: BLUE_ID,
    mySeatNo: 2,
  });
  assert.equal(seatedGuestRole.primaryRole, 'SEATED_GUEST');
  assert.equal(seatedGuestRole.isActivePkFighter, false);
  assert.equal(seatedGuestRole.canSendGifts, true);

  const viewerRole = resolvePkRole({
    userId: VIEWER_ID,
    hostUserId: HOST_ID,
    isPk1v1Active: true,
    challengerId: HOST_ID,
    opponentId: BLUE_ID,
    mySeatNo: null,
  });
  assert.equal(viewerRole.primaryRole, 'VIEWER');
  assert.equal(viewerRole.canSendGifts, true);

  // After PK ends, host and former challenger regain normal gift permission
  const postPkHost = resolvePkRole({
    userId: HOST_ID,
    hostUserId: HOST_ID,
    isPk1v1Active: false,
    challengerId: undefined,
    opponentId: undefined,
    mySeatNo: 1,
  });
  assert.equal(postPkHost.primaryRole, 'ROOM_HOST');
  assert.equal(postPkHost.canSendGifts, true);
});

test('8. computePkStageLayout adapts portrait (Pixel 8a, Realme GT 7T, small) and landscape without overflow', () => {
  const pixel8a = computePkStageLayout({ width: 412, height: 915, topInset: 36, bottomInset: 24 });
  assert.equal(pixel8a.isLandscape, false);
  assert.ok(pixel8a.pkVideoTileHeight >= 150 && pixel8a.pkVideoTileHeight <= 230);
  assert.ok(pixel8a.chatAreaHeight >= 84 && pixel8a.chatAreaHeight <= 120);

  const realme = computePkStageLayout({ width: 392, height: 872, topInset: 32, bottomInset: 20 });
  assert.equal(realme.isLandscape, false);
  assert.ok(realme.pkVideoTileHeight >= 140 && realme.pkVideoTileHeight <= 230);

  const small = computePkStageLayout({ width: 360, height: 640, topInset: 24, bottomInset: 16 });
  assert.equal(small.isShort, true);
  assert.ok(small.pkVideoTileHeight >= 96);

  const landscape = computePkStageLayout({ width: 850, height: 390, topInset: 16, bottomInset: 16 });
  assert.equal(landscape.isLandscape, true);
  assert.ok(landscape.pkVideoTileHeight >= 116 && landscape.pkVideoTileHeight <= 220);
});

test('9. computeVoiceRoomLayout distributes seatGridMaxHeight and chatAreaHeight without overflow', () => {
  const pixel8a = computeVoiceRoomLayout({
    width: 412,
    height: 915,
    topInset: 36,
    bottomInset: 24,
    totalSeats: 12,
  });
  assert.equal(pixel8a.cols, 4);
  assert.ok(pixel8a.seatGridMaxHeight >= 140 && pixel8a.seatGridMaxHeight <= 260);
  assert.ok(pixel8a.chatAreaHeight >= 88 && pixel8a.chatAreaHeight <= 220);

  const small15 = computeVoiceRoomLayout({
    width: 360,
    height: 640,
    topInset: 24,
    bottomInset: 16,
    totalSeats: 30,
    hasNotice: true,
  });
  assert.equal(small15.cols, 5);
  assert.equal(small15.isShort, true);
  assert.ok(small15.seatGridMaxHeight >= 120);
  assert.ok(small15.chatAreaHeight >= 88);
});

test('10. computeVideoRoomLayout adapts gridMode and tileHeight for 1, 2, 3-4, and 5+ participants', () => {
  const solo = computeVideoRoomLayout({
    width: 392,
    height: 872,
    topInset: 32,
    bottomInset: 20,
    activeParticipantCount: 1,
  });
  assert.equal(solo.gridMode, 'single');
  assert.ok(solo.tileHeight >= 160 && solo.tileHeight <= 360);

  const split = computeVideoRoomLayout({
    width: 392,
    height: 872,
    topInset: 32,
    bottomInset: 20,
    activeParticipantCount: 2,
  });
  assert.equal(split.gridMode, 'split');
  assert.ok(split.tileHeight >= 110 && split.tileHeight <= 220);

  const quad = computeVideoRoomLayout({
    width: 412,
    height: 915,
    topInset: 36,
    bottomInset: 24,
    activeParticipantCount: 4,
  });
  assert.equal(quad.gridMode, 'grid2x2');
  assert.ok(quad.tileHeight >= 92 && quad.tileHeight <= 190);

  const paged = computeVideoRoomLayout({
    width: 850,
    height: 390,
    topInset: 16,
    bottomInset: 16,
    activeParticipantCount: 6,
  });
  assert.equal(paged.gridMode, 'paginated');
  assert.equal(paged.isLandscape, true);
});
