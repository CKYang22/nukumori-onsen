import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Disc3,
  Droplets,
  Eye,
  Music,
  Send,
  SlidersHorizontal,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_YOUTUBE_TITLE,
  DEFAULT_YOUTUBE_VIDEO_ID,
  DJ_TRACKS,
  EMOTE_PRESETS,
  LANTERN_WISH_PRESETS,
  MAX_ROOM_PLAYERS,
  ONSEN_STAMPS,
  YUKATA_PALETTES,
  parseYouTubeVideoId,
  resolveDjTrackMeta,
  type BathActionKind,
  type ChatBubble,
  type DjRadioState,
  type EmoteKind,
  type FloatingPropState,
  type Gender,
  type OnsenStampId,
  type PlayerAppearance,
  type PlayerState,
  type Season,
  type SitSpotKind,
  type TimePreset,
  type WaterLantern,
  type YukataStyle,
} from './shared/protocol.ts';
import {
  SCENIC_WAYPOINTS,
  detectZoneLabel,
  formatGameClock,
  formatSoakDuration,
  getTimePhaseLabel,
  unlockOnsenStamp,
  type ScenicWaypoint,
} from './world/onsenWorld.ts';
import { OnsenAudioEngine } from './audio/onsenAudio.ts';
import { YouTubeDjController, type YouTubePlaybackStatus } from './audio/youtubePlayer.ts';
import { OnsenSocketClient } from './network/onsenSocket.ts';
import { OnsenCanvas, type SceneBridge } from './scene/OnsenCanvas.tsx';
import { VirtualJoystick } from './components/VirtualJoystick.tsx';
import { CharacterPreviewCanvas } from './components/CharacterPreviewCanvas.tsx';

const SEASON_OPTIONS: Array<{ id: Season; label: string }> = [
  { id: 'spring', label: '春樱' },
  { id: 'summer', label: '夏萤' },
  { id: 'autumn', label: '秋枫' },
  { id: 'winter', label: '冬雪' },
];

const TIME_OPTIONS: Array<{ id: TimePreset; label: string }> = [
  { id: 'auto', label: '自动昼夜' },
  { id: 'dawn', label: '清晨' },
  { id: 'afternoon', label: '午后' },
  { id: 'dusk', label: '黄昏' },
  { id: 'night', label: '深夜' },
];

const STAMP_STORAGE_KEY = 'nukumori_onsen_stamps_v1';
const VALID_STAMP_IDS = new Set<string>(ONSEN_STAMPS.map((s) => s.id));

function loadStoredStamps(): OnsenStampId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STAMP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is OnsenStampId => typeof id === 'string' && VALID_STAMP_IDS.has(id));
  } catch {
    return [];
  }
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [entered, setEntered] = useState(false);
  const [nickname, setNickname] = useState('小筑旅人');
  const [gender, setGender] = useState<Gender>('female');
  const [yukata, setYukata] = useState<YukataStyle>('sakura');
  const [previewWading, setPreviewWading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [selfId, setSelfId] = useState<string | null>(null);
  const [worldEpochMs, setWorldEpochMs] = useState<number>(() => Date.now());
  const [shojiOpen, setShojiOpen] = useState(false);
  const [templeShojiOpen, setTempleShojiOpen] = useState(false);
  const [season, setSeason] = useState<Season>('spring');
  const [timePreset, setTimePreset] = useState<TimePreset>('auto');
  const [bellTriggerSeq, setBellTriggerSeq] = useState(0);
  const [bellToast, setBellToast] = useState<string | null>(null);
  const [unlockedStamps, setUnlockedStamps] = useState<OnsenStampId[]>(loadStoredStamps);
  const [showStampBook, setShowStampBook] = useState(false);
  const [stampToast, setStampToast] = useState<string | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFlash, setPhotoFlash] = useState(false);
  const [photoToast, setPhotoToast] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showRoster, setShowRoster] = useState(false);
  const [showEmoteTray, setShowEmoteTray] = useState(false);
  const [djState, setDjState] = useState<DjRadioState>({
    occupiedById: null,
    occupiedByName: null,
    trackIndex: 0,
    customVideoId: null,
    customTitle: null,
    vinylFilter: false,
    isPlaying: false,
  });
  const [ytStatus, setYtStatus] = useState<YouTubePlaybackStatus>('idle');
  const [ytUrlInput, setYtUrlInput] = useState('');
  const [ytUrlError, setYtUrlError] = useState<string | null>(null);

  const [remotePlayers, setRemotePlayers] = useState<Map<string, PlayerState>>(() => new Map());
  const [activeBubbles, setActiveBubbles] = useState<ChatBubble[]>([]);
  const [chatText, setChatText] = useState('');
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showWishModal, setShowWishModal] = useState(false);
  const [wishText, setWishText] = useState('');

  const [hudSnapshot, setHudSnapshot] = useState<{
    zoneLabel: string;
    promptLabel: string | null;
    isWading: boolean;
    towelOnHead: boolean;
    firstPerson: boolean;
    isSitting: boolean;
    sitKind?: SitSpotKind;
    soakRest: boolean;
    isTipsy: boolean;
    isDj: boolean;
    isHandsUp: boolean;
    activeEmote: EmoteKind | null;
    isScrubbing: boolean;
    scrubTargetName: string | null;
    scrubProgress: number;
    overlookMode: boolean;
    soakSeconds: number;
    blushLevel: number;
    gameHour: number;
  }>({
    zoneLabel: '竹林石阶小院',
    promptLabel: null,
    isWading: false,
    towelOnHead: false,
    firstPerson: false,
    isSitting: false,
    sitKind: undefined,
    soakRest: false,
    isTipsy: false,
    isDj: false,
    isHandsUp: false,
    activeEmote: null,
    isScrubbing: false,
    scrubTargetName: null,
    scrubProgress: 0,
    overlookMode: false,
    soakSeconds: 0,
    blushLevel: 0,
    gameHour: 16.5,
  });
  const [soakPillMounted, setSoakPillMounted] = useState(false);
  const [soakPillFading, setSoakPillFading] = useState(false);

  const audioRef = useRef<OnsenAudioEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new OnsenAudioEngine();
  }
  const socketRef = useRef<OnsenSocketClient | null>(null);
  const bridgeRef = useRef<SceneBridge | null>(null);
  const ytRef = useRef<YouTubeDjController | null>(null);
  const pendingWorldRef = useRef<{ props: FloatingPropState[]; lanterns: WaterLantern[] } | null>(null);
  const unlockedStampsRef = useRef<OnsenStampId[]>(unlockedStamps);
  unlockedStampsRef.current = unlockedStamps;
  const stampToastTimerRef = useRef<number | null>(null);
  const photoToastTimerRef = useRef<number | null>(null);
  const selfPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 30 });

  const appearance: PlayerAppearance = useMemo(
    () => ({ gender, yukata }),
    [gender, yukata],
  );
  const djMeta = useMemo(() => resolveDjTrackMeta(djState), [djState]);

  useEffect(() => {
    const controller = new YouTubeDjController('youtube-dj-player-slot', (status) => {
      setYtStatus(status);
      audioRef.current?.setYouTubePlaybackActive(status === 'playing');
    });
    ytRef.current = controller;
    void controller.mount();
    return () => {
      controller.destroy();
      ytRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.syncDjState(djState);
    ytRef.current?.sync({
      isPlaying: djState.isPlaying,
      videoId: djMeta.activeVideoId,
      muted,
      vinylFilter: djState.vinylFilter,
    });
    if (!djState.isPlaying || !djMeta.isYouTube) {
      audioRef.current?.setYouTubePlaybackActive(false);
    }
  }, [djState, djMeta, muted]);

  useEffect(() => {
    if (!entered) return;
    const unlock = () => {
      audioRef.current?.initAndStart();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [entered]);

  useEffect(() => {
    document.body.dataset.state = entered ? 'playing' : 'title';
  }, [entered]);

  // Smooth fade-out & auto-hide when breeze cooldown returns soakSeconds to 00:00
  useEffect(() => {
    if (!entered) {
      setSoakPillMounted(false);
      setSoakPillFading(false);
      return;
    }
    const activeThermal = hudSnapshot.isWading || hudSnapshot.soakSeconds > 0;
    if (activeThermal) {
      setSoakPillMounted(true);
      setSoakPillFading(false);
      return;
    }
    if (!soakPillMounted) return;
    setSoakPillFading(true);
    const hideTimer = window.setTimeout(() => {
      setSoakPillMounted(false);
      setSoakPillFading(false);
    }, 520);
    return () => window.clearTimeout(hideTimer);
  }, [entered, hudSnapshot.isWading, hudSnapshot.soakSeconds, soakPillMounted]);

  // Periodically prune expired 5s chat bubbles
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setActiveBubbles((prev) => {
        const next = prev.filter((b) => b.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
    }, 500);
    return () => clearInterval(timer);
  }, []);

  // Connect WebSocket client
  useEffect(() => {
    const client = new OnsenSocketClient({
      onInit(snapshot) {
        setSelfId(snapshot.selfId);
        setWorldEpochMs(snapshot.worldEpochMs);
        setShojiOpen(snapshot.shojiOpen);
        setTempleShojiOpen(snapshot.templeShojiOpen);
        if (snapshot.djState) {
          setDjState(snapshot.djState);
        }
        const map = new Map<string, PlayerState>();
        snapshot.players.forEach((p) => map.set(p.id, p));
        setRemotePlayers(map);
        if (bridgeRef.current) {
          bridgeRef.current.applySnapshotWorld(snapshot.floatingProps, snapshot.lanterns);
        } else {
          pendingWorldRef.current = {
            props: snapshot.floatingProps,
            lanterns: snapshot.lanterns,
          };
        }
      },
      onRoomFull(maxPlayers) {
        setJoinError(`暖泉小筑汤池已满员（${maxPlayers} / ${maxPlayers} 人），请稍后再试`);
        setEntered(false);
      },
      onPlayerJoined(player) {
        setRemotePlayers((prev) => {
          const next = new Map(prev);
          next.set(player.id, player);
          return next;
        });
      },
      onPlayerLeft(playerId) {
        setRemotePlayers((prev) => {
          if (!prev.has(playerId)) return prev;
          const next = new Map(prev);
          next.delete(playerId);
          return next;
        });
      },
      onPlayerMoved(player) {
        setRemotePlayers((prev) => {
          const existing = prev.get(player.id);
          if (!existing) return prev;
          const next = new Map(prev);
          next.set(player.id, { ...existing, ...player });
          return next;
        });
      },
      onShojiUpdated(open) {
        setShojiOpen(open);
        audioRef.current?.playShojiSlide();
      },
      onTempleShojiUpdated(open) {
        setTempleShojiOpen(open);
        audioRef.current?.playShojiSlide();
      },
      onDjStateUpdated(nextDj) {
        setDjState(nextDj);
      },
      onBellRung(_at, byName) {
        setBellTriggerSeq((s) => s + 1);
        setBellToast(`${byName} 鸣响了山寺梵钟`);
        window.setTimeout(() => setBellToast(null), 4200);
      },
      onChimeRung(index, byPlayerId) {
        bridgeRef.current?.applyChimeRung(index, byPlayerId);
      },
      onChatBroadcast(bubble) {
        setActiveBubbles((prev) => [
          ...prev.filter((b) => b.playerId !== bubble.playerId),
          bubble,
        ]);
      },
      onActionFx(fx) {
        bridgeRef.current?.applyActionFx(fx);
      },
      onPropUpdated(prop) {
        bridgeRef.current?.applyRemotePropUpdate(prop);
      },
      onLanternAdded(lantern) {
        bridgeRef.current?.applyLanternAdded(lantern);
      },
      onConnectionChange() {
        // Silent reconnect handled inside OnsenSocketClient
      },
    });
    socketRef.current = client;
    if (pendingWorldRef.current && bridgeRef.current) {
      bridgeRef.current.applySnapshotWorld(pendingWorldRef.current.props, pendingWorldRef.current.lanterns);
      pendingWorldRef.current = null;
    }
    return () => {
      client.disconnect();
      socketRef.current = null;
    };
  }, []);

  const handleEnterOnsen = useCallback((fromGesture: boolean | React.SyntheticEvent = true) => {
    const trimmed = nickname.trim() || '小筑旅人';
    setJoinError(null);
    if (fromGesture !== false) {
      audioRef.current?.initAndStart();
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setEntered(true);
    socketRef.current?.connect(trimmed, { gender, yukata });
  }, [nickname, gender, yukata]);

  // Support ?autostart=1 for automated inspection & instant entry
  useEffect(() => {
    if (autostart && !entered) {
      handleEnterOnsen(false);
    }
  }, [autostart, entered, handleEnterOnsen]);

  const awardStamp = useCallback((stampId: OnsenStampId) => {
    const res = unlockOnsenStamp(unlockedStampsRef.current, stampId);
    if (!res.newlyUnlocked) return;
    unlockedStampsRef.current = res.list;
    setUnlockedStamps(res.list);
    try {
      window.localStorage.setItem(STAMP_STORAGE_KEY, JSON.stringify(res.list));
    } catch {
      // Ignore private browsing storage limits
    }
    const def = ONSEN_STAMPS.find((s) => s.id === stampId);
    if (def) {
      audioRef.current?.playStampUnlock();
      setStampToast(`🏮 御朱印点亮：【${def.sealChar}】${def.title}`);
      if (stampToastTimerRef.current) {
        window.clearTimeout(stampToastTimerRef.current);
      }
      stampToastTimerRef.current = window.setTimeout(() => {
        setStampToast(null);
        stampToastTimerRef.current = null;
      }, 3600);
    }
  }, []);

  useEffect(() => {
    if (!entered) return;
    if (hudSnapshot.isWading || hudSnapshot.soakRest) {
      awardStamp('first_soak');
    }
    if (hudSnapshot.sitKind === 'tea_cushion') {
      awardStamp('tea_hearth');
    }
  }, [entered, hudSnapshot.isWading, hudSnapshot.soakRest, hudSnapshot.sitKind, awardStamp]);

  // Keyboard shortcuts: Esc (exit photo mode / modals), P (Photo Mode), M (Scenic Guide), H (Hands Up / dock), 1-4 (Emotes)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!entered) return;
      if (e.code === 'Escape' && !e.repeat) {
        if (photoMode) {
          setPhotoMode(false);
          return;
        }
        if (showGuide) {
          setShowGuide(false);
          return;
        }
        if (showRoster) {
          setShowRoster(false);
          return;
        }
        if (showStampBook) {
          setShowStampBook(false);
          return;
        }
        if (showWishModal) {
          setShowWishModal(false);
          return;
        }
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyP' && !e.repeat) {
        setPhotoMode((prev) => {
          const next = !prev;
          if (next) {
            setShowGuide(false);
            setShowRoster(false);
            setShowStampBook(false);
            setShowWishModal(false);
          }
          return next;
        });
        return;
      }
      if (e.code === 'KeyM' && !e.repeat && !photoMode) {
        setShowGuide((g) => {
          const next = !g;
          if (next) setShowRoster(false);
          return next;
        });
        return;
      }
      if (e.code === 'KeyH' && !e.repeat && !photoMode) {
        if (djState.isPlaying) {
          bridgeRef.current?.toggleHandsUp();
        } else {
          setDockCollapsed((c) => !c);
        }
      } else if (!e.repeat && !photoMode && !showWishModal && !showStampBook) {
        const preset = EMOTE_PRESETS.find((em) => `Digit${em.key}` === e.code);
        if (preset) {
          bridgeRef.current?.triggerEmote(preset.kind);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered, djState.isPlaying, photoMode, showGuide, showRoster, showStampBook, showWishModal]);

  const handleSelfMove = useCallback(
    (state: {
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
      isDj: boolean;
      isHandsUp: boolean;
      activeEmote?: EmoteKind | null;
      scrubbingTargetId?: string | null;
      blushLevel?: number;
      moving: boolean;
    }) => {
      selfPosRef.current = { x: state.x, z: state.z };
      socketRef.current?.send({
        type: 'move',
        ...state,
      });
    },
    [],
  );

  const handleToggleShoji = useCallback(() => {
    setShojiOpen((prev) => !prev);
    socketRef.current?.send({ type: 'toggle_shoji' });
  }, []);

  const handleToggleTempleShoji = useCallback(() => {
    setTempleShojiOpen((prev) => !prev);
    socketRef.current?.send({ type: 'toggle_temple_shoji' });
  }, []);

  const handleEnterDj = useCallback(() => {
    audioRef.current?.initAndStart();
    if (djState.occupiedById && djState.occupiedById !== (selfId ?? 'self')) return;
    const nextDj: DjRadioState = {
      ...djState,
      occupiedById: selfId ?? 'self',
      occupiedByName: nickname.trim() || '小筑旅人',
      isPlaying: true,
    };
    const nextMeta = resolveDjTrackMeta(nextDj);
    setDjState(nextDj);
    setYtUrlError(null);
    ytRef.current?.sync({
      isPlaying: true,
      videoId: nextMeta.activeVideoId,
      muted,
      vinylFilter: nextDj.vinylFilter,
    });
    if (nextMeta.isYouTube) {
      ytRef.current?.kickPlay();
    }
    socketRef.current?.send({ type: 'enter_dj' });
  }, [djState, selfId, nickname, muted]);

  const handleLeaveDj = useCallback(() => {
    setYtUrlError(null);
    setDjState((prev) => {
      if (prev.occupiedById && prev.occupiedById !== (selfId ?? 'self')) return prev;
      return {
        ...prev,
        occupiedById: null,
        occupiedByName: null,
        customVideoId: null,
        customTitle: null,
        isPlaying: false,
      };
    });
    socketRef.current?.send({ type: 'leave_dj' });
  }, [selfId]);

  const handleNextDjTrack = useCallback(() => {
    audioRef.current?.initAndStart();
    const nextIdx = (djState.trackIndex + 1) % DJ_TRACKS.length;
    const nextDj: DjRadioState = {
      ...djState,
      trackIndex: nextIdx,
      customVideoId: null,
      customTitle: null,
      isPlaying: true,
    };
    const nextMeta = resolveDjTrackMeta(nextDj);
    setDjState(nextDj);
    setYtUrlError(null);
    ytRef.current?.sync({
      isPlaying: true,
      videoId: nextMeta.activeVideoId,
      muted,
      vinylFilter: nextDj.vinylFilter,
    });
    if (nextMeta.isYouTube) {
      ytRef.current?.kickPlay();
    }
    socketRef.current?.send({ type: 'dj_set_track', trackIndex: nextIdx });
  }, [djState, muted]);

  const handleSubmitYouTubeUrl = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const videoId = parseYouTubeVideoId(ytUrlInput);
      if (!videoId) {
        setYtUrlError('请输入有效的 YouTube 链接或 11 位视频 ID');
        return;
      }
      setYtUrlError(null);
      audioRef.current?.initAndStart();
      const nextTitle =
        videoId === DEFAULT_YOUTUBE_VIDEO_ID ? DEFAULT_YOUTUBE_TITLE : `🎧 YouTube 电音 (${videoId})`;
      const nextDj: DjRadioState = {
        ...djState,
        occupiedById: djState.occupiedById ?? selfId ?? 'self',
        occupiedByName: djState.occupiedByName ?? (nickname.trim() || '小筑旅人'),
        trackIndex: 0,
        customVideoId: videoId,
        customTitle: nextTitle,
        isPlaying: true,
      };
      setDjState(nextDj);
      setYtUrlInput('');
      ytRef.current?.sync({
        isPlaying: true,
        videoId,
        muted,
        vinylFilter: nextDj.vinylFilter,
      });
      ytRef.current?.kickPlay();
      socketRef.current?.send({ type: 'dj_set_youtube', urlOrId: videoId });
    },
    [ytUrlInput, djState, selfId, nickname, muted],
  );

  const handleToggleVinylFilter = useCallback(() => {
    audioRef.current?.initAndStart();
    setDjState((prev) => ({
      ...prev,
      vinylFilter: !prev.vinylFilter,
    }));
    socketRef.current?.send({ type: 'dj_toggle_filter' });
  }, []);

  const handleRingBell = useCallback(() => {
    awardStamp('wind_chime');
    socketRef.current?.send({ type: 'ring_bell' });
  }, [awardStamp]);

  const handleRingChime = useCallback(
    (index: number) => {
      awardStamp('wind_chime');
      socketRef.current?.send({ type: 'ring_chime', index });
    },
    [awardStamp],
  );

  const handleSendChat = useCallback((text: string, isZenQuote = false) => {
    const clean = text.trim();
    if (!clean) return;
    socketRef.current?.send({ type: 'chat', text: clean, isZenQuote });
  }, []);

  const handleBathAction = useCallback(
    (
      kind: BathActionKind,
      x: number,
      z: number,
      propId?: string,
      targetId?: string,
      emoteKind?: EmoteKind,
    ) => {
      if (kind === 'scrub_complete') awardStamp('back_scrub');
      if (kind === 'tea') awardStamp('tea_hearth');
      if (kind === 'egg' || kind === 'duck') awardStamp('onsen_egg');
      socketRef.current?.send({ type: 'bath_action', kind, x, z, propId, targetId, emoteKind });
    },
    [awardStamp],
  );

  const handlePushProp = useCallback((prop: FloatingPropState) => {
    socketRef.current?.send({
      type: 'push_prop',
      id: prop.id,
      x: prop.x,
      z: prop.z,
      vx: prop.vx,
      vz: prop.vz,
      rotation: prop.rotation,
    });
  }, []);

  const handleReleaseLantern = useCallback(
    (wish: string, x?: number, z?: number) => {
      awardStamp('water_lantern');
      socketRef.current?.send({ type: 'release_lantern', wish, x, z });
    },
    [awardStamp],
  );

  const handleOpenWishModal = useCallback(() => {
    setShowWishModal(true);
  }, []);

  const handleSubmitWish = (e: React.FormEvent) => {
    e.preventDefault();
    const finalWish = wishText.trim() || LANTERN_WISH_PRESETS[0];
    bridgeRef.current?.releaseLantern(finalWish);
    setWishText('');
    setShowWishModal(false);
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    handleSendChat(chatText, false);
    setChatText('');
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  };

  const handleJoystickMove = useCallback((x: number, y: number) => {
    bridgeRef.current?.setJoystickInput(x, y);
  }, []);

  const showNoticeToast = useCallback((msg: string) => {
    setPhotoToast(msg);
    if (photoToastTimerRef.current) {
      window.clearTimeout(photoToastTimerRef.current);
    }
    photoToastTimerRef.current = window.setTimeout(() => {
      setPhotoToast(null);
      photoToastTimerRef.current = null;
    }, 3200);
  }, []);

  const handleTakeSnapshot = useCallback(() => {
    audioRef.current?.initAndStart();
    audioRef.current?.playPhotoShutter();
    setPhotoFlash(true);
    window.setTimeout(() => setPhotoFlash(false), 260);
    const dataUrl = bridgeRef.current?.captureSnapshotDataUrl();
    if (dataUrl) {
      const a = document.createElement('a');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      a.href = dataUrl;
      a.download = `nukumori-onsen-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showNoticeToast('📸 已保存暖泉留念明信片');
    } else {
      showNoticeToast('📸 已定格此刻汤院风光');
    }
  }, [showNoticeToast]);

  const handleTeleportWaypoint = useCallback(
    (wp: ScenicWaypoint) => {
      audioRef.current?.initAndStart();
      audioRef.current?.playWaypointChime();
      bridgeRef.current?.teleportTo(wp.x, wp.z, wp.yaw);
      setShowGuide(false);
      showNoticeToast(`🧭 已漫步至「${wp.label}」`);
    },
    [showNoticeToast],
  );

  const handleVisitTraveler = useCallback(
    (rp: PlayerState) => {
      audioRef.current?.initAndStart();
      audioRef.current?.playWaypointChime();
      const destX = rp.x + 1.05;
      const destZ = rp.z + 0.85;
      const faceYaw = Math.atan2(-(rp.x - destX), -(rp.z - destZ));
      bridgeRef.current?.teleportTo(destX, destZ, faceYaw);
      setShowRoster(false);
      showNoticeToast(`🏮 已前往与 ${rp.name} 同行`);
    },
    [showNoticeToast],
  );

  const onlineCount = Math.max(entered ? 1 : 0, remotePlayers.size);
  const selfIsDj = Boolean(
    entered &&
      (hudSnapshot.isDj || (djState.isPlaying && djState.occupiedById && djState.occupiedById === (selfId ?? 'self'))),
  );

  const travelerRoster = useMemo(() => {
    if (!entered) return [];
    const list: Array<{
      id: string;
      name: string;
      appearance: PlayerAppearance;
      zoneLabel: string;
      isSelf: boolean;
      isWading: boolean;
      isDj: boolean;
      remote?: PlayerState;
    }> = [
      {
        id: selfId ?? 'self',
        name: nickname.trim() || '小筑旅人',
        appearance,
        zoneLabel: hudSnapshot.zoneLabel,
        isSelf: true,
        isWading: hudSnapshot.isWading,
        isDj: selfIsDj,
      },
    ];
    remotePlayers.forEach((rp, id) => {
      if (id === selfId) return;
      list.push({
        id,
        name: rp.name,
        appearance: rp.appearance,
        zoneLabel: detectZoneLabel(rp.x, rp.z),
        isSelf: false,
        isWading: rp.isWading,
        isDj: Boolean(rp.isDj || djState.occupiedById === id),
        remote: rp,
      });
    });
    return list;
  }, [entered, selfId, nickname, appearance, hudSnapshot.zoneLabel, hudSnapshot.isWading, selfIsDj, remotePlayers, djState.occupiedById]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#121316] text-[#f3efe6]">
      {/* Non-zero invisible YouTube IFrame host so Chromium honors playback cleanly */}
      <div
        id="youtube-dj-player-slot"
        data-testid="youtube-player-host"
        className="fixed bottom-0 right-0 w-[200px] h-[112px] opacity-[0.001] pointer-events-none -z-10 overflow-hidden"
        aria-hidden="true"
      />
      {/* Isolated Full-Viewport 3D Canvas */}
      <OnsenCanvas
        entered={entered}
        photoMode={photoMode}
        selfId={selfId}
        selfName={nickname.trim() || '小筑旅人'}
        selfAppearance={appearance}
        season={season}
        timePreset={timePreset}
        worldEpochMs={worldEpochMs}
        shojiOpen={shojiOpen}
        templeShojiOpen={templeShojiOpen}
        djState={djState}
        remotePlayers={remotePlayers}
        activeBubbles={activeBubbles}
        bellTriggerSeq={bellTriggerSeq}
        audioEngine={audioRef.current}
        onSelfMove={handleSelfMove}
        onToggleShoji={handleToggleShoji}
        onToggleTempleShoji={handleToggleTempleShoji}
        onEnterDj={handleEnterDj}
        onLeaveDj={handleLeaveDj}
        onRingBell={handleRingBell}
        onRingChime={handleRingChime}
        onSendChat={handleSendChat}
        onBathAction={handleBathAction}
        onPushProp={handlePushProp}
        onReleaseLantern={handleReleaseLantern}
        onOpenWishModal={handleOpenWishModal}
        onHudSnapshot={setHudSnapshot}
        bridgeRef={bridgeRef}
      />

      {/* TITLE / ENTRY SCREEN OVERLAY */}
      {!entered && (
        <div className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-6 pointer-events-auto bg-[#0f1216]/35">
          <section
            aria-label="入筑泡汤设定"
            className="w-full max-w-[760px] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl bg-[#16191f]/92 border border-[#e7dfd2]/15 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
          >
            {/* Bespoke SVG Crest + Title */}
            <div className="flex flex-col items-center text-center mb-5">
              <svg
                width="40"
                height="40"
                viewBox="0 0 44 44"
                fill="none"
                aria-hidden="true"
                className="mb-2 text-[#d9b882]"
              >
                <circle cx="22" cy="22" r="19" stroke="currentColor" strokeWidth="1.2" strokeDasharray="88 14" />
                <path d="M12 28c4-3 16-3 20 0" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M17 21c0-3 2-5 0-8M22 20c0-3 2-5 0-8M27 21c0-3 2-5 0-8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <h1 className="font-temple text-3xl tracking-[0.14em] text-[#f5efe4]">
                暖泉小筑
              </h1>
              <p className="mt-1 text-[11px] tracking-[0.22em] text-[#b9b0a1] uppercase">
                NUKUMORI ONSEN
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#d6ccbc]">
                山风微凉，汤水正暖，三十位旅人的静谧歇脚处。
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-5 items-start">
              {/* Live 3D Outfit & Towel Preview */}
              <CharacterPreviewCanvas
                appearance={appearance}
                previewWading={previewWading}
                onTogglePreviewWading={setPreviewWading}
              />

              <div className="space-y-4">
                <div>
                  <label htmlFor="traveler-name" className="block text-xs text-[#c7beb0] mb-1.5">
                    旅人名号
                  </label>
                  <input
                    id="traveler-name"
                    type="text"
                    maxLength={14}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleEnterOnsen();
                    }}
                    placeholder="小筑旅人"
                    className="w-full rounded-lg bg-[#0e1014] border border-[#e7dfd2]/20 px-3.5 py-2.5 text-sm text-[#f3efe6] placeholder:text-[#7c766c] focus:outline-none focus:border-[#d9b882]"
                  />
                </div>

                <div>
                  <span className="block text-xs text-[#c7beb0] mb-1.5">旅人款式</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'male', label: '男生' },
                        { id: 'female', label: '女生' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`gender-${opt.id}`}
                        onClick={() => {
                          setGender(opt.id);
                          setYukata((prev) => {
                            if (opt.id === 'male' && prev === 'sakura') return 'indigo';
                            if (opt.id === 'female' && prev === 'indigo') return 'sakura';
                            return prev;
                          });
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          gender === opt.id
                            ? 'bg-[#2a323e] border-[#d9b882] text-[#f5efe4]'
                            : 'bg-[#101318] border-[#e7dfd2]/12 text-[#a79f92] hover:text-[#f3efe6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#9b9387]">
                    {gender === 'female'
                      ? '高腰樱花浴衣配双层蝴蝶结 · 入水粉色高胸围浴巾'
                      : '靛青麻叶纹浴衣配短羽织茶色角带 · 入水腰间白色浴巾'}
                  </p>
                </div>

                <div>
                  <span className="block text-xs text-[#c7beb0] mb-1.5">素雅浴衣配色</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(Object.keys(YUKATA_PALETTES) as YukataStyle[]).map((styleKey) => {
                      const pal = YUKATA_PALETTES[styleKey];
                      const active = yukata === styleKey;
                      return (
                        <button
                          key={styleKey}
                          type="button"
                          data-testid={`yukata-${styleKey}`}
                          onClick={() => setYukata(styleKey)}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#2a323e] border-[#d9b882] text-[#f5efe4]'
                              : 'bg-[#101318] border-[#e7dfd2]/12 text-[#a79f92] hover:text-[#f3efe6]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                            style={{ backgroundColor: pal.primary }}
                          />
                          <span>{pal.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {joinError && (
                  <p role="alert" className="text-xs text-[#e5897d] text-center">
                    {joinError}
                  </p>
                )}

                <button
                  type="button"
                  data-start="true"
                  onClick={handleEnterOnsen}
                  className="w-full mt-1 py-3 px-4 rounded-xl bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] font-semibold text-sm tracking-[0.12em] transition-colors cursor-pointer"
                >
                  入筑 · 泡汤
                </button>
              </div>
            </div>

            <p className="mt-4 text-[11px] text-center text-[#948c7e]">
              摇杆 / WASD / 点击地面漫步 · 拖拽 360° 环视 · E 交互 · F 拨水花 · T 毛巾
            </p>
          </section>
        </div>
      )}

      {/* PHOTO MODE SHUTTER FLASH */}
      {entered && photoFlash && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 pointer-events-none bg-white/70 transition-opacity duration-200"
        />
      )}

      {/* PURE ZEN PHOTO MODE OVERLAY */}
      {entered && photoMode && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {photoToast && (
            <div
              data-testid="photo-toast"
              className="fixed top-6 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-[#161920]/90 border border-[#d9b882]/45 text-xs text-[#f2e2c2] tracking-wider whitespace-nowrap shadow-lg"
            >
              {photoToast}
            </div>
          )}
          <div
            data-testid="photo-mode-bar"
            className="fixed bottom-5 right-5 flex items-center gap-2 p-1.5 rounded-2xl bg-[#14171d]/90 border border-[#e7dfd2]/20 shadow-2xl pointer-events-auto"
          >
            <button
              type="button"
              data-testid="photo-capture-btn"
              onClick={handleTakeSnapshot}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>定格留念</span>
            </button>
            <button
              type="button"
              data-testid="photo-exit-btn"
              onClick={() => setPhotoMode(false)}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1e232c] hover:bg-[#2a313e] border border-[#e7dfd2]/15 text-xs text-[#ebe3d4] transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>退出留念 [Esc]</span>
            </button>
          </div>
        </div>
      )}

      {/* IN-WORLD PLAYING HUD (Zero Viewport Occlusion) */}
      {entered && !photoMode && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Unified Responsive Top HUD: stacked rows on mobile portrait, split left/right on sm+ */}
          <div className="fixed top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between pointer-events-none">
            {/* Temple Occupancy, Quick Guide, Photo & Audio Readout */}
            <div className={`relative flex flex-col items-stretch sm:items-start gap-2 pointer-events-auto max-w-full ${showGuide || showRoster ? 'z-30' : ''}`}>
              <div
                data-testid="top-status-bar"
                className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2 rounded-xl bg-[#14171d]/85 border border-[#e7dfd2]/15 w-full sm:w-auto"
              >
                {/* Row 1 (Mobile full-width): Title · Occupancy · Thermal Capsule + Mute Icon */}
                <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto min-w-0">
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 sm:gap-2.5 min-w-0">
                    <span className="font-temple text-xs sm:text-sm tracking-[0.12em] text-[#f5efe4] whitespace-nowrap">
                      暖泉小筑
                    </span>
                    <span aria-hidden="true" className="text-[#8e867a]">·</span>
                    <button
                      type="button"
                      data-testid="roster-toggle-btn"
                      onClick={() => {
                        setShowRoster((r) => {
                          const next = !r;
                          if (next) setShowGuide(false);
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                        showRoster
                          ? 'bg-[#c99e63] border-[#e7c78f] text-[#171410] font-semibold'
                          : 'bg-[#1a1f28] hover:bg-[#262d39] border-[#e7dfd2]/12 text-[#dfd5c4]'
                      }`}
                    >
                      <Users className="w-3 h-3 shrink-0" />
                      <span className="tabular-nums" data-testid="online-count">
                        {onlineCount} / {MAX_ROOM_PLAYERS} 人泡汤中
                      </span>
                    </button>
                    {soakPillMounted && (
                      <span
                        data-testid="soak-timer"
                        data-thermal-mode={hudSnapshot.isWading ? 'soaking' : 'cooling'}
                        data-fading={soakPillFading ? 'true' : 'false'}
                        title={
                          hudSnapshot.isWading
                            ? '泡汤累计计时中，脸颊随体温渐红'
                            : '山风吹拂散热中，红晕正随倒数回落'
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] tabular-nums whitespace-nowrap border transition-all duration-500 ${
                          hudSnapshot.isWading
                            ? 'bg-[#e89578]/20 border-[#e8a282]/45 text-[#ffd9c7]'
                            : 'bg-[#5ec2d6]/18 border-[#88e2f2]/45 text-[#d4f7ff]'
                        } ${soakPillFading ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}
                      >
                        <span>
                          {hudSnapshot.isWading
                            ? `♨️ 泡汤 ${formatSoakDuration(hudSnapshot.soakSeconds)}`
                            : `🍃 吹风散热 ${formatSoakDuration(
                                hudSnapshot.soakSeconds > 0 ? Math.ceil(hudSnapshot.soakSeconds) : 0,
                              )}`}
                        </span>
                      </span>
                    )}
                    <span aria-hidden="true" className="text-[#8e867a] hidden sm:inline">·</span>
                    <span className="text-xs text-[#b8ae9f] hidden sm:inline whitespace-nowrap" data-testid="zone-label">
                      {hudSnapshot.zoneLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? '开启环境音效' : '静音环境音效'}
                    className="sm:hidden p-1.5 rounded-lg bg-[#1d222b] hover:bg-[#2a313d] text-[#dfd5c4] transition-colors cursor-pointer shrink-0"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Row 2 (Mobile separate quick strip; Desktop inline right): Guide · Photo · Stamps (+ Desktop Mute) */}
                <div
                  data-testid="top-quick-actions"
                  className="flex items-center flex-wrap gap-2 sm:gap-1.5 pt-1.5 border-t border-[#e7dfd2]/10 sm:pt-0 sm:border-t-0 shrink-0"
                >
                  <button
                    type="button"
                    data-testid="guide-toggle-btn"
                    onClick={() => {
                      setShowGuide((g) => {
                        const next = !g;
                        if (next) setShowRoster(false);
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      showGuide
                        ? 'bg-[#c99e63] border-[#e7c78f] text-[#171410]'
                        : 'bg-[#1d222b] hover:bg-[#2a313d] border-[#e7dfd2]/15 text-[#ebe3d4]'
                    }`}
                  >
                    <Compass className="w-3 h-3" />
                    <span>导览 [M]</span>
                  </button>
                  <button
                    type="button"
                    data-testid="photo-mode-btn"
                    onClick={() => {
                      setShowGuide(false);
                      setShowRoster(false);
                      setShowStampBook(false);
                      setPhotoMode(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#1d222b] hover:bg-[#2a313d] border border-[#e7dfd2]/15 text-[#ebe3d4] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-3 h-3 text-[#d9b882]" />
                    <span>留念 [P]</span>
                  </button>
                  <button
                    type="button"
                    data-testid="stamp-book-btn"
                    onClick={() => setShowStampBook((s) => !s)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      showStampBook
                        ? 'bg-[#c99e63] border-[#e7c78f] text-[#171410]'
                        : 'bg-[#1d222b] hover:bg-[#2a313d] border-[#d9b882]/30 text-[#f2dfc0]'
                    }`}
                  >
                    🏮 巡礼 {unlockedStamps.length}/{ONSEN_STAMPS.length}
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? '开启环境音效' : '静音环境音效'}
                    className="hidden sm:inline-flex p-1.5 rounded-lg bg-[#1d222b] hover:bg-[#2a313d] text-[#dfd5c4] transition-colors cursor-pointer shrink-0"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Quick Scenic Waypoints Guide Popover */}
              {showGuide && (
                <section
                  data-testid="scenic-guide-popover"
                  aria-label="小筑境域导览"
                  className="w-[340px] sm:w-[400px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#14171d]/95 border border-[#d9b882]/35 p-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div>
                      <h3 className="font-temple text-sm tracking-[0.1em] text-[#f5e7cb]">
                        🧭 小筑境域 · 一键漫步导览
                      </h3>
                      <p className="text-[11px] text-[#a79e90] mt-0.5">
                        点击任意境域即刻随山风身临其境
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowGuide(false)}
                      aria-label="关闭境域导览"
                      className="p-1 rounded-lg text-[#a39a8c] hover:text-[#f5efe4] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {SCENIC_WAYPOINTS.map((wp) => {
                      const isHere = hudSnapshot.zoneLabel === wp.zoneLabel;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          data-testid={`waypoint-btn-${wp.id}`}
                          onClick={() => handleTeleportWaypoint(wp)}
                          className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                            isHere
                              ? 'bg-[#2a241b] border-[#d9b882]/60 text-[#f7e7c8]'
                              : 'bg-[#1a1e26] hover:bg-[#232935] border-[#e7dfd2]/10 text-[#eae2d3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold">{wp.label}</span>
                            {isHere && (
                              <span className="px-1.5 py-0.5 rounded bg-[#c99e63]/25 text-[10px] text-[#f0cfa0]">
                                当前
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] text-[#a89f92] line-clamp-1">
                            {wp.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Clickable Online Traveler Roster Popover */}
              {showRoster && (
                <section
                  data-testid="traveler-roster-popover"
                  aria-label="同池旅人名录"
                  className="w-[320px] sm:w-[360px] max-w-[calc(100vw-24px)] max-h-[320px] overflow-y-auto rounded-2xl bg-[#14171d]/95 border border-[#d9b882]/35 p-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="font-temple text-sm tracking-[0.1em] text-[#f5e7cb]">
                      🏮 同池旅人 ({travelerRoster.length} / {MAX_ROOM_PLAYERS})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowRoster(false)}
                      aria-label="关闭旅人名录"
                      className="p-1 rounded-lg text-[#a39a8c] hover:text-[#f5efe4] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {travelerRoster.map((tr) => {
                      const pal = YUKATA_PALETTES[tr.appearance.yukata];
                      return (
                        <div
                          key={tr.id}
                          data-testid={`roster-item-${tr.id}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#1a1e26] border border-[#e7dfd2]/10"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                              style={{ backgroundColor: pal.primary }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium text-[#f3efe6] truncate">
                                  {tr.name}
                                </span>
                                {tr.isSelf && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#d9b882]/20 text-[10px] text-[#f0cfa0] shrink-0">
                                    自己
                                  </span>
                                )}
                                <span className="text-[10px] text-[#b4ab9c] shrink-0">
                                  {tr.isDj ? '🎧 打碟' : tr.isWading ? '♨️ 泡汤' : '🚶 漫步'}
                                </span>
                              </div>
                              <p className="text-[10px] text-[#9b9284] truncate">
                                {tr.zoneLabel}
                              </p>
                            </div>
                          </div>
                          {!tr.isSelf && tr.remote && (
                            <button
                              type="button"
                              data-testid={`roster-visit-${tr.id}`}
                              onClick={() => handleVisitTraveler(tr.remote!)}
                              className="px-2.5 py-1 rounded-lg bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              前往同行
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>

            {/* Day-Night & Four-Season Controls */}
            <div
              data-testid="top-controls-bar"
              className="flex flex-col items-start sm:items-end gap-1.5 pointer-events-auto max-w-full"
            >
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#14171d]/85 border border-[#e7dfd2]/15 max-w-full">
                {SEASON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSeason(opt.id)}
                    className={`px-2.5 py-1 sm:py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      season === opt.id
                        ? 'bg-[#c99e63] text-[#171410] font-semibold'
                        : 'text-[#c9c0b2] hover:text-[#f3efe6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#14171d]/85 border border-[#e7dfd2]/15 max-w-full">
                <span className="px-1.5 sm:px-2 text-[11px] text-[#d9b882] tabular-nums whitespace-nowrap">
                  {getTimePhaseLabel(hudSnapshot.gameHour)} {formatGameClock(hudSnapshot.gameHour)}
                </span>
                {TIME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimePreset(opt.id)}
                    className={`px-1.5 sm:px-2 py-1 rounded-lg text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                      timePreset === opt.id
                        ? 'bg-[#2c3543] text-[#f5efe4] border border-[#d9b882]/45'
                        : 'text-[#aba396] hover:text-[#f3efe6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bell Chime / Stamp Unlock / Photo Snapshot Floating Banner */}
          {(bellToast || stampToast || photoToast) && (
            <div
              data-testid={photoToast ? 'photo-toast' : stampToast ? 'stamp-toast' : 'bell-toast'}
              className="absolute top-48 sm:top-20 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-[#161920]/90 border border-[#d9b882]/40 text-xs text-[#f2e2c2] tracking-wider whitespace-nowrap shadow-lg"
            >
              {photoToast || stampToast || bellToast}
            </div>
          )}

          {/* Bottom-Left Frosted Virtual Joystick (above dock on mobile/tablet, corner on desktop) */}
          <div
            className={`fixed left-4 z-20 pointer-events-none transition-[bottom] duration-200 lg:left-6 lg:bottom-6 ${
              dockCollapsed ? 'bottom-12' : 'bottom-40 sm:bottom-28'
            }`}
          >
            <VirtualJoystick onVectorChange={handleJoystickMove} />
          </div>

          {/* Collapsible Bottom Control Dock */}
          <div
            data-testid="bottom-control-dock"
            className={`fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center transition-transform duration-200 pointer-events-auto w-max max-w-[calc(100vw-24px)] ${
              dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
            }`}
          >
            {/* Mountain Lo-Fi & YouTube Radio Now-Playing Strip + Contextual Prompt + Collapse Toggle */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-1.5 max-w-full">
              {djState.isPlaying && (
                <div
                  data-testid="dj-now-playing"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1c1915]/92 border border-[#d9b882]/40 text-xs text-[#f6e6c8] shadow-md whitespace-nowrap"
                >
                  <Disc3 className="w-3.5 h-3.5 text-[#e6bd78] animate-spin" style={{ animationDuration: djMeta.isEdm ? '2.6s' : '5s' }} />
                  <span>
                    正在播放：{djMeta.title} · DJ {djState.occupiedByName || '小筑旅人'}
                  </span>
                  {djMeta.isYouTube && (
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-[#e88c45]/25 text-[10px] text-[#ffd49e]">
                      {ytStatus === 'playing' ? 'YouTube 电音' : ytStatus === 'fallback' ? '电音合成兜底' : 'YouTube 连接中'}
                    </span>
                  )}
                  {djState.vinylFilter && (
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-[#d9b882]/20 text-[10px] text-[#f3d8a0]">
                      黑胶暖音
                    </span>
                  )}
                </div>
              )}
              {ytUrlError && (
                <span role="alert" className="px-2.5 py-1 rounded-lg bg-[#381c1a]/90 border border-[#e5897d]/45 text-[11px] text-[#f6c4be]">
                  {ytUrlError}
                </span>
              )}
              {hudSnapshot.promptLabel && (
                <button
                  type="button"
                  data-testid="nearby-interact-btn"
                  onClick={() => bridgeRef.current?.interactNearby()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] text-xs font-semibold shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{hudSnapshot.promptLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                aria-label={dockCollapsed ? '展开底部控制栏' : '收起底部控制栏'}
                className="flex items-center gap-1 px-3 py-1 rounded-lg bg-[#14171d]/85 border border-[#e7dfd2]/15 text-[11px] text-[#cfc6b7] hover:text-[#f3efe6] cursor-pointer whitespace-nowrap"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{dockCollapsed ? '展开控制' : '收起控制'}</span>
              </button>
            </div>

            {/* Quick Social Emote Tray [1-4] */}
            {showEmoteTray && !dockCollapsed && (
              <div
                data-testid="emote-tray"
                className="flex flex-wrap items-center justify-center gap-1.5 mb-1.5 px-2.5 py-1.5 rounded-xl bg-[#14171d]/92 border border-[#d9b882]/25 shadow-xl max-w-full"
              >
                {EMOTE_PRESETS.map((em) => {
                  const active = hudSnapshot.activeEmote === em.kind;
                  return (
                    <button
                      key={em.kind}
                      type="button"
                      data-testid={`emote-btn-${em.kind}`}
                      data-active={active ? 'true' : 'false'}
                      onClick={() => bridgeRef.current?.triggerEmote(em.kind)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#c99e63] border-[#e7c78f] text-[#171410] font-semibold'
                          : 'bg-[#1e232c] hover:bg-[#2a313e] border-[#e7dfd2]/12 text-[#ebe3d4]'
                      }`}
                    >
                      <span>{em.emoji}</span>
                      <span>{em.label}</span>
                      <span className="text-[10px] opacity-70">[{em.key}]</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Unified Horizontal Dock */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-2xl bg-[#14171d]/90 border border-[#e7dfd2]/15 shadow-2xl max-w-full">
              {selfIsDj && (
                <>
                  <button
                    type="button"
                    data-testid="dj-next-track-btn"
                    onClick={handleNextDjTrack}
                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#352b1f] hover:bg-[#463828] border border-[#d9b882]/45 text-xs text-[#f6e5c3] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5 text-[#e6bd78]" />
                    <span>切换曲目</span>
                  </button>
                  <form onSubmit={handleSubmitYouTubeUrl} className="flex items-center gap-1">
                    <label htmlFor="youtube-url-input" className="sr-only">
                      粘贴 YouTube 链接切歌
                    </label>
                    <input
                      id="youtube-url-input"
                      data-testid="youtube-url-input"
                      type="text"
                      value={ytUrlInput}
                      onChange={(e) => {
                        setYtUrlInput(e.target.value);
                        if (ytUrlError) setYtUrlError(null);
                      }}
                      placeholder="粘贴 YouTube 链接切歌..."
                      className="w-36 sm:w-44 rounded-lg bg-[#0d1014] border border-[#d9b882]/35 px-2.5 py-1.5 text-xs text-[#f3efe6] placeholder:text-[#7f7668] focus:outline-none focus:border-[#e6bd78]"
                    />
                    <button
                      type="submit"
                      data-testid="youtube-url-submit"
                      className="px-2.5 py-1.5 rounded-lg bg-[#d9a456] hover:bg-[#e5b368] text-[#171410] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      切歌
                    </button>
                  </form>
                  <button
                    type="button"
                    data-testid="dj-vinyl-filter-btn"
                    onClick={handleToggleVinylFilter}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                      djState.vinylFilter
                        ? 'bg-[#c99e63] border-[#e7c78f] text-[#171410] font-semibold'
                        : 'bg-[#1e232c] hover:bg-[#2a313e] border-[#e7dfd2]/15 text-[#ebe3d4]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>黑胶滤镜（复古暖音）</span>
                  </button>
                  <button
                    type="button"
                    data-testid="dj-leave-btn"
                    onClick={() => bridgeRef.current?.leaveDj()}
                    className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#2a2220] hover:bg-[#3a2d2a] border border-[#d89d8a]/35 text-xs text-[#f2d6cc] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    离开 DJ 台
                  </button>
                </>
              )}

              {djState.isPlaying && !selfIsDj && (
                <button
                  type="button"
                  data-testid="hands-up-btn"
                  data-active={hudSnapshot.isHandsUp ? 'true' : 'false'}
                  onClick={() => bridgeRef.current?.toggleHandsUp()}
                  className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${
                    hudSnapshot.isHandsUp
                      ? 'bg-[#ffe099] border-[#fff1c7] text-[#17120c] shadow-[0_0_20px_rgba(255,212,115,0.52)]'
                      : 'bg-gradient-to-r from-[#d9a44e] to-[#e9bf74] hover:from-[#e4b05b] hover:to-[#f2ca82] border-[#ffe2a3]/75 text-[#171410] shadow-[0_0_14px_rgba(233,191,116,0.32)]'
                  }`}
                >
                  <span>{hudSnapshot.isHandsUp ? '🙌 放下双手 [H]' : '🙌 双手举高 [H]'}</span>
                </button>
              )}

              {(hudSnapshot.scrubTargetName || hudSnapshot.isScrubbing) && !selfIsDj && (
                <button
                  type="button"
                  data-testid="scrub-btn"
                  data-active={hudSnapshot.isScrubbing ? 'true' : 'false'}
                  onClick={() => bridgeRef.current?.toggleScrubbing()}
                  className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${
                    hudSnapshot.isScrubbing
                      ? 'bg-[#fff0b5] border-[#fff6d6] text-[#1d160a] shadow-[0_0_18px_rgba(247,208,112,0.55)]'
                      : 'bg-[#f1c45a] hover:bg-[#f7d074] border-[#ffe39c] text-[#1a1409] shadow-[0_0_12px_rgba(241,196,90,0.34)]'
                  }`}
                >
                  <span>
                    {hudSnapshot.isScrubbing
                      ? `🧼 搓背中 ${Math.min(5, Math.ceil(hudSnapshot.scrubProgress * 5))}s · 停止 [G]`
                      : '🧼 帮旅人搓背 [G]'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => bridgeRef.current?.toggleCameraMode()}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1e232c] hover:bg-[#2a313e] text-xs text-[#ebe3d4] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#d9b882]" />
                <span>{hudSnapshot.firstPerson ? '第一人称 [V]' : '第三人称 [V]'}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-towel-btn"
                onClick={() => bridgeRef.current?.toggleTowel()}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap cursor-pointer ${
                  hudSnapshot.towelOnHead
                    ? 'bg-[#d9b882]/20 border border-[#d9b882]/50 text-[#f5e7cb]'
                    : 'bg-[#1e232c] hover:bg-[#2a313e] text-[#ebe3d4]'
                }`}
              >
                {hudSnapshot.towelOnHead ? '取下毛巾 [T]' : '头顶毛巾 [T]'}
              </button>

              {!selfIsDj && (
                <button
                  type="button"
                  data-testid="emote-toggle-btn"
                  data-active={showEmoteTray || Boolean(hudSnapshot.activeEmote) ? 'true' : 'false'}
                  onClick={() => setShowEmoteTray((v) => !v)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                    showEmoteTray || hudSnapshot.activeEmote
                      ? 'bg-[#c99e63]/25 border-[#d9b882]/60 text-[#f7e7c8]'
                      : 'bg-[#1e232c] hover:bg-[#2a313e] border-[#e7dfd2]/10 text-[#ebe3d4]'
                  }`}
                >
                  ✨ 动作 [1-4]
                </button>
              )}

              {hudSnapshot.isWading && (
                <button
                  type="button"
                  data-testid="splash-btn"
                  onClick={() => bridgeRef.current?.triggerSplash()}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#244359] hover:bg-[#2d5470] border border-[#89c4eb]/35 text-xs text-[#e4f4ff] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Droplets className="w-3.5 h-3.5 text-[#89c4eb]" />
                  <span>拨水花 [F]</span>
                </button>
              )}

              <span className="text-[11px] text-[#9b9387] px-1 hidden md:inline whitespace-nowrap">
                {selfIsDj
                  ? '山间电台打碟中'
                  : hudSnapshot.isScrubbing
                    ? '🧼 帮旅人搓背中'
                    : hudSnapshot.isHandsUp
                      ? '🙌 佛系蹦迪中'
                      : hudSnapshot.overlookMode
                        ? '高台俯瞰山景'
                        : hudSnapshot.soakRest
                          ? '靠池闭目泡汤'
                          : hudSnapshot.sitKind === 'bath_stool'
                            ? '木凳洗浴中'
                            : hudSnapshot.sitKind === 'tea_cushion'
                              ? '地炉品茗中'
                              : hudSnapshot.isWading
                                ? '涉水入浴中'
                                : hudSnapshot.isSitting
                                  ? '静坐休憩中'
                                  : '山院漫步'}
              </span>

              <form onSubmit={handleSubmitChat} className="flex items-center gap-1.5">
                <label htmlFor="ink-chat-input" className="sr-only">
                  发送水墨气泡消息
                </label>
                <input
                  id="ink-chat-input"
                  type="text"
                  maxLength={60}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="留下一句暖心小语..."
                  className="w-32 sm:w-52 rounded-lg bg-[#0d1014] border border-[#e7dfd2]/15 px-2.5 sm:px-3 py-1.5 text-xs text-[#f3efe6] placeholder:text-[#787268] focus:outline-none focus:border-[#d9b882]"
                />
                <button
                  type="submit"
                  aria-label="发送气泡"
                  className="p-2 rounded-lg bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          {/* Paper Lotus Water Lantern Wish Modal */}
          {showWishModal && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b0d12]/60 pointer-events-auto"
              onClick={() => setShowWishModal(false)}
            >
              <form
                data-testid="lantern-wish-modal"
                onSubmit={handleSubmitWish}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[380px] rounded-2xl bg-[#161920]/96 border border-[#d9b882]/40 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-temple text-lg tracking-[0.12em] text-[#f5e7cb]">
                    🪷 放水灯祈愿
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowWishModal(false)}
                    aria-label="关闭祈愿框"
                    className="p-1 rounded-lg text-[#a39a8c] hover:text-[#f5efe4] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[#b7ae9f] mb-3">
                  写下一句短愿，莲花纸灯将随温泉水波缓缓漂流，同池旅人皆可见此心意。
                </p>

                <input
                  data-testid="lantern-wish-input"
                  type="text"
                  maxLength={28}
                  value={wishText}
                  onChange={(e) => setWishText(e.target.value)}
                  placeholder="输入一句简短心愿（最多28字）…"
                  autoFocus
                  className="w-full rounded-lg bg-[#0d1014] border border-[#e7dfd2]/20 px-3 py-2 text-sm text-[#f3efe6] placeholder:text-[#787268] focus:outline-none focus:border-[#d9b882]"
                />

                <div className="flex flex-wrap gap-1.5 mt-3">
                  {LANTERN_WISH_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWishText(preset)}
                      className="px-2.5 py-1 rounded-lg bg-[#20252f] hover:bg-[#2a313e] border border-[#e7dfd2]/10 text-[11px] text-[#d5cbb9] transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => setShowWishModal(false)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#20252f] text-xs text-[#c7beb0] hover:text-[#f3efe6] cursor-pointer"
                  >
                    暂不放灯
                  </button>
                  <button
                    type="submit"
                    data-testid="lantern-submit-btn"
                    className="px-4 py-1.5 rounded-lg bg-[#c99e63] hover:bg-[#d8ae72] text-[#171410] text-xs font-semibold cursor-pointer"
                  >
                    放入水中
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Onsen Pilgrimage Hanko Stamp Book Modal */}
          {showStampBook && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b0d12]/65 pointer-events-auto"
              onClick={() => setShowStampBook(false)}
            >
              <section
                data-testid="stamp-book-modal"
                aria-label="暖泉巡礼御朱印簿"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[540px] max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl bg-[#161920]/96 border border-[#d9b882]/40 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="font-temple text-lg sm:text-xl tracking-[0.14em] text-[#f5e7cb]">
                      🏮 暖泉巡礼 · 御朱印簿
                    </h2>
                    <p className="mt-1 text-xs text-[#b7ae9f]">
                      山院慢行间，逐一集齐六枚小筑风雅朱印（已集齐{' '}
                      <span className="text-[#e7c485] font-semibold tabular-nums">
                        {unlockedStamps.length} / {ONSEN_STAMPS.length}
                      </span>
                      ）
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="stamp-book-close"
                    onClick={() => setShowStampBook(false)}
                    aria-label="关闭巡礼印章簿"
                    className="p-1.5 rounded-lg text-[#a39a8c] hover:text-[#f5efe4] hover:bg-[#222833] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ONSEN_STAMPS.map((stamp) => {
                    const earned = unlockedStamps.includes(stamp.id);
                    return (
                      <div
                        key={stamp.id}
                        data-testid={`stamp-card-${stamp.id}`}
                        data-earned={earned ? 'true' : 'false'}
                        className={`relative flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 border transition-colors ${
                          earned
                            ? 'bg-[#221d17]/90 border-[#d9b882]/45'
                            : 'bg-[#111419]/80 border-[#e7dfd2]/10 opacity-75'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-temple text-sm tracking-wider text-[#f5efe4]">
                              {stamp.title}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-[#b5ac9d]">
                            {stamp.subtitle}
                          </p>
                        </div>

                        <div
                          aria-label={earned ? `${stamp.title} 已盖印` : `${stamp.title} 未集齐`}
                          className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center font-temple text-base border-2 rotate-[-8deg] select-none ${
                            earned
                              ? 'border-[#d6453a] text-[#e85549] bg-[#d6453a]/12 shadow-[inset_0_0_8px_rgba(214,69,58,0.22)]'
                              : 'border-dashed border-[#6e685e]/50 text-[#6e685e]/60'
                          }`}
                        >
                          {earned ? stamp.sealChar : '未'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
