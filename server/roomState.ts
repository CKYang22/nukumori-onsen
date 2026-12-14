import {
  CHAT_BUBBLE_TTL_MS,
  DEFAULT_YOUTUBE_TITLE,
  DEFAULT_YOUTUBE_VIDEO_ID,
  DJ_TRACKS,
  EDM_PARTY_BUBBLES,
  EMOJI_BUBBLE_TTL_MS,
  HANDS_UP_BUBBLES,
  LANTERN_TTL_MS,
  MAX_ACTIVE_LANTERNS,
  MAX_ROOM_PLAYERS,
  YUKATA_PALETTES,
  parseYouTubeVideoId,
  resolveDjTrackMeta,
  type ChatBubble,
  type DjRadioState,
  type EmoteKind,
  type FloatingPropState,
  type PlayerAppearance,
  type PlayerState,
  type RoomSnapshot,
  type WaterLantern,
  type YukataStyle,
} from '../src/shared/protocol.ts';
import {
  LANTERN_LAUNCH_POS,
  SPAWN_BUFFER,
  createInitialFloatingProps,
  findNearbyWadingPlayerIds,
  groundHeightAt,
  isPointInWater,
  stepWaterLantern,
} from '../src/world/onsenWorld.ts';

export class OnsenRoomState {
  public readonly maxPlayers = MAX_ROOM_PLAYERS;
  public readonly worldEpochMs: number;
  public shojiOpen = false;
  public templeShojiOpen = false;
  public lastBellAt = 0;
  private djState: DjRadioState = {
    occupiedById: null,
    occupiedByName: null,
    trackIndex: 0,
    customVideoId: null,
    customTitle: null,
    vinylFilter: false,
    isPlaying: false,
  };
  private players = new Map<string, PlayerState>();
  private floatingProps: FloatingPropState[] = createInitialFloatingProps();
  private lanterns: WaterLantern[] = [];
  private spawnCounter = 0;
  private edmBubbleCounter = 0;

  constructor(worldEpochMs = Date.now()) {
    this.worldEpochMs = worldEpochMs;
  }

  public getPlayerCount(): number {
    return this.players.size;
  }

  public getPlayers(): PlayerState[] {
    return Array.from(this.players.values());
  }

  public getPlayer(id: string): PlayerState | undefined {
    return this.players.get(id);
  }

  public getFloatingProps(): FloatingPropState[] {
    return this.floatingProps;
  }

  public getLanterns(): WaterLantern[] {
    return this.lanterns;
  }

  public getLanternCount(): number {
    return this.lanterns.length;
  }

  public getDjState(): DjRadioState {
    return { ...this.djState };
  }

  public enterDj(
    playerId: string,
  ): { ok: true; djState: DjRadioState } | { ok: false; reason: 'occupied' | 'not_found'; djState: DjRadioState } {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, reason: 'not_found', djState: this.getDjState() };
    }
    if (this.djState.occupiedById && this.djState.occupiedById !== playerId) {
      return { ok: false, reason: 'occupied', djState: this.getDjState() };
    }
    this.djState.occupiedById = player.id;
    this.djState.occupiedByName = player.name;
    this.djState.isPlaying = true;
    player.isDj = true;
    return { ok: true, djState: this.getDjState() };
  }

  public leaveDj(playerId: string): boolean {
    const player = this.players.get(playerId);
    if (player) {
      player.isDj = false;
    }
    if (this.djState.occupiedById === playerId) {
      this.djState.occupiedById = null;
      this.djState.occupiedByName = null;
      this.djState.customVideoId = null;
      this.djState.customTitle = null;
      this.djState.isPlaying = false;
      for (const p of this.players.values()) {
        p.isHandsUp = false;
      }
      return true;
    }
    return false;
  }

  public setDjTrack(playerId: string, rawTrackIndex: number): DjRadioState | null {
    if (this.djState.occupiedById !== playerId) return null;
    const safe = Number.isFinite(rawTrackIndex) ? Math.floor(rawTrackIndex) : 0;
    const len = DJ_TRACKS.length;
    this.djState.trackIndex = ((safe % len) + len) % len;
    this.djState.customVideoId = null;
    this.djState.customTitle = null;
    this.djState.isPlaying = true;
    return this.getDjState();
  }

  public setDjYouTube(playerId: string, urlOrId: string): DjRadioState | null {
    if (this.djState.occupiedById !== playerId) return null;
    const videoId = parseYouTubeVideoId(urlOrId);
    if (!videoId) return null;
    this.djState.trackIndex = 0;
    this.djState.customVideoId = videoId;
    this.djState.customTitle =
      videoId === DEFAULT_YOUTUBE_VIDEO_ID ? DEFAULT_YOUTUBE_TITLE : `🎧 YouTube 电音 (${videoId})`;
    this.djState.isPlaying = true;
    return this.getDjState();
  }

  public toggleDjFilter(playerId: string): DjRadioState | null {
    if (this.djState.occupiedById !== playerId) return null;
    this.djState.vinylFilter = !this.djState.vinylFilter;
    return this.getDjState();
  }

  public pickEdmPartyBubbleCandidate(
    cooldownMap: Map<string, number>,
    nowMs = Date.now(),
  ): { playerId: string; text: string } | null {
    if (!this.djState.isPlaying) {
      return null;
    }

    const handsUpEligible = this.getPlayers().filter((p) => {
      if (!p.isHandsUp || p.id === this.djState.occupiedById) return false;
      const last = cooldownMap.get(p.id) ?? 0;
      return nowMs - last >= 3200;
    });
    if (handsUpEligible.length > 0) {
      const picked = handsUpEligible[this.edmBubbleCounter % handsUpEligible.length];
      const text = HANDS_UP_BUBBLES[this.edmBubbleCounter % HANDS_UP_BUBBLES.length];
      this.edmBubbleCounter++;
      cooldownMap.set(picked.id, nowMs);
      return { playerId: picked.id, text };
    }

    if (!resolveDjTrackMeta(this.djState).isEdm) {
      return null;
    }
    const eligible = this.getPlayers().filter((p) => {
      if (!p.isWading || p.id === this.djState.occupiedById) return false;
      const last = cooldownMap.get(p.id) ?? 0;
      return nowMs - last >= 4200;
    });
    if (eligible.length === 0) return null;
    const picked = eligible[this.edmBubbleCounter % eligible.length];
    const text = EDM_PARTY_BUBBLES[this.edmBubbleCounter % EDM_PARTY_BUBBLES.length];
    this.edmBubbleCounter++;
    cooldownMap.set(picked.id, nowMs);
    return { playerId: picked.id, text };
  }

  public isFull(): boolean {
    return this.players.size >= this.maxPlayers;
  }

  /**
   * Computes an anti-overlap spawn point inside the 6m x 4m southern bamboo courtyard buffer.
   */
  public allocateSpawnPosition(): { x: number; y: number; z: number } {
    const existing = this.getPlayers();
    const minDistSq = 1.05 * 1.05;

    for (let attempt = 0; attempt < 24; attempt++) {
      const idx = (this.spawnCounter + attempt) % 30;
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const jitterX = Math.sin(idx * 2.3 + attempt) * 0.35;
      const jitterZ = Math.cos(idx * 1.7 + attempt) * 0.25;
      const x = SPAWN_BUFFER.minX + 0.5 + col * 1.0 + jitterX;
      const z = SPAWN_BUFFER.minZ + 0.4 + row * 0.8 + jitterZ;
      const clampedX = Math.max(SPAWN_BUFFER.minX, Math.min(SPAWN_BUFFER.maxX, x));
      const clampedZ = Math.max(SPAWN_BUFFER.minZ, Math.min(SPAWN_BUFFER.maxZ, z));

      const overlaps = existing.some((p) => {
        const dx = p.x - clampedX;
        const dz = p.z - clampedZ;
        return dx * dx + dz * dz < minDistSq;
      });
      if (!overlaps) {
        this.spawnCounter++;
        return {
          x: Number(clampedX.toFixed(3)),
          y: groundHeightAt(clampedX, clampedZ),
          z: Number(clampedZ.toFixed(3)),
        };
      }
    }

    this.spawnCounter++;
    const fx = SPAWN_BUFFER.minX + ((this.spawnCounter * 1.37) % 6.0);
    const fz = SPAWN_BUFFER.minZ + ((this.spawnCounter * 0.91) % 4.0);
    return { x: fx, y: groundHeightAt(fx, fz), z: fz };
  }

  public addPlayer(
    id: string,
    rawName: string,
    appearance: PlayerAppearance,
    nowMs = Date.now(),
  ): { ok: true; player: PlayerState } | { ok: false; reason: 'room_full' } {
    const existing = this.players.get(id);
    if (existing) {
      return { ok: true, player: existing };
    }
    if (this.isFull()) {
      return { ok: false, reason: 'room_full' };
    }

    const sanitizedName = rawName.trim().slice(0, 14) || '旅人';
    const safeGender = appearance?.gender === 'male' ? 'male' : 'female';
    const rawYukata = appearance?.yukata;
    const safeYukata: YukataStyle =
      rawYukata && Object.prototype.hasOwnProperty.call(YUKATA_PALETTES, rawYukata)
        ? rawYukata
        : 'indigo';
    const spawn = this.allocateSpawnPosition();
    const player: PlayerState = {
      id,
      name: sanitizedName,
      appearance: { gender: safeGender, yukata: safeYukata },
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: 0, // Facing North (-Z) toward the Reception Pavilion & Mountain Temple
      isWading: false,
      isSitting: false,
      soakRest: false,
      isTipsy: false,
      towelOnHead: false,
      isDj: false,
      isHandsUp: false,
      scrubbingTargetId: null,
      activeEmote: null,
      blushLevel: 0,
      moving: false,
      joinedAt: nowMs,
    };

    this.players.set(id, player);
    return { ok: true, player };
  }

  public removePlayer(id: string): boolean {
    this.leaveDj(id);
    for (const p of this.players.values()) {
      if (p.scrubbingTargetId === id) {
        p.scrubbingTargetId = null;
      }
    }
    return this.players.delete(id);
  }

  public updatePlayerMove(
    id: string,
    update: Omit<PlayerState, 'id' | 'name' | 'appearance' | 'joinedAt' | 'soakRest' | 'isTipsy'> & {
      soakRest?: boolean;
      isTipsy?: boolean;
    },
  ): PlayerState | null {
    const player = this.players.get(id);
    if (!player) return null;

    player.x = Math.max(-41, Math.min(41, update.x));
    player.y = Math.max(-2, Math.min(6, update.y));
    player.z = Math.max(-50, Math.min(50, update.z));
    player.yaw = update.yaw;
    player.isWading = Boolean(update.isWading);
    player.isSitting = Boolean(update.isSitting);
    player.sitKind = update.isSitting ? update.sitKind : undefined;
    if (typeof update.soakRest === 'boolean') {
      player.soakRest = update.soakRest;
    }
    if (typeof update.isTipsy === 'boolean') {
      player.isTipsy = update.isTipsy;
    }
    player.towelOnHead = Boolean(update.towelOnHead);
    player.isDj = this.djState.occupiedById === id && Boolean(update.isDj);
    player.isHandsUp = this.djState.isPlaying && !player.isDj && Boolean(update.isHandsUp);
    if (update.scrubbingTargetId !== undefined) {
      const targetId =
        typeof update.scrubbingTargetId === 'string' &&
        update.scrubbingTargetId !== id &&
        this.players.has(update.scrubbingTargetId)
          ? update.scrubbingTargetId
          : null;
      player.scrubbingTargetId = player.isDj || player.isSitting ? null : targetId;
    }
    if (update.activeEmote !== undefined) {
      const validEmote: EmoteKind | null =
        update.activeEmote === 'wave' ||
        update.activeEmote === 'bow' ||
        update.activeEmote === 'heart' ||
        update.activeEmote === 'stretch'
          ? update.activeEmote
          : null;
      player.activeEmote = player.isDj || player.scrubbingTargetId ? null : validEmote;
    }
    if (typeof update.blushLevel === 'number' && Number.isFinite(update.blushLevel)) {
      player.blushLevel = Number(Math.max(0, Math.min(1, update.blushLevel)).toFixed(3));
    }
    player.moving = Boolean(update.moving);
    return player;
  }

  public markPlayerTipsy(id: string, tipsy = true): PlayerState | null {
    const player = this.players.get(id);
    if (!player) return null;
    player.isTipsy = tipsy;
    return player;
  }

  public soothePlayerAfterScrub(targetId: string): PlayerState | null {
    const target = this.players.get(targetId);
    if (!target) return null;
    target.isTipsy = false;
    const prevBlush = typeof target.blushLevel === 'number' ? target.blushLevel : 0;
    target.blushLevel = Number(Math.max(0, prevBlush - 0.45).toFixed(3));
    return target;
  }

  public updateFloatingProp(
    id: string,
    x: number,
    z: number,
    vx: number,
    vz: number,
    rotation: number,
  ): FloatingPropState | null {
    const prop = this.floatingProps.find((p) => p.id === id);
    if (!prop) return null;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !isPointInWater(x, z)) {
      return null;
    }
    prop.x = x;
    prop.z = z;
    prop.vx = Math.max(-6, Math.min(6, Number.isFinite(vx) ? vx : 0));
    prop.vz = Math.max(-6, Math.min(6, Number.isFinite(vz) ? vz : 0));
    prop.rotation = Number.isFinite(rotation) ? rotation : prop.rotation;
    return prop;
  }

  public addLantern(
    playerId: string,
    rawWish: string,
    x?: number,
    z?: number,
    nowMs = Date.now(),
  ): WaterLantern | null {
    const player = this.players.get(playerId);
    if (!player) return null;

    const wish = rawWish.trim().slice(0, 28) || '愿山静水暖，岁岁平安';
    const useCustomCoords =
      typeof x === 'number' &&
      typeof z === 'number' &&
      Number.isFinite(x) &&
      Number.isFinite(z) &&
      isPointInWater(x, z);

    const launchX = useCustomCoords ? x : LANTERN_LAUNCH_POS.x;
    const launchZ = useCustomCoords ? z : LANTERN_LAUNCH_POS.z;

    const lantern: WaterLantern = {
      id: `lantern-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      playerId,
      playerName: player.name,
      wish,
      x: launchX,
      z: launchZ,
      vx: -0.18,
      vz: -0.12,
      rotation: Math.random() * Math.PI * 2,
      createdAt: nowMs,
      expiresAt: nowMs + LANTERN_TTL_MS,
    };

    this.lanterns.push(lantern);
    if (this.lanterns.length > MAX_ACTIVE_LANTERNS) {
      this.lanterns.splice(0, this.lanterns.length - MAX_ACTIVE_LANTERNS);
    }
    return lantern;
  }

  public stepLanterns(dt: number, nowMs = Date.now()): void {
    this.lanterns = this.lanterns.filter((l) => l.expiresAt > nowMs);
    for (const lantern of this.lanterns) {
      stepWaterLantern(lantern, dt);
    }
  }

  public findSplashedPlayers(senderId: string, originX: number, originZ: number): string[] {
    return findNearbyWadingPlayerIds(this.getPlayers(), senderId, originX, originZ, 3.6);
  }

  public toggleShoji(open?: boolean): boolean {
    this.shojiOpen = typeof open === 'boolean' ? open : !this.shojiOpen;
    return this.shojiOpen;
  }

  public toggleTempleShoji(open?: boolean): boolean {
    this.templeShojiOpen = typeof open === 'boolean' ? open : !this.templeShojiOpen;
    return this.templeShojiOpen;
  }

  public ringBell(nowMs = Date.now()): number {
    this.lastBellAt = nowMs;
    return this.lastBellAt;
  }

  public createChatBubble(
    playerId: string,
    rawText: string,
    isZenQuote = false,
    nowMs = Date.now(),
  ): ChatBubble | null {
    const player = this.players.get(playerId);
    if (!player) return null;
    const text = rawText.trim().slice(0, 60);
    if (!text) return null;

    return {
      id: `${playerId}-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      playerId,
      playerName: player.name,
      text,
      isZenQuote,
      createdAt: nowMs,
      expiresAt: nowMs + CHAT_BUBBLE_TTL_MS,
    };
  }

  public createEmojiBubble(
    playerId: string,
    emoji: string,
    nowMs = Date.now(),
  ): ChatBubble | null {
    const player = this.players.get(playerId);
    if (!player) return null;
    const text = emoji.trim().slice(0, 16);
    if (!text) return null;

    return {
      id: `${playerId}-emoji-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      playerId,
      playerName: player.name,
      text,
      isEmoji: true,
      createdAt: nowMs,
      expiresAt: nowMs + EMOJI_BUBBLE_TTL_MS,
    };
  }

  public getSnapshot(selfId: string): RoomSnapshot {
    return {
      selfId,
      maxPlayers: this.maxPlayers,
      players: this.getPlayers(),
      shojiOpen: this.shojiOpen,
      templeShojiOpen: this.templeShojiOpen,
      lastBellAt: this.lastBellAt,
      worldEpochMs: this.worldEpochMs,
      floatingProps: this.floatingProps,
      lanterns: this.lanterns,
      djState: this.getDjState(),
    };
  }
}
