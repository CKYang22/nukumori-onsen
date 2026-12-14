export type Gender = 'female' | 'male';

export type YukataStyle = 'indigo' | 'bamboo' | 'sakura' | 'wisteria' | 'ivory';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type TimePreset = 'auto' | 'dawn' | 'afternoon' | 'dusk' | 'night';

export type EmoteKind = 'wave' | 'bow' | 'heart' | 'stretch';

export type BathActionKind =
  | 'pour'
  | 'sake'
  | 'yuzu'
  | 'splash'
  | 'tea'
  | 'warm_soak'
  | 'scrub_complete'
  | 'egg'
  | 'duck'
  | 'emote';

export type SitSpotKind = 'cushion' | 'rock' | 'ledge' | 'tea_cushion' | 'bath_stool';

export type FloatingPropKind = 'tub' | 'sake' | 'yuzu' | 'petal' | 'duck';

export interface FloatingPropState {
  id: string;
  kind: FloatingPropKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  rotation: number;
  spin: number;
  phase: number;
}

export interface WaterLantern {
  id: string;
  playerId: string;
  playerName: string;
  wish: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotation: number;
  createdAt: number;
  expiresAt: number;
}

export interface PlayerAppearance {
  gender: Gender;
  yukata: YukataStyle;
}

export interface PlayerState {
  id: string;
  name: string;
  appearance: PlayerAppearance;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isWading: boolean;
  isSitting: boolean;
  sitKind?: SitSpotKind;
  soakRest: boolean;
  isTipsy: boolean;
  towelOnHead: boolean;
  isDj?: boolean;
  isHandsUp?: boolean;
  scrubbingTargetId?: string | null;
  activeEmote?: EmoteKind | null;
  blushLevel?: number;
  moving: boolean;
  joinedAt: number;
}

export const DEFAULT_YOUTUBE_VIDEO_ID = 'jRy9nGRGJ4k';
export const DEFAULT_YOUTUBE_TITLE = '🔥 佛祖 Handsome · DJ38SUN (YouTube)';

export interface DjTrackInfo {
  index: number;
  title: string;
  subtitle: string;
  source: 'youtube' | 'synth';
  videoId?: string;
  isEdm?: boolean;
}

export const DJ_TRACKS: readonly DjTrackInfo[] = [
  {
    index: 0,
    title: DEFAULT_YOUTUBE_TITLE,
    subtitle: '电音燃场 · Put Your Hands Up',
    source: 'youtube',
    videoId: DEFAULT_YOUTUBE_VIDEO_ID,
    isEdm: true,
  },
  { index: 1, title: '《竹林夜雨 · Lo-Fi》', subtitle: '电钢琴 · 慢节拍 · 细雨', source: 'synth' },
  { index: 2, title: '《汤烟月影 · Jazz》', subtitle: '原声贝斯 · 风铃爵士', source: 'synth' },
  { index: 3, title: '《山风松涛 · Ambient》', subtitle: '尺八泛音 · 深山松风', source: 'synth' },
  { index: 4, title: '《落樱微醺 · Chill》', subtitle: '黑胶底噪 · 八音盒', source: 'synth' },
] as const;

export const EDM_PARTY_BUBBLES = ['🙏 Put Your Hands Up', '🔥 佛系蹦迪'] as const;
export const HANDS_UP_BUBBLES = ['🙏 Put Your Hands Up!', '🔥 佛祖 Handsome!', '🎵 功德 +1'] as const;

export interface DjRadioState {
  occupiedById: string | null;
  occupiedByName: string | null;
  trackIndex: number;
  customVideoId?: string | null;
  customTitle?: string | null;
  vinylFilter: boolean;
  isPlaying: boolean;
}

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_PATTERN.test(trimmed)) return trimmed;

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_PATTERN.test(seg) ? seg : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_PATTERN.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        return YOUTUBE_ID_PATTERN.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveDjTrackMeta(djState: DjRadioState): {
  activeVideoId: string | null;
  title: string;
  subtitle: string;
  isYouTube: boolean;
  isEdm: boolean;
} {
  const customId = djState.customVideoId ? parseYouTubeVideoId(djState.customVideoId) : null;
  if (customId) {
    return {
      activeVideoId: customId,
      title: djState.customTitle?.trim() || `🎧 YouTube 点播 (${customId})`,
      subtitle: '电音点播 · 全场同步热舞',
      isYouTube: true,
      isEdm: true,
    };
  }
  const safeIdx =
    ((Math.floor(Number.isFinite(djState.trackIndex) ? djState.trackIndex : 0) % DJ_TRACKS.length) +
      DJ_TRACKS.length) %
    DJ_TRACKS.length;
  const track = DJ_TRACKS[safeIdx] ?? DJ_TRACKS[0];
  return {
    activeVideoId: track.source === 'youtube' ? track.videoId ?? DEFAULT_YOUTUBE_VIDEO_ID : null,
    title: track.title,
    subtitle: track.subtitle,
    isYouTube: track.source === 'youtube',
    isEdm: Boolean(track.isEdm),
  };
}

export interface ChatBubble {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  isZenQuote?: boolean;
  isEmoji?: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface RoomSnapshot {
  selfId: string;
  maxPlayers: number;
  players: PlayerState[];
  shojiOpen: boolean;
  templeShojiOpen: boolean;
  lastBellAt: number;
  worldEpochMs: number;
  floatingProps: FloatingPropState[];
  lanterns: WaterLantern[];
  djState: DjRadioState;
}

export type ClientMessage =
  | {
      type: 'join';
      name: string;
      appearance: PlayerAppearance;
    }
  | {
      type: 'move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      isWading: boolean;
      isSitting: boolean;
      sitKind?: SitSpotKind;
      soakRest?: boolean;
      isTipsy?: boolean;
      towelOnHead: boolean;
      isDj?: boolean;
      isHandsUp?: boolean;
      scrubbingTargetId?: string | null;
      activeEmote?: EmoteKind | null;
      blushLevel?: number;
      moving: boolean;
    }
  | {
      type: 'toggle_shoji';
      open?: boolean;
    }
  | {
      type: 'toggle_temple_shoji';
      open?: boolean;
    }
  | {
      type: 'ring_bell';
    }
  | {
      type: 'ring_chime';
      index: number;
    }
  | {
      type: 'chat';
      text: string;
      isZenQuote?: boolean;
    }
  | {
      type: 'bath_action';
      kind: BathActionKind;
      x: number;
      z: number;
      propId?: string;
      targetId?: string;
      emoteKind?: EmoteKind;
    }
  | {
      type: 'push_prop';
      id: string;
      x: number;
      z: number;
      vx: number;
      vz: number;
      rotation: number;
    }
  | {
      type: 'release_lantern';
      wish: string;
      x?: number;
      z?: number;
    }
  | {
      type: 'enter_dj';
    }
  | {
      type: 'leave_dj';
    }
  | {
      type: 'dj_set_track';
      trackIndex: number;
    }
  | {
      type: 'dj_set_youtube';
      urlOrId: string;
    }
  | {
      type: 'dj_toggle_filter';
    };

export type ServerMessage =
  | {
      type: 'init';
      snapshot: RoomSnapshot;
    }
  | {
      type: 'room_full';
      maxPlayers: number;
    }
  | {
      type: 'player_joined';
      player: PlayerState;
    }
  | {
      type: 'player_left';
      playerId: string;
    }
  | {
      type: 'player_moved';
      player: Omit<PlayerState, 'name' | 'joinedAt'>;
    }
  | {
      type: 'shoji_updated';
      open: boolean;
      byPlayerId: string;
    }
  | {
      type: 'temple_shoji_updated';
      open: boolean;
      byPlayerId: string;
    }
  | {
      type: 'bell_rung';
      at: number;
      byPlayerId: string;
      byName: string;
    }
  | {
      type: 'chime_rung';
      index: number;
      byPlayerId: string;
    }
  | {
      type: 'chat_broadcast';
      bubble: ChatBubble;
    }
  | {
      type: 'action_fx';
      playerId: string;
      kind: BathActionKind;
      x: number;
      z: number;
      propId?: string;
      targetId?: string;
      emoteKind?: EmoteKind;
      splashedIds?: string[];
    }
  | {
      type: 'prop_updated';
      prop: FloatingPropState;
      byPlayerId: string;
    }
  | {
      type: 'lantern_added';
      lantern: WaterLantern;
    }
  | {
      type: 'dj_state_updated';
      djState: DjRadioState;
    };

export const MAX_ROOM_PLAYERS = 30;
export const WORLD_DAY_DURATION_MS = 24 * 60 * 1000; // 24 real minutes = 24 game hours
export const CHAT_BUBBLE_TTL_MS = 5000;
export const EMOJI_BUBBLE_TTL_MS = 3200;
export const LANTERN_TTL_MS = 10 * 60 * 1000;
export const MAX_ACTIVE_LANTERNS = 40;

export const YUKATA_PALETTES: Record<
  YukataStyle,
  { label: string; primary: string; trim: string; obi: string; hex: number; obiHex: number }
> = {
  indigo: {
    label: '深靛蓝',
    primary: '#273f61',
    trim: '#f4f6fa',
    obi: '#5a3d2e',
    hex: 0x273f61,
    obiHex: 0x5a3d2e,
  },
  bamboo: {
    label: '墨竹绿',
    primary: '#2f4f42',
    trim: '#f3f6ef',
    obi: '#6b4d37',
    hex: 0x2f4f42,
    obiHex: 0x6b4d37,
  },
  sakura: {
    label: '樱花粉',
    primary: '#f6cdd6',
    trim: '#fffaf9',
    obi: '#e4ceb0',
    hex: 0xf6cdd6,
    obiHex: 0xe4ceb0,
  },
  wisteria: {
    label: '浅藤紫',
    primary: '#b7a9d6',
    trim: '#fbf8ff',
    obi: '#e2d3bd',
    hex: 0xb7a9d6,
    obiHex: 0xe2d3bd,
  },
  ivory: {
    label: '暖米白',
    primary: '#e8dfd0',
    trim: '#fffdf8',
    obi: '#7d5f4a',
    hex: 0xe8dfd0,
    obiHex: 0x7d5f4a,
  },
};

export const ZEN_FORTUNES: string[] = [
  '水暖山静，心随雾散',
  '今日宜听风发呆',
  '一池松影半日闲',
  '竹露滴清响，尘虑尽消',
  '山月照汤泉，无事小神仙',
  '风过竹林，不留声色',
  '静坐石畔，看浮叶渡水',
  '山雾洗尘心，万籁俱寂',
  '温汤一掬，春意自生',
  '钟声远去，余韵绕松梢',
];

export const LANTERN_WISH_PRESETS: string[] = [
  '愿山静水暖，岁岁平安',
  '愿所念之人皆安康顺遂',
  '愿今夜好梦随清风入怀',
];

export const EMOTE_PRESETS: ReadonlyArray<{
  kind: EmoteKind;
  key: string;
  emoji: string;
  label: string;
  bubble: string;
}> = [
  { kind: 'wave', key: '1', emoji: '👋', label: '挥手致意', bubble: '👋 旅人好呀~' },
  { kind: 'bow', key: '2', emoji: '🙇', label: '鞠躬谢礼', bubble: '🙇 多谢款待' },
  { kind: 'heart', key: '3', emoji: '🫶', label: '暖心比心', bubble: '🫶 暖心时刻' },
  { kind: 'stretch', key: '4', emoji: '🙆', label: '伸个懒腰', bubble: '🙆 舒展筋骨~' },
];

export type OnsenStampId =
  | 'first_soak'
  | 'back_scrub'
  | 'water_lantern'
  | 'tea_hearth'
  | 'wind_chime'
  | 'onsen_egg';

export interface OnsenStampDef {
  id: OnsenStampId;
  title: string;
  subtitle: string;
  sealChar: string;
}

export const ONSEN_STAMPS: ReadonlyArray<OnsenStampDef> = [
  { id: 'first_soak', title: '初汤暖身', subtitle: '步入温泉汤池或靠石小憩', sealChar: '湯' },
  { id: 'back_scrub', title: '互助搓背', subtitle: '与同行旅人温情搓背照料', sealChar: '沐' },
  { id: 'water_lantern', title: '祈愿放灯', subtitle: '池畔放入一盏莲花祈愿灯', sealChar: '燈' },
  { id: 'tea_hearth', title: '地炉品茗', subtitle: '山顶茶寮盘坐静品抹茶', sealChar: '茶' },
  { id: 'wind_chime', title: '听风摇铃', subtitle: '轻拂玻璃风铃或鸣响梵钟', sealChar: '風' },
  { id: 'onsen_egg', title: '温泉玉子', subtitle: '品尝池畔竹笼温泉蛋或拍鸭', sealChar: '玉' },
];

