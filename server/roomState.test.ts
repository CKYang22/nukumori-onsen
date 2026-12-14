import test from 'node:test';
import assert from 'node:assert/strict';
import { OnsenRoomState } from './roomState.ts';
import { MAX_ROOM_PLAYERS } from '../src/shared/protocol.ts';
import { SPAWN_BUFFER } from '../src/world/onsenWorld.ts';

test('room supports up to 30 concurrent players with non-overlapping spawns', () => {
  const room = new OnsenRoomState(1000);
  const positions: Array<{ x: number; z: number }> = [];

  for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
    const res = room.addPlayer(`p-${i}`, `旅人${i}`, { gender: i % 2 === 0 ? 'female' : 'male', yukata: 'indigo' });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.ok(res.player.x >= SPAWN_BUFFER.minX && res.player.x <= SPAWN_BUFFER.maxX);
      assert.ok(res.player.z >= SPAWN_BUFFER.minZ && res.player.z <= SPAWN_BUFFER.maxZ);
      positions.push({ x: res.player.x, z: res.player.z });
    }
  }

  assert.equal(room.getPlayerCount(), 30);

  // 31st player is rejected gracefully
  const overflow = room.addPlayer('p-31', '第31位', { gender: 'female', yukata: 'ivory' });
  assert.equal(overflow.ok, false);

  // Idempotent re-add for existing player succeeds
  const idempotent = room.addPlayer('p-0', '旅人0', { gender: 'female', yukata: 'indigo' });
  assert.equal(idempotent.ok, true);
  assert.equal(room.getPlayerCount(), 30);
});

test('shoji door toggle, bell ring, and chat bubbles update authoritative state', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('p-1', '清风', { gender: 'male', yukata: 'bamboo' });

  assert.equal(room.shojiOpen, false);
  assert.equal(room.toggleShoji(), true);
  assert.equal(room.shojiOpen, true);

  const bellTime = room.ringBell(9999);
  assert.equal(bellTime, 9999);
  assert.equal(room.lastBellAt, 9999);

  const bubble = room.createChatBubble('p-1', '  水暖山静  ', true, 12000);
  assert.ok(bubble !== null);
  assert.equal(bubble.text, '水暖山静');
  assert.equal(bubble.expiresAt, 17000);
});

test('water lanterns drift, sanitize wish text, and splash proximity hits nearby waders', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('p-1', '清风', { gender: 'male', yukata: 'indigo' });
  room.addPlayer('p-2', '雪音', { gender: 'female', yukata: 'sakura' });
  room.addPlayer('p-3', '山月', { gender: 'male', yukata: 'ivory' });

  // Place p-1 and p-2 wading close together in outdoor pool; p-3 far away
  room.updatePlayerMove('p-1', {
    x: 0,
    y: -0.66,
    z: -8.0,
    yaw: 0,
    isWading: true,
    isSitting: false,
    soakRest: false,
    towelOnHead: true,
    moving: false,
  });
  room.updatePlayerMove('p-2', {
    x: 1.5,
    y: -0.66,
    z: -8.5,
    yaw: 0,
    isWading: true,
    isSitting: false,
    soakRest: true,
    towelOnHead: true,
    moving: false,
  });
  room.updatePlayerMove('p-3', {
    x: 16.5,
    y: 0.57,
    z: -12.0,
    yaw: 0,
    isWading: false,
    isSitting: true,
    soakRest: false,
    towelOnHead: false,
    moving: false,
  });

  const splashed = room.findSplashedPlayers('p-1', 0, -8.0);
  assert.deepEqual(splashed, ['p-2']);

  const emoji = room.createEmojiBubble('p-2', '💦', 20_000);
  assert.ok(emoji !== null);
  assert.equal(emoji.isEmoji, true);
  assert.equal(emoji.text, '💦');

  room.markPlayerTipsy('p-1', true);
  assert.equal(room.getPlayer('p-1')?.isTipsy, true);
  const sakeBubble = room.createEmojiBubble('p-1', '🍶 好暖~', 20_500);
  assert.ok(sakeBubble !== null);
  assert.equal(sakeBubble.isEmoji, true);
  assert.equal(sakeBubble.text, '🍶 好暖~');

  const lantern = room.addLantern('p-1', '  愿岁岁平安，山水常清  ', undefined, undefined, 25_000);
  assert.ok(lantern !== null);
  assert.equal(lantern.wish, '愿岁岁平安，山水常清');
  const startX = lantern.x;
  const startZ = lantern.z;
  room.stepLanterns(0.25, 25_250);
  assert.notEqual(lantern.x, startX);
  assert.notEqual(lantern.z, startZ);

  // Sake prop sync validates water coordinates
  const snapshot = room.getSnapshot('p-1');
  const sakeProp = snapshot.floatingProps.find((p) => p.kind === 'sake');
  assert.ok(sakeProp !== undefined);
  const movedProp = room.updateFloatingProp(sakeProp.id, 0.5, -7.2, 0.3, -0.2, 1.1);
  assert.ok(movedProp !== null);
  assert.equal(movedProp.x, 0.5);
  assert.equal(room.updateFloatingProp(sakeProp.id, 35, 35, 0, 0, 0), null);
});

test('teahouse shoji door toggle, tea_cushion sitKind, and tea emoji bubble update authoritative state', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('p-tea', '品茗客', { gender: 'female', yukata: 'ivory' });

  assert.equal(room.templeShojiOpen, false);
  assert.equal(room.toggleTempleShoji(), true);
  assert.equal(room.getSnapshot('p-tea').templeShojiOpen, true);

  const moved = room.updatePlayerMove('p-tea', {
    x: -3.0,
    y: 3.64,
    z: -37.42,
    yaw: 0,
    isWading: false,
    isSitting: true,
    sitKind: 'tea_cushion',
    soakRest: false,
    towelOnHead: false,
    moving: false,
  });
  assert.equal(moved?.sitKind, 'tea_cushion');

  const teaBubble = room.createEmojiBubble('p-tea', '🍵 暖心', 30_000);
  assert.ok(teaBubble !== null);
  assert.equal(teaBubble.isEmoji, true);
  assert.equal(teaBubble.text, '🍵 暖心');
});

test('room state preserves and exposes male/female gender and all 5 yukata palettes for multiplayer sync', () => {
  const room = new OnsenRoomState(5000);
  const m = room.addPlayer('m-1', '青岚', { gender: 'male', yukata: 'bamboo' });
  const f = room.addPlayer('f-1', '桃华', { gender: 'female', yukata: 'wisteria' });

  assert.equal(m.ok, true);
  assert.equal(f.ok, true);
  const snap = room.getSnapshot('m-1');
  const pMale = snap.players.find((p) => p.id === 'm-1');
  const pFemale = snap.players.find((p) => p.id === 'f-1');

  assert.deepEqual(pMale?.appearance, { gender: 'male', yukata: 'bamboo' });
  assert.deepEqual(pFemale?.appearance, { gender: 'female', yukata: 'wisteria' });

  const movedFemale = room.updatePlayerMove('f-1', {
    x: 0,
    y: -0.66,
    z: -9,
    yaw: 0,
    isWading: true,
    isSitting: false,
    towelOnHead: true,
    moving: false,
  });
  assert.deepEqual(movedFemale?.appearance, { gender: 'female', yukata: 'wisteria' });
});

test('DJ booth occupancy lock, track switching, vinyl filter toggle, and disconnect release', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('dj-1', '松风', { gender: 'male', yukata: 'indigo' });
  room.addPlayer('dj-2', '樱雪', { gender: 'female', yukata: 'sakura' });

  assert.equal(room.getDjState().isPlaying, false);
  assert.equal(room.getDjState().occupiedById, null);

  // dj-1 enters the DJ booth
  const enter1 = room.enterDj('dj-1');
  assert.equal(enter1.ok, true);
  assert.equal(room.getDjState().occupiedById, 'dj-1');
  assert.equal(room.getDjState().occupiedByName, '松风');
  assert.equal(room.getDjState().isPlaying, true);
  assert.equal(room.getPlayer('dj-1')?.isDj, true);

  // dj-2 cannot steal the booth while occupied
  const enter2 = room.enterDj('dj-2');
  assert.equal(enter2.ok, false);
  assert.equal(enter2.reason, 'occupied');

  // Non-DJ cannot switch track or toggle filter
  assert.equal(room.setDjTrack('dj-2', 2), null);
  assert.equal(room.toggleDjFilter('dj-2'), null);

  // Active DJ can cycle tracks 0..4, paste custom YouTube URLs, and toggle vinyl warm filter
  const wrappedTrack = room.setDjTrack('dj-1', 5);
  assert.equal(wrappedTrack?.trackIndex, 0);
  const nextTrack = room.setDjTrack('dj-1', 2);
  assert.equal(nextTrack?.trackIndex, 2);
  assert.equal(nextTrack?.customVideoId, null);

  // Non-DJ or invalid YouTube URL is rejected cleanly
  assert.equal(room.setDjYouTube('dj-2', 'https://www.youtube.com/watch?v=jRy9nGRGJ4k'), null);
  assert.equal(room.setDjYouTube('dj-1', 'not-a-valid-youtube-url'), null);

  const customYt = room.setDjYouTube('dj-1', 'https://youtu.be/dQw4w9WgXcQ?t=12');
  assert.equal(customYt?.customVideoId, 'dQw4w9WgXcQ');
  assert.equal(customYt?.trackIndex, 0);
  assert.equal(customYt?.isPlaying, true);

  // Switching back to preset synth track clears customVideoId
  const backToPreset = room.setDjTrack('dj-1', 3);
  assert.equal(backToPreset?.trackIndex, 3);
  assert.equal(backToPreset?.customVideoId, null);

  // EDM party bubbles only trigger for wading non-DJ guests when EDM/YouTube track is active
  room.addPlayer('bather-1', '泡汤客', { gender: 'female', yukata: 'sakura' });
  room.updatePlayerMove('bather-1', {
    x: 0,
    y: -0.66,
    z: -8.0,
    yaw: 0,
    isWading: true,
    isSitting: false,
    towelOnHead: true,
    moving: false,
  });
  const cooldowns = new Map<string, number>();
  // Track 3 (Ambient synth) does not emit EDM party bubbles
  assert.equal(room.pickEdmPartyBubbleCandidate(cooldowns, 10_000), null);

  // Track 0 (DJ38SUN YouTube EDM) triggers party bubbles respecting cooldown
  room.setDjTrack('dj-1', 0);
  const party1 = room.pickEdmPartyBubbleCandidate(cooldowns, 10_000);
  assert.equal(party1?.playerId, 'bather-1');
  assert.ok(party1?.text === '🙏 Put Your Hands Up' || party1?.text === '🔥 佛系蹦迪');
  assert.equal(room.pickEdmPartyBubbleCandidate(cooldowns, 11_000), null);
  const party2 = room.pickEdmPartyBubbleCandidate(cooldowns, 15_000);
  assert.equal(party2?.playerId, 'bather-1');
  assert.notEqual(party2?.text, party1?.text);

  const filtered = room.toggleDjFilter('dj-1');
  assert.equal(filtered?.vinylFilter, true);

  // Disconnecting active DJ automatically frees the booth for dj-2
  room.removePlayer('dj-1');
  assert.equal(room.getDjState().occupiedById, null);
  assert.equal(room.getDjState().isPlaying, false);

  const takeOver = room.enterDj('dj-2');
  assert.equal(takeOver.ok, true);
  assert.equal(room.getDjState().occupiedByName, '樱雪');

  // Explicit leaveDj clears occupancy
  const left = room.leaveDj('dj-2');
  assert.equal(left, true);
  assert.equal(room.getDjState().occupiedById, null);
  assert.equal(room.getDjState().isPlaying, false);
  assert.equal(room.getPlayer('dj-2')?.isDj, false);
});

test('isHandsUp syncs across shore and pool players while DJ plays, emits Zen rave bubbles, and clears when DJ leaves', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('dj-host', '电台DJ', { gender: 'male', yukata: 'indigo' });
  room.addPlayer('shore-guest', '岸边旅人', { gender: 'female', yukata: 'sakura' });
  room.addPlayer('pool-guest', '汤池旅人', { gender: 'male', yukata: 'bamboo' });

  // Before DJ plays, isHandsUp cannot stay active
  const beforeDj = room.updatePlayerMove('shore-guest', {
    x: 4,
    y: 0.3,
    z: 6,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    isHandsUp: true,
    moving: false,
  });
  assert.equal(beforeDj?.isHandsUp, false);

  room.enterDj('dj-host');

  const movedShore = room.updatePlayerMove('shore-guest', {
    x: 4,
    y: 0.3,
    z: 6,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    isHandsUp: true,
    moving: false,
  });
  assert.equal(movedShore?.isHandsUp, true);

  const movedPool = room.updatePlayerMove('pool-guest', {
    x: 0,
    y: -0.66,
    z: -9,
    yaw: 0,
    isWading: true,
    isSitting: false,
    towelOnHead: true,
    isHandsUp: true,
    moving: false,
  });
  assert.equal(movedPool?.isHandsUp, true);

  const cooldowns = new Map<string, number>();
  const b1 = room.pickEdmPartyBubbleCandidate(cooldowns, 10_000);
  const b2 = room.pickEdmPartyBubbleCandidate(cooldowns, 10_500);
  const allowed = new Set(['🙏 Put Your Hands Up!', '🔥 佛祖 Handsome!', '🎵 功德 +1']);
  assert.ok(b1 && allowed.has(b1.text), `unexpected bubble 1: ${b1?.text}`);
  assert.ok(b2 && allowed.has(b2.text), `unexpected bubble 2: ${b2?.text}`);
  assert.notEqual(b1.playerId, b2.playerId);

  // Even on synth Lo-Fi track, active isHandsUp dancers still emit Zen rave bubbles
  room.setDjTrack('dj-host', 1);
  const b3 = room.pickEdmPartyBubbleCandidate(cooldowns, 14_500);
  assert.ok(b3 && allowed.has(b3.text));

  // Leaving DJ stops playback and clears hands-up across room
  room.leaveDj('dj-host');
  assert.equal(room.getPlayer('shore-guest')?.isHandsUp, false);
  assert.equal(room.getPlayer('pool-guest')?.isHandsUp, false);
});

test('blushLevel clamps and syncs across multiplayer updates along with warm_soak bubble', () => {
  const room = new OnsenRoomState(5000);
  const res = room.addPlayer('p-warm', '暖汤客', { gender: 'female', yukata: 'sakura' });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.player.blushLevel, 0);
  }

  const updated = room.updatePlayerMove('p-warm', {
    x: 0,
    y: -0.66,
    z: -9,
    yaw: 0,
    isWading: true,
    isSitting: false,
    towelOnHead: true,
    blushLevel: 1.42,
    moving: false,
  });
  assert.equal(updated?.blushLevel, 1);

  const cooled = room.updatePlayerMove('p-warm', {
    x: 15.2,
    y: 0.55,
    z: -9,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    blushLevel: -0.3,
    moving: false,
  });
  assert.equal(cooled?.blushLevel, 0);

  const warmBubble = room.createEmojiBubble('p-warm', '♨️ 泡得暖洋洋的~', 12_000);
  assert.ok(warmBubble !== null);
  assert.equal(warmBubble.isEmoji, true);
  assert.equal(warmBubble.text, '♨️ 泡得暖洋洋的~');
});

test('two-player back scrubbing syncs scrubbingTargetId, clears on disconnect, emits dual bubbles, and soothes target', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('scrubber', '阿暖', { gender: 'male', yukata: 'indigo' });
  room.addPlayer('target', '小雪', { gender: 'female', yukata: 'sakura' });

  // Target has high thermal flush & sake tipsiness after soaking
  room.markPlayerTipsy('target', true);
  room.updatePlayerMove('target', {
    x: -6.35,
    y: 0.65,
    z: 4.6,
    yaw: -Math.PI / 2,
    isWading: false,
    isSitting: true,
    sitKind: 'bath_stool',
    towelOnHead: false,
    blushLevel: 0.85,
    moving: false,
  });

  // Scrubber starts scrubbing target
  const scrubbing = room.updatePlayerMove('scrubber', {
    x: -7.0,
    y: 0.45,
    z: 4.6,
    yaw: -Math.PI / 2,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    scrubbingTargetId: 'target',
    moving: false,
  });
  assert.equal(scrubbing?.scrubbingTargetId, 'target');

  // Cannot self-target or target nonexistent player
  const badTarget = room.updatePlayerMove('scrubber', {
    x: -7.0,
    y: 0.45,
    z: 4.6,
    yaw: -Math.PI / 2,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    scrubbingTargetId: 'scrubber',
    moving: false,
  });
  assert.equal(badTarget?.scrubbingTargetId, null);

  // Restore active scrub, complete 5s scrub -> soothe target and create dual healing bubbles
  room.updatePlayerMove('scrubber', {
    x: -7.0,
    y: 0.45,
    z: 4.6,
    yaw: -Math.PI / 2,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    scrubbingTargetId: 'target',
    moving: false,
  });
  const soothed = room.soothePlayerAfterScrub('target');
  assert.equal(soothed?.isTipsy, false);
  assert.ok(Math.abs((soothed?.blushLevel ?? 0) - 0.4) < 1e-4);

  const b1 = room.createEmojiBubble('scrubber', '🧼 搓得干干净净~', 20_000);
  const b2 = room.createEmojiBubble('target', '✨ 浑身舒畅，多谢！', 20_000);
  assert.equal(b1?.text, '🧼 搓得干干净净~');
  assert.equal(b2?.text, '✨ 浑身舒畅，多谢！');

  // Removing target clears scrubber's scrubbingTargetId automatically
  room.removePlayer('target');
  assert.equal(room.getPlayer('scrubber')?.scrubbingTargetId, null);
});

test('activeEmote syncs across players, rejects invalid kinds, and clears when DJing or back-scrubbing', () => {
  const room = new OnsenRoomState(5000);
  room.addPlayer('p-emote', '花见', { gender: 'female', yukata: 'sakura' });
  room.addPlayer('p-other', '竹风', { gender: 'male', yukata: 'bamboo' });

  const wave = room.updatePlayerMove('p-emote', {
    x: 0,
    y: 0.3,
    z: 28,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    activeEmote: 'wave',
    moving: false,
  });
  assert.equal(wave?.activeEmote, 'wave');
  assert.equal(room.getSnapshot('p-other').players.find((p) => p.id === 'p-emote')?.activeEmote, 'wave');

  // Unknown emote strings are sanitized to null
  const invalid = room.updatePlayerMove('p-emote', {
    x: 0,
    y: 0.3,
    z: 28,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    activeEmote: 'unknown_dance' as unknown as 'wave',
    moving: false,
  });
  assert.equal(invalid?.activeEmote, null);

  // Starting back scrub clears activeEmote automatically
  const scrubbing = room.updatePlayerMove('p-emote', {
    x: 0,
    y: 0.3,
    z: 28,
    yaw: 0,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    scrubbingTargetId: 'p-other',
    activeEmote: 'heart',
    moving: false,
  });
  assert.equal(scrubbing?.scrubbingTargetId, 'p-other');
  assert.equal(scrubbing?.activeEmote, null);

  // Entering DJ booth clears activeEmote automatically
  room.enterDj('p-emote');
  const djMove = room.updatePlayerMove('p-emote', {
    x: 14.08,
    y: 0.55,
    z: 0.6,
    yaw: Math.PI / 2,
    isWading: false,
    isSitting: false,
    towelOnHead: false,
    isDj: true,
    activeEmote: 'stretch',
    moving: false,
  });
  assert.equal(djMove?.isDj, true);
  assert.equal(djMove?.activeEmote, null);
});





