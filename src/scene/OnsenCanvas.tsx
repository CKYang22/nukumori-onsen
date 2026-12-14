import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  BathActionKind,
  ChatBubble,
  DjRadioState,
  EmoteKind,
  FloatingPropState,
  PlayerAppearance,
  PlayerState,
  Season,
  SitSpotKind,
  TimePreset,
  WaterLantern,
} from '../shared/protocol.ts';
import { ZEN_FORTUNES, resolveDjTrackMeta } from '../shared/protocol.ts';
import {
  BELL_TOWER_POS,
  BLUSH_STEAM_THRESHOLD,
  DJ_BOOTH_POS,
  DJ_DECK_BOUNDS,
  DJ_STAND_POSE,
  LANTERN_LAUNCH_POS,
  LANTERN_STACK_POS,
  OMIKUJI_POS,
  ONSEN_EGG_BASKET_POS,
  ONSEN_WATERFALL_SPLASH_POS,
  PLAYER_COLLISION_RADIUS,
  SCRUB_DURATION_SECONDS,
  SHOJI_PORTAL_Z,
  SITTING_SPOTS,
  SOAK_FULL_BLUSH_SECONDS,
  TEMPLE_ENGAWA_BOUNDS,
  TEMPLE_OVERLOOK_POS,
  TEMPLE_ROOM_BOUNDS,
  TEMPLE_SHOJI_POS,
  ALL_WIND_CHIME_POSITIONS,
  calculateWorldHour,
  computeChimeBreezeAttenuation,
  computePoolsideRestPose,
  computeScrubAlignmentPose,
  computeWaterfallAttenuation,
  createInitialFloatingProps,
  detectZoneLabel,
  findScrubCandidate,
  groundHeightAt,
  isPointInIndoorBathhouse,
  isPointInWater,
  resolveCollision,
  stepSoakThermalState,
  stepWaterLantern,
  updateFloatingProps,
  waterDepthAt,
} from '../world/onsenWorld.ts';
import { buildTempleArchitecture, type HeldPropState } from './templeArchitecture.ts';
import { createOnsenWaterSystem } from './waterShader.ts';
import { createSeasonalAtmosphere } from './seasonalSystem.ts';
import { createCharacterRig, type CharacterRig } from './characterModel.ts';
import { createBathParticlePool } from './particleEffects.ts';
import { syncOutlineFog } from './toonMaterials.ts';
import {
  computeCameraRelativeMove,
  computeResponsiveCameraFraming,
  computeWadingWakePositions,
  MAX_THIRD_PERSON_CAM_DIST,
  MIN_THIRD_PERSON_CAM_DIST,
  resolveOccludedCameraDistance,
} from '../world/controlsMath.ts';
import type { OnsenAudioEngine } from '../audio/onsenAudio.ts';
import type { ActionFxEvent } from '../network/onsenSocket.ts';

export interface SceneBridge {
  toggleTowel: () => void;
  toggleCameraMode: () => void;
  toggleHandsUp: () => void;
  toggleScrubbing: () => void;
  triggerEmote: (kind: EmoteKind) => void;
  interactNearby: () => void;
  leaveDj: () => void;
  triggerSplash: () => void;
  releaseLantern: (wish: string) => void;
  teleportTo: (x: number, z: number, yaw?: number) => void;
  captureSnapshotDataUrl: () => string | null;
  setJoystickInput: (x: number, y: number) => void;
  applySnapshotWorld: (props: FloatingPropState[], lanterns: WaterLantern[]) => void;
  applyRemotePropUpdate: (prop: FloatingPropState) => void;
  applyLanternAdded: (lantern: WaterLantern) => void;
  applyActionFx: (fx: ActionFxEvent) => void;
  applyChimeRung: (index: number, byPlayerId: string) => void;
}

export interface OnsenCanvasProps {
  entered: boolean;
  photoMode?: boolean;
  selfId: string | null;
  selfName: string;
  selfAppearance: PlayerAppearance;
  season: Season;
  timePreset: TimePreset;
  worldEpochMs: number;
  shojiOpen: boolean;
  templeShojiOpen: boolean;
  djState: DjRadioState;
  remotePlayers: Map<string, PlayerState>;
  activeBubbles: ChatBubble[];
  bellTriggerSeq: number;
  audioEngine: OnsenAudioEngine;
  onSelfMove: (state: {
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
  }) => void;
  onToggleShoji: () => void;
  onToggleTempleShoji: () => void;
  onEnterDj: () => void;
  onLeaveDj: () => void;
  onRingBell: () => void;
  onRingChime: (index: number) => void;
  onSendChat: (text: string, isZenQuote?: boolean) => void;
  onBathAction: (
    kind: BathActionKind,
    x: number,
    z: number,
    propId?: string,
    targetId?: string,
    emoteKind?: EmoteKind,
  ) => void;
  onPushProp: (prop: FloatingPropState) => void;
  onReleaseLantern: (wish: string, x?: number, z?: number) => void;
  onOpenWishModal: () => void;
  onHudSnapshot: (info: {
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
  }) => void;
  bridgeRef: React.MutableRefObject<SceneBridge | null>;
}

interface RemoteAvatarEntry {
  rig: CharacterRig;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  isWading: boolean;
  isSitting: boolean;
  sitKind?: SitSpotKind;
  soakRest: boolean;
  isTipsy: boolean;
  towelOnHead: boolean;
  isDj: boolean;
  isHandsUp: boolean;
  activeEmote: EmoteKind | null;
  scrubbingTargetId: string | null;
  scrubBubbleTimer: number;
  blushLevel: number;
  headSteamTimer: number;
  moving: boolean;
  lastTowel: boolean;
  wasWading: boolean;
  name: string;
  appearanceKey: string;
  rippleTimer: number;
  goldRippleTimer: number;
  wakeLeft: boolean;
}

const _projVec = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camRayOrigin = new THREE.Vector3();
const _camRayDir = new THREE.Vector3();
const _camRaycaster = new THREE.Raycaster();
const _overlookCamPos = new THREE.Vector3(1.8, 14.8, -25.6);
const _overlookCamLook = new THREE.Vector3(-0.4, 1.0, 0.5);

function shortestAngleDiff(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function OnsenCanvas(props: OnsenCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayLayerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const container = mountRef.current;
    const overlayLayer = overlayLayerRef.current;
    if (!container || !overlayLayer) return;
    const host: HTMLDivElement = container;
    const labelsHost: HTMLDivElement = overlayLayer;

    // 1. Detect software WebGL (SwiftShader/llvmpipe) for rendering-cost pacing only
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const initWidth = container.clientWidth || window.innerWidth;
    const initHeight = Math.max(1, container.clientHeight || window.innerHeight);
    const initAspect = initWidth / initHeight;
    const initFraming = computeResponsiveCameraFraming(5.4, initAspect, false);
    const camera = new THREE.PerspectiveCamera(
      initFraming.fov,
      initAspect,
      0.25,
      260,
    );
    if (propsRef.current.entered) {
      const initHoriz = Math.cos(0.22 + initFraming.pitchBoost) * initFraming.effectiveDist;
      const initVert = Math.sin(0.22 + initFraming.pitchBoost) * initFraming.effectiveDist;
      camera.position.set(0, Math.max(0.28, 0.3 + initFraming.lookHeightOffset + initVert), 30.0 + initHoriz);
      camera.lookAt(0, 0.3 + initFraming.lookHeightOffset, 30.0);
    } else {
      camera.position.set(8, 11.5, 41);
      camera.lookAt(0, 2.2, -12);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const arch = buildTempleArchitecture(scene, maxAniso, isSoftwareGl);
    const water = createOnsenWaterSystem(scene);
    const atmosphere = createSeasonalAtmosphere(scene, isSoftwareGl);
    const particles = createBathParticlePool(scene);
    let floatingProps = createInitialFloatingProps();
    let waterLanterns: WaterLantern[] = [];
    let selectedLanternId: string | null = null;
    const propPushThrottle = new Map<string, number>();
    const heldProps = new Map<string, HeldPropState>();
    const pendingPropDrops: Array<{ propId: string; dropAtSec: number; kind: 'yuzu' | 'tub' }> = [];
    const pendingAromaBursts: Array<{ atSec: number; x: number; y: number; z: number }> = [];

    // Subtle click-to-move destination marker ring
    const markerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.36, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe8d9b8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    markerRing.rotation.x = -Math.PI / 2;
    markerRing.visible = false;
    scene.add(markerRing);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
      const initW = container.clientWidth || window.innerWidth;
      const initH = container.clientHeight || window.innerHeight;
      const renderTarget = new THREE.WebGLRenderTarget(initW, initH, {
        type: THREE.HalfFloatType,
        samples: 2,
      });
      composer = new EffectComposer(renderer, renderTarget);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(initW / 2)), Math.max(1, Math.floor(initH / 2))),
        0.16,
        0.42,
        0.88,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Local Player State
    let selfRig: CharacterRig | null = null;
    let selfAppearanceKey = '';
    const selfPos = { x: 0, y: 0.3, z: 30.0, yaw: 0 };
    let selfIsWading = false;
    let selfWasWading = false;
    let selfIsSitting = false;
    let selfSitKind: SitSpotKind | undefined;
    let selfSoakRest = false;
    let selfIsTipsy = false;
    let selfTowelOnHead = false;
    let manualTowelOverride: boolean | null = null;
    let firstPerson = false;
    let overlookMode = false;
    let overlookBlend = 0;
    let camYaw = 0; // Looking North (-Z); 360-degree unclamped orbit
    let camPitch = 0.22;
    let camDist = 5.4;
    let smoothCamYaw = camYaw;
    let smoothCamPitch = camPitch + initFraming.pitchBoost;
    let smoothCamDist = initFraming.effectiveDist;
    let occludedCamDist = initFraming.effectiveDist;
    const _smoothLook = new THREE.Vector3(selfPos.x, selfPos.y + initFraming.lookHeightOffset, selfPos.z);
    let entryBlend = propsRef.current.entered ? 1 : 0; // Smooth descent from vista on manual enter, crisp framing on autostart
    let moveTarget: { x: number; z: number } | null = null;
    const joystickInput = { x: 0, y: 0 };
    let rippleStepTimer = 0;
    let selfWakeLeft = true;
    let netSyncTimer = 0;
    let hudEmitTimer = 0;
    let lastSplashAt = 0;
    let lastBellSeq = propsRef.current.bellTriggerSeq;
    let lastSignHash = '';
    let pendingTurnAction: { action: NearbyAction; targetYaw: number; remainingSec: number } | null = null;
    let sitSnapTarget: { x: number; y: number; z: number; yaw: number } | null = null;
    let selfIsDj = false;
    let selfIsHandsUp = false;
    let selfActiveEmote: EmoteKind | null = null;
    let selfEmoteTimer = 0;
    let selfGoldRippleTimer = 0;
    let djSnapTarget: { x: number; y: number; z: number; yaw: number } | null = null;
    let djNoteTimer = 0;
    let selfSoakSeconds = 0;
    let selfBlushLevel = 0;
    let selfHeadSteamTimer = 0;
    let warmBubbleEmittedThisSoak = false;
    let selfScrubbingTargetId: string | null = null;
    let selfScrubElapsed = 0;
    let selfScrubBubbleTimer = 0;
    let selfScrubSoundTimer = 0;
    let waterfallRippleTimer = 0;
    let elapsed = 0;

    // Remote Players & Projected DOM Label Nodes
    const remoteAvatars = new Map<string, RemoteAvatarEntry>();
    const domLabelNodes = new Map<string, HTMLDivElement>();

    function getOrCreateLabelNode(id: string): HTMLDivElement {
      let el = domLabelNodes.get(id);
      if (!el) {
        el = document.createElement('div');
        el.style.position = 'absolute';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.pointerEvents = 'none';
        el.style.willChange = 'transform';
        el.style.transform = 'translate(-50%, -100%)';
        labelsHost.appendChild(el);
        domLabelNodes.set(id, el);
      }
      return el;
    }

    function ensureSelfRig(): CharacterRig {
      const app = propsRef.current.selfAppearance;
      const key = `${app.gender}-${app.yukata}`;
      if (selfRig && selfAppearanceKey === key) return selfRig;
      if (selfRig) {
        scene.remove(selfRig.root);
      }
      selfAppearanceKey = key;
      selfRig = createCharacterRig(app, true, isSoftwareGl);
      selfRig.root.position.set(selfPos.x, selfPos.y, selfPos.z);
      scene.add(selfRig.root);
      return selfRig;
    }

    ensureSelfRig();

    // Sync initial spawn from server snapshot when received
    let appliedServerSpawn = false;

    // Input Handling (WASD / Arrows / T / V / E / F + Multi-Touch 360° Orbit & Pinch Zoom + Click Raycast)
    const keysPressed = new Set<string>();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const activePointers = new Map<number, { x: number; y: number }>();
    let primaryPointerId: number | null = null;
    let primaryButton = 0;
    let maxTouchesInGesture = 0;
    let lastPinchDist: number | null = null;
    let pointerDownPos = { x: 0, y: 0 };

    const emitSelfMove = (moving: boolean) => {
      propsRef.current.onSelfMove({
        x: selfPos.x,
        y: selfPos.y,
        z: selfPos.z,
        yaw: selfPos.yaw,
        isWading: selfIsWading,
        isSitting: selfIsSitting,
        sitKind: selfSitKind,
        soakRest: selfSoakRest,
        isTipsy: selfIsTipsy,
        towelOnHead: selfTowelOnHead,
        isDj: selfIsDj,
        isHandsUp: selfIsHandsUp,
        activeEmote: selfActiveEmote,
        scrubbingTargetId: selfScrubbingTargetId,
        blushLevel: Number(selfBlushLevel.toFixed(3)),
        moving,
      });
    };

    const getScrubCandidates = () => {
      const list: Array<{ id: string; name: string; x: number; y: number; z: number; yaw: number; isDj?: boolean }> = [];
      remoteAvatars.forEach((entry, id) => {
        list.push({
          id,
          name: entry.name,
          x: entry.curX,
          y: entry.curY,
          z: entry.curZ,
          yaw: entry.curYaw,
          isDj: entry.isDj,
        });
      });
      return list;
    };

    const stopScrubbing = (broadcastMove = true) => {
      if (!selfScrubbingTargetId) return;
      selfScrubbingTargetId = null;
      selfScrubElapsed = 0;
      selfScrubBubbleTimer = 0;
      selfScrubSoundTimer = 0;
      if (broadcastMove) {
        emitSelfMove(false);
      }
    };

    const toggleTowel = () => {
      const next = !selfTowelOnHead;
      selfTowelOnHead = next;
      manualTowelOverride = next;
      selfRig?.triggerTowelGesture();
      emitSelfMove(false);
    };

    const toggleCameraMode = () => {
      firstPerson = !firstPerson;
      if (firstPerson) overlookMode = false;
    };

    const emitHudSnapshot = (gameHourValue: number) => {
      const pCur = propsRef.current;
      const near = pCur.entered ? findNearbyAction() : null;
      const scrubMatch =
        pCur.entered && !selfIsDj
          ? findScrubCandidate(selfPos, getScrubCandidates(), pCur.selfId)
          : null;
      const activeTargetName = selfScrubbingTargetId
        ? remoteAvatars.get(selfScrubbingTargetId)?.name ?? null
        : scrubMatch?.targetName ?? null;
      pCur.onHudSnapshot({
        zoneLabel: detectZoneLabel(selfPos.x, selfPos.z),
        promptLabel: near ? near.label : null,
        isWading: selfIsWading,
        towelOnHead: selfTowelOnHead,
        firstPerson,
        isSitting: selfIsSitting,
        sitKind: selfSitKind,
        soakRest: selfSoakRest,
        isTipsy: selfIsTipsy,
        isDj: selfIsDj,
        isHandsUp: selfIsHandsUp,
        activeEmote: selfActiveEmote,
        isScrubbing: Boolean(selfScrubbingTargetId),
        scrubTargetName: activeTargetName,
        scrubProgress: selfScrubbingTargetId
          ? Math.min(1, selfScrubElapsed / SCRUB_DURATION_SECONDS)
          : 0,
        overlookMode,
        soakSeconds: selfSoakSeconds,
        blushLevel: selfBlushLevel,
        gameHour: gameHourValue,
      });
    };

    const toggleScrubbing = () => {
      if (!propsRef.current.entered || selfIsDj) return;
      if (selfScrubbingTargetId) {
        stopScrubbing(true);
        emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
        return;
      }
      const match = findScrubCandidate(selfPos, getScrubCandidates(), propsRef.current.selfId);
      if (!match) return;
      moveTarget = null;
      markerRing.visible = false;
      sitSnapTarget = null;
      selfIsSitting = false;
      selfSitKind = undefined;
      selfSoakRest = false;
      selfIsHandsUp = false;
      selfActiveEmote = null;
      selfEmoteTimer = 0;
      overlookMode = false;
      selfScrubbingTargetId = match.targetId;
      selfScrubElapsed = 0;
      selfScrubBubbleTimer = 0;
      selfScrubSoundTimer = 0;
      propsRef.current.audioEngine.initAndStart();
      propsRef.current.audioEngine.playScrubStroke();
      particles.emitSoapBubbles(match.midX, match.standY + 0.72, match.midZ);
      emitSelfMove(false);
      emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
    };

    const toggleHandsUp = () => {
      if (!propsRef.current.entered) return;
      if (selfIsDj) {
        selfIsHandsUp = false;
        return;
      }
      if (!selfIsHandsUp && !propsRef.current.djState.isPlaying) {
        return;
      }
      stopScrubbing(false);
      selfActiveEmote = null;
      selfEmoteTimer = 0;
      selfIsHandsUp = !selfIsHandsUp;
      if (selfIsHandsUp) {
        moveTarget = null;
        markerRing.visible = false;
        sitSnapTarget = null;
        selfIsSitting = false;
        selfSitKind = undefined;
        selfSoakRest = false;
        overlookMode = false;
        selfGoldRippleTimer = 0.46875;
        if (selfIsWading) {
          water.triggerRipple(selfPos.x, selfPos.z, 1.05, true);
        }
      }
      emitSelfMove(false);
      emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
    };

    const triggerEmote = (kind: EmoteKind) => {
      if (!propsRef.current.entered || selfIsDj) return;
      stopScrubbing(false);
      selfIsHandsUp = false;
      selfActiveEmote = kind;
      selfEmoteTimer = 2.4;
      propsRef.current.audioEngine.initAndStart();
      propsRef.current.audioEngine.playEmoteChime();
      if (kind === 'heart') {
        particles.emitYuzuAroma(selfPos.x, selfPos.y + 1.05, selfPos.z);
      }
      propsRef.current.onBathAction('emote', selfPos.x, selfPos.z, undefined, undefined, kind);
      emitSelfMove(false);
      emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
    };

    const exitDjMode = () => {
      if (!selfIsDj) return;
      selfIsDj = false;
      djSnapTarget = null;
      propsRef.current.onLeaveDj();
      emitSelfMove(false);
    };

    type NearbyAction =
      | { type: 'pour' | 'sake' | 'yuzu' | 'duck'; label?: string; propId: string }
      | { type: 'lantern_stack' | 'egg_basket' | 'shoji' | 'temple_shoji' | 'omikuji' | 'bell' | 'overlook' | 'dj_booth'; label?: string }
      | { type: 'wind_chime'; label?: string; chimeIndex: number }
      | { type: 'sit'; label?: string; spotIndex: number };

    const findNearbyAction = (): (NearbyAction & { label: string }) | null => {
      if (selfIsDj) {
        return { type: 'dj_booth', label: '离开 DJ 台 [E]' };
      }
      if (overlookMode) {
        return { type: 'overlook', label: '退出俯瞰 [E]' };
      }

      // 0. Prioritize closed bathhouse or teahouse Shoji doors when right in front of them
      if (
        !propsRef.current.shojiOpen &&
        Math.abs(selfPos.z - SHOJI_PORTAL_Z) < 1.65 &&
        Math.abs(selfPos.x) <= 4.4
      ) {
        return {
          type: 'shoji',
          label: '推开木格障子门 [E]',
        };
      }
      if (
        !propsRef.current.templeShojiOpen &&
        Math.abs(selfPos.z - TEMPLE_SHOJI_POS.z) < 1.65 &&
        selfPos.x >= -5.8 &&
        selfPos.x <= -0.2
      ) {
        return {
          type: 'temple_shoji',
          label: '推开禅堂障子门 [E]',
        };
      }

      // 1. Check nearby floating water props (sake tray, wooden bucket, yuzu, rubber duck)
      let bestProp: FloatingPropState | null = null;
      let bestDist = Infinity;
      for (const prop of floatingProps) {
        const d = Math.hypot(selfPos.x - prop.x, selfPos.z - prop.z);
        const reach = prop.kind === 'yuzu' ? 1.55 : prop.kind === 'duck' ? 1.85 : 1.75;
        if (d < reach && d < bestDist) {
          bestDist = d;
          bestProp = prop;
        }
      }
      if (bestProp && (selfIsWading || bestDist < 1.35)) {
        if (bestProp.kind === 'sake') {
          return { type: 'sake', label: '小酌一口 [E]', propId: bestProp.id };
        }
        if (bestProp.kind === 'tub') {
          return { type: 'pour', label: '舀水淋肩 [E]', propId: bestProp.id };
        }
        if (bestProp.kind === 'yuzu') {
          return { type: 'yuzu', label: '捧起闻香 [E]', propId: bestProp.id };
        }
        if (bestProp.kind === 'duck') {
          return { type: 'duck', label: '🐥 轻拍小黄鸭 [E]', propId: bestProp.id };
        }
      }

      // 2. Steaming Bamboo Onsen Egg Basket in outdoor pool corner
      if (Math.hypot(selfPos.x - ONSEN_EGG_BASKET_POS.x, selfPos.z - ONSEN_EGG_BASKET_POS.z) < 2.2) {
        return { type: 'egg_basket', label: '🥚 品尝温泉蛋 [E]' };
      }

      // 3. Hinoki Vinyl DJ Booth on Lakeside Viewing Deck
      if (Math.hypot(selfPos.x - DJ_BOOTH_POS.x, selfPos.z - DJ_BOOTH_POS.z) < 2.65) {
        const occ = propsRef.current.djState.occupiedById;
        if (occ && occ !== propsRef.current.selfId) {
          return { type: 'dj_booth', label: '当前正在放歌中' };
        }
        return { type: 'dj_booth', label: '上台放歌 [E]' };
      }

      // 4. Paper lotus lantern stack beside east pool steps
      if (Math.hypot(selfPos.x - LANTERN_STACK_POS.x, selfPos.z - LANTERN_STACK_POS.z) < 2.75) {
        return { type: 'lantern_stack', label: '放水灯祈愿 [E]' };
      }

      // 3. Nearest sitting spot (corridor cushions, pool rocks, pool ledges, teahouse hearth cushions)
      let bestSpotIdx = -1;
      let bestSpotDist = Infinity;
      for (let i = 0; i < SITTING_SPOTS.length; i++) {
        const s = SITTING_SPOTS[i];
        const maxDist =
          s.kind === 'rock'
            ? 2.45
            : s.kind === 'ledge'
              ? 2.15
              : s.kind === 'tea_cushion'
                ? 1.45
                : s.kind === 'bath_stool'
                  ? 1.55
                  : 1.95;
        const d = Math.hypot(selfPos.x - s.x, selfPos.z - s.z);
        if (d < maxDist && d < bestSpotDist) {
          bestSpotDist = d;
          bestSpotIdx = i;
        }
      }
      let closestChimeIdx = -1;
      let closestChimeDist = 2.45;
      for (let i = 0; i < ALL_WIND_CHIME_POSITIONS.length; i++) {
        const cp = ALL_WIND_CHIME_POSITIONS[i];
        const dist = Math.hypot(selfPos.x - cp.x, selfPos.z - cp.z);
        if (dist < closestChimeDist) {
          closestChimeDist = dist;
          closestChimeIdx = i;
        }
      }
      if (!selfIsSitting && closestChimeIdx >= 0 && closestChimeDist < 1.25 && closestChimeDist + 0.25 < bestSpotDist) {
        return { type: 'wind_chime', label: '轻拂风铃 [E]', chimeIndex: closestChimeIdx };
      }

      if (bestSpotIdx >= 0) {
        const spot = SITTING_SPOTS[bestSpotIdx];
        return {
          type: 'sit',
          label: selfIsSitting
            ? '起身漫步 [E]'
            : spot.kind === 'tea_cushion'
              ? '盘腿静坐 / 喝热茶 [E]'
              : spot.kind === 'bath_stool'
                ? '坐上矮木凳洗浴 [E]'
                : spot.kind === 'cushion'
                  ? '坐上红坐垫休憩 [E]'
                  : '靠坐泡汤 [E]',
          spotIndex: bestSpotIdx,
        };
      }

      // 4. Mountaintop Teahouse scenic overlook, wind chimes & sliding Shoji doors
      if (Math.hypot(selfPos.x - TEMPLE_OVERLOOK_POS.x, selfPos.z - TEMPLE_OVERLOOK_POS.z) < 2.05) {
        return { type: 'overlook', label: '俯瞰山景 [E]' };
      }
      if (closestChimeIdx >= 0) {
        return { type: 'wind_chime', label: '轻拂风铃 [E]', chimeIndex: closestChimeIdx };
      }
      if (Math.hypot(selfPos.x - TEMPLE_SHOJI_POS.x, selfPos.z - TEMPLE_SHOJI_POS.z) < 2.45) {
        return {
          type: 'temple_shoji',
          label: propsRef.current.templeShojiOpen ? '关闭禅堂障子门 [E]' : '推开禅堂障子门 [E]',
        };
      }

      // 5. Temple landmarks (Bathhouse Shoji doors, Omikuji, Bell Tower)
      if (Math.hypot(selfPos.x - 0, selfPos.z - SHOJI_PORTAL_Z) < 3.9) {
        return {
          type: 'shoji',
          label: propsRef.current.shojiOpen ? '关闭木格障子门 [E]' : '推开木格障子门 [E]',
        };
      }
      if (Math.hypot(selfPos.x - OMIKUJI_POS.x, selfPos.z - OMIKUJI_POS.z) < 2.8) {
        return { type: 'omikuji', label: '摇一签禅语 [E]' };
      }
      if (Math.hypot(selfPos.x - BELL_TOWER_POS.x, selfPos.z - BELL_TOWER_POS.z) < 4.2) {
        return { type: 'bell', label: '鸣响山寺梵钟 [E]' };
      }
      return null;
    };

    const triggerSplash = () => {
      if (!propsRef.current.entered) return;
      if (!selfIsWading && waterDepthAt(selfPos.x, selfPos.z) <= 0.2) return;
      const nowPerf = performance.now();
      if (nowPerf - lastSplashAt < 550) return;
      lastSplashAt = nowPerf;

      const dirX = -Math.sin(selfPos.yaw);
      const dirZ = -Math.cos(selfPos.yaw);
      selfRig?.triggerBathGesture('splash');
      propsRef.current.audioEngine.playWaterSplash();
      particles.emitSplashBurst(selfPos.x, 0.02, selfPos.z, dirX, dirZ);
      water.triggerRipple(selfPos.x + dirX * 0.45, selfPos.z + dirZ * 0.45, 1.35);
      propsRef.current.onBathAction('splash', selfPos.x, selfPos.z);
    };

    const performResolvedAction = (action: NearbyAction) => {
      if (action.type === 'pour') {
        heldProps.set(action.propId, { kind: 'tub', untilSec: elapsed + 1.35 });
        selfRig?.triggerBathGesture('pour');
        propsRef.current.audioEngine.playWaterPour();
        const rightShoulderX = selfPos.x + Math.cos(selfPos.yaw) * 0.16;
        const rightShoulderZ = selfPos.z - Math.sin(selfPos.yaw) * 0.16;
        particles.emitSteamBurst(rightShoulderX, Math.max(0.2, selfPos.y + 0.76), rightShoulderZ);
        pendingPropDrops.push({ propId: action.propId, dropAtSec: elapsed + 1.30, kind: 'tub' });
        propsRef.current.onBathAction('pour', selfPos.x, selfPos.z, action.propId);
      } else if (action.type === 'sake') {
        heldProps.set(action.propId, { kind: 'sake', untilSec: elapsed + 1.25 });
        selfIsTipsy = true;
        selfBlushLevel = Math.min(1, selfBlushLevel + (selfIsWading ? 0.32 : 0.22));
        selfRig?.triggerBathGesture('sake');
        propsRef.current.audioEngine.playSakeSip();
        propsRef.current.onBathAction('sake', selfPos.x, selfPos.z, action.propId);
        emitSelfMove(false);
        emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
      } else if (action.type === 'yuzu') {
        heldProps.set(action.propId, { kind: 'yuzu', untilSec: elapsed + 1.45 });
        selfRig?.triggerBathGesture('yuzu');
        propsRef.current.audioEngine.playYuzuSniff();
        const aromaX = selfPos.x - Math.sin(selfPos.yaw) * 0.28;
        const aromaY = Math.max(0.24, selfPos.y + 0.88);
        const aromaZ = selfPos.z - Math.cos(selfPos.yaw) * 0.28;
        particles.emitYuzuAroma(aromaX, aromaY, aromaZ);
        pendingAromaBursts.push({ atSec: elapsed + 0.34, x: aromaX, y: aromaY, z: aromaZ });
        pendingPropDrops.push({ propId: action.propId, dropAtSec: elapsed + 1.38, kind: 'yuzu' });
        propsRef.current.onBathAction('yuzu', selfPos.x, selfPos.z, action.propId);
      } else if (action.type === 'egg_basket') {
        selfActiveEmote = null;
        selfEmoteTimer = 0;
        selfRig?.triggerBathGesture('egg');
        propsRef.current.audioEngine.playEggTapAndEat();
        const steamX = selfPos.x - Math.sin(selfPos.yaw) * 0.28;
        const steamZ = selfPos.z - Math.cos(selfPos.yaw) * 0.28;
        particles.emitSteamBurst(steamX, Math.max(0.22, selfPos.y + 0.85), steamZ);
        selfBlushLevel = Math.min(1, selfBlushLevel + 0.12);
        propsRef.current.onBathAction('egg', selfPos.x, selfPos.z);
        emitSelfMove(false);
        emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
      } else if (action.type === 'duck') {
        arch.triggerDuckHop(action.propId);
        propsRef.current.audioEngine.playDuckSqueak();
        const targetDuck = floatingProps.find((fp) => fp.id === action.propId);
        if (targetDuck) {
          water.triggerRipple(targetDuck.x, targetDuck.z, 0.92);
          particles.emitYuzuAroma(targetDuck.x, 0.22, targetDuck.z);
        }
        propsRef.current.onBathAction(
          'duck',
          targetDuck?.x ?? selfPos.x,
          targetDuck?.z ?? selfPos.z,
          action.propId,
        );
      } else if (action.type === 'dj_booth') {
        if (selfIsDj) {
          exitDjMode();
        } else {
          const occ = propsRef.current.djState.occupiedById;
          if (occ && occ !== propsRef.current.selfId) {
            return;
          }
          stopScrubbing(false);
          selfIsDj = true;
          selfIsHandsUp = false;
          selfActiveEmote = null;
          selfEmoteTimer = 0;
          selfIsSitting = false;
          selfSitKind = undefined;
          selfSoakRest = false;
          selfIsWading = false;
          overlookMode = false;
          moveTarget = null;
          sitSnapTarget = null;
          markerRing.visible = false;
          djSnapTarget = { ...DJ_STAND_POSE };
          propsRef.current.audioEngine.initAndStart();
          propsRef.current.onEnterDj();
          propsRef.current.onSelfMove({
            x: DJ_STAND_POSE.x,
            y: DJ_STAND_POSE.y,
            z: DJ_STAND_POSE.z,
            yaw: DJ_STAND_POSE.yaw,
            isWading: false,
            isSitting: false,
            sitKind: undefined,
            soakRest: false,
            isTipsy: selfIsTipsy,
            towelOnHead: selfTowelOnHead,
            isDj: true,
            isHandsUp: false,
            activeEmote: null,
            scrubbingTargetId: null,
            blushLevel: Number(selfBlushLevel.toFixed(3)),
            moving: false,
          });
        }
      } else if (action.type === 'lantern_stack') {
        propsRef.current.onOpenWishModal();
      } else if (action.type === 'shoji') {
        propsRef.current.audioEngine.playShojiSlide();
        propsRef.current.onToggleShoji();
      } else if (action.type === 'temple_shoji') {
        propsRef.current.audioEngine.playShojiSlide();
        propsRef.current.onToggleTempleShoji();
      } else if (action.type === 'wind_chime') {
        arch.triggerWindChime(action.chimeIndex);
        propsRef.current.audioEngine.playWindChime(action.chimeIndex, 1.0);
        propsRef.current.onRingChime(action.chimeIndex);
      } else if (action.type === 'overlook') {
        overlookMode = !overlookMode;
        if (overlookMode) {
          firstPerson = false;
          moveTarget = null;
          markerRing.visible = false;
        }
      } else if (action.type === 'omikuji') {
        arch.triggerOmikujiShake();
        propsRef.current.audioEngine.playOmikujiRattle();
        const quote = ZEN_FORTUNES[Math.floor(Math.random() * ZEN_FORTUNES.length)];
        propsRef.current.onSendChat(quote, true);
      } else if (action.type === 'bell') {
        arch.triggerBellSwing();
        atmosphere.triggerPetalBurst();
        propsRef.current.audioEngine.playTempleBell();
        propsRef.current.onRingBell();
      } else if (action.type === 'sit') {
        exitDjMode();
        stopScrubbing(false);
        selfIsHandsUp = false;
        selfActiveEmote = null;
        selfEmoteTimer = 0;
        if (selfIsSitting) {
          selfIsSitting = false;
          selfSitKind = undefined;
          selfSoakRest = false;
          sitSnapTarget = null;
        } else {
          const spot = SITTING_SPOTS[action.spotIndex];
          const pose = computePoolsideRestPose(spot);
          sitSnapTarget = { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw };
          selfIsSitting = true;
          selfSitKind = spot.kind;
          selfSoakRest = pose.soakRest;
          selfIsWading = pose.soakRest;
          if (selfSoakRest) {
            water.triggerRipple(pose.x, pose.z, 0.85);
          } else if (manualTowelOverride === null) {
            selfTowelOnHead = false;
          }
          if (spot.kind === 'tea_cushion') {
            propsRef.current.audioEngine.playTeaSip();
            propsRef.current.onBathAction('tea', pose.x, pose.z);
          }
          moveTarget = null;
          markerRing.visible = false;
        }
      }
    };

    const executeAction = (action: NearbyAction) => {
      if (action.type === 'pour' || action.type === 'sake' || action.type === 'yuzu' || action.type === 'duck') {
        const targetProp = floatingProps.find((fp) => fp.id === action.propId);
        if (targetProp) {
          const dx = targetProp.x - selfPos.x;
          const dz = targetProp.z - selfPos.z;
          if (Math.hypot(dx, dz) > 0.02) {
            const targetYaw = Math.atan2(-dx, -dz);
            moveTarget = null;
            markerRing.visible = false;
            if (Math.abs(shortestAngleDiff(selfPos.yaw, targetYaw)) > 0.14) {
              pendingTurnAction = { action, targetYaw, remainingSec: 0.16 };
              return;
            }
            selfPos.yaw = targetYaw;
          }
        }
      } else if (action.type === 'egg_basket') {
        const dx = ONSEN_EGG_BASKET_POS.x - selfPos.x;
        const dz = ONSEN_EGG_BASKET_POS.z - selfPos.z;
        if (Math.hypot(dx, dz) > 0.02) {
          const targetYaw = Math.atan2(-dx, -dz);
          moveTarget = null;
          markerRing.visible = false;
          if (Math.abs(shortestAngleDiff(selfPos.yaw, targetYaw)) > 0.14) {
            pendingTurnAction = { action, targetYaw, remainingSec: 0.16 };
            return;
          }
          selfPos.yaw = targetYaw;
        }
      }
      performResolvedAction(action);
    };

    const teleportPlayerTo = (x: number, z: number, yaw = 0, alignCamera = false) => {
      appliedServerSpawn = true;
      entryBlend = 1.0;
      exitDjMode();
      stopScrubbing(false);
      selfIsHandsUp = false;
      selfActiveEmote = null;
      selfEmoteTimer = 0;
      pendingTurnAction = null;
      const safe = resolveCollision(
        x,
        z,
        PLAYER_COLLISION_RADIUS,
        propsRef.current.shojiOpen,
        propsRef.current.templeShojiOpen,
      );
      selfPos.x = safe.x;
      selfPos.z = safe.z;
      selfPos.y = groundHeightAt(safe.x, safe.z);
      selfPos.yaw = yaw;
      selfIsWading = waterDepthAt(safe.x, safe.z) > 0.2;
      selfWasWading = selfIsWading;
      if (manualTowelOverride === null) {
        selfTowelOnHead = selfIsWading;
      }
      selfIsSitting = false;
      selfSitKind = undefined;
      selfSoakRest = false;
      sitSnapTarget = null;
      moveTarget = null;
      markerRing.visible = false;
      overlookMode = false;
      _smoothLook.set(selfPos.x, selfPos.y + 0.94, selfPos.z);
      if (alignCamera) {
        firstPerson = false;
        camYaw = yaw;
        smoothCamYaw = yaw;
        camPitch = 0.24;
        smoothCamPitch = 0.24;
      }
      if (selfIsWading) {
        water.triggerRipple(selfPos.x, selfPos.z, 0.95);
      }
      emitSelfMove(false);
      emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
    };

    const captureSnapshotDataUrl = (): string | null => {
      try {
        if (composer) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
        return renderer.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    propsRef.current.bridgeRef.current = {
      toggleTowel,
      toggleCameraMode,
      toggleHandsUp,
      toggleScrubbing,
      triggerEmote,
      interactNearby: () => {
        const near = findNearbyAction();
        if (near) executeAction(near);
      },
      leaveDj: exitDjMode,
      triggerSplash,
      releaseLantern: (wish: string) => {
        const dirX = -Math.sin(selfPos.yaw);
        const dirZ = -Math.cos(selfPos.yaw);
        const nearX = selfPos.x + dirX * 0.85;
        const nearZ = selfPos.z + dirZ * 0.85;
        const launch = isPointInWater(nearX, nearZ)
          ? { x: nearX, z: nearZ }
          : LANTERN_LAUNCH_POS;
        propsRef.current.audioEngine.playLanternRelease();
        water.triggerRipple(launch.x, launch.z, 1.0);
        propsRef.current.onReleaseLantern(wish, launch.x, launch.z);
      },
      teleportTo: (x: number, z: number, yaw = 0) => {
        teleportPlayerTo(x, z, yaw, true);
      },
      captureSnapshotDataUrl,
      setJoystickInput: (x: number, y: number) => {
        joystickInput.x = x;
        joystickInput.y = y;
        if (Math.hypot(x, y) > 0.05) {
          let changed = false;
          if (selfIsHandsUp) {
            selfIsHandsUp = false;
            changed = true;
          }
          if (selfScrubbingTargetId) {
            stopScrubbing(false);
            changed = true;
          }
          if (changed) {
            emitSelfMove(true);
            emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
          }
        }
      },
      applySnapshotWorld: (propsList: FloatingPropState[], lanternsList: WaterLantern[]) => {
        if (propsList.length > 0) {
          floatingProps = propsList.map((p) => ({ ...p }));
        }
        waterLanterns = lanternsList.map((l) => ({ ...l }));
      },
      applyRemotePropUpdate: (prop: FloatingPropState) => {
        const existing = floatingProps.find((p) => p.id === prop.id);
        if (existing) {
          existing.x = prop.x;
          existing.z = prop.z;
          existing.vx = prop.vx;
          existing.vz = prop.vz;
          existing.rotation = prop.rotation;
        }
      },
      applyLanternAdded: (lantern: WaterLantern) => {
        if (!waterLanterns.some((l) => l.id === lantern.id)) {
          waterLanterns.push({ ...lantern });
          selectedLanternId = lantern.id;
          water.triggerRipple(lantern.x, lantern.z, 0.95);
        }
      },
      applyActionFx: (fx: ActionFxEvent) => {
        const pCur = propsRef.current;
        if (fx.kind === 'scrub_complete') {
          if (fx.targetId && fx.targetId === pCur.selfId) {
            selfIsTipsy = false;
            selfBlushLevel = Math.max(0, selfBlushLevel - 0.45);
            selfSoakSeconds = Math.max(0, selfSoakSeconds - 0.45 * SOAK_FULL_BLUSH_SECONDS);
            pCur.audioEngine.playScrubComplete();
            particles.emitSoapBubbles(selfPos.x, selfPos.y + 0.78, selfPos.z);
            emitSelfMove(false);
          } else if (fx.targetId) {
            const targetEntry = remoteAvatars.get(fx.targetId);
            if (targetEntry) {
              targetEntry.isTipsy = false;
              targetEntry.blushLevel = Math.max(0, targetEntry.blushLevel - 0.45);
            }
            particles.emitSoapBubbles(fx.x, (targetEntry?.curY ?? selfPos.y) + 0.78, fx.z);
          }
          return;
        }
        if (fx.playerId === pCur.selfId) return;
        const entry = remoteAvatars.get(fx.playerId);
        if (fx.kind === 'pour' || fx.kind === 'sake' || fx.kind === 'yuzu' || fx.kind === 'splash' || fx.kind === 'egg') {
          entry?.rig.triggerBathGesture(fx.kind);
        }
        if (fx.propId) {
          if (fx.kind === 'pour') {
            heldProps.set(fx.propId, { kind: 'tub', untilSec: elapsed + 1.35 });
          } else if (fx.kind === 'sake') {
            heldProps.set(fx.propId, { kind: 'sake', untilSec: elapsed + 1.25 });
          } else if (fx.kind === 'yuzu') {
            heldProps.set(fx.propId, { kind: 'yuzu', untilSec: elapsed + 1.45 });
          }
        }
        if (fx.kind === 'pour') {
          const rYaw = entry?.curYaw ?? 0;
          particles.emitSteamBurst(
            fx.x + Math.cos(rYaw) * 0.16,
            (entry?.curY ?? -0.66) + 0.76,
            fx.z - Math.sin(rYaw) * 0.16,
          );
        } else if (fx.kind === 'sake') {
          if (entry) {
            entry.isTipsy = true;
            entry.blushLevel = Math.min(1, entry.blushLevel + 0.28);
          }
        } else if (fx.kind === 'yuzu') {
          const rYaw = entry?.curYaw ?? 0;
          particles.emitYuzuAroma(
            fx.x - Math.sin(rYaw) * 0.26,
            (entry?.curY ?? -0.66) + 0.88,
            fx.z - Math.cos(rYaw) * 0.26,
          );
        } else if (fx.kind === 'egg') {
          const rYaw = entry?.curYaw ?? 0;
          particles.emitSteamBurst(
            fx.x - Math.sin(rYaw) * 0.26,
            (entry?.curY ?? -0.66) + 0.85,
            fx.z - Math.cos(rYaw) * 0.26,
          );
        } else if (fx.kind === 'duck') {
          if (fx.propId) arch.triggerDuckHop(fx.propId);
          water.triggerRipple(fx.x, fx.z, 0.9);
          particles.emitYuzuAroma(fx.x, 0.22, fx.z);
          if (Math.hypot(selfPos.x - fx.x, selfPos.z - fx.z) < 10) {
            pCur.audioEngine.playDuckSqueak();
          }
        } else if (fx.kind === 'emote') {
          if (fx.emoteKind === 'heart') {
            particles.emitYuzuAroma(fx.x, (entry?.curY ?? 0.2) + 1.05, fx.z);
          }
        } else if (fx.kind === 'splash') {
          const yaw = entry?.curYaw ?? 0;
          const dx = -Math.sin(yaw);
          const dz = -Math.cos(yaw);
          particles.emitSplashBurst(fx.x, 0.02, fx.z, dx, dz);
          water.triggerRipple(fx.x + dx * 0.45, fx.z + dz * 0.45, 1.3);
          const hitMe = Boolean(pCur.selfId && fx.splashedIds?.includes(pCur.selfId));
          if (hitMe || Math.hypot(selfPos.x - fx.x, selfPos.z - fx.z) < 8) {
            pCur.audioEngine.playWaterSplash();
          }
        }
      },
      applyChimeRung: (index: number, byPlayerId: string) => {
        if (byPlayerId === propsRef.current.selfId) return;
        arch.triggerWindChime(index);
        const cp = ALL_WIND_CHIME_POSITIONS[index] ?? ALL_WIND_CHIME_POSITIONS[0];
        const atten = computeChimeBreezeAttenuation(selfPos, cp, 20);
        if (atten > 0) {
          propsRef.current.audioEngine.playWindChime(index, atten);
        }
      },
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!propsRef.current.entered) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const code = e.code;
      keysPressed.add(code);
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        let changed = false;
        if (selfIsHandsUp) {
          selfIsHandsUp = false;
          changed = true;
        }
        if (selfScrubbingTargetId) {
          stopScrubbing(false);
          changed = true;
        }
        if (changed) {
          emitSelfMove(true);
          emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
        }
      }
      if (code === 'KeyT' && !e.repeat) {
        toggleTowel();
      } else if (code === 'KeyV' && !e.repeat) {
        toggleCameraMode();
      } else if (code === 'KeyE' && !e.repeat) {
        const near = findNearbyAction();
        if (near) executeAction(near);
      } else if (code === 'KeyF' && !e.repeat) {
        triggerSplash();
      } else if (code === 'KeyG' && !e.repeat) {
        toggleScrubbing();
      } else if (code === 'Escape' && !e.repeat && overlookMode) {
        overlookMode = false;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
    };

    const onBlur = () => {
      keysPressed.clear();
      joystickInput.x = 0;
      joystickInput.y = 0;
      activePointers.clear();
      primaryPointerId = null;
      lastPinchDist = null;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const computePinchDistance = (): number | null => {
      if (activePointers.size < 2) return null;
      const iter = activePointers.values();
      const p0 = iter.next().value;
      const p1 = iter.next().value;
      if (!p0 || !p1) return null;
      return Math.hypot(p1.x - p0.x, p1.y - p0.y);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!propsRef.current.entered) return;
      if (e.target !== renderer.domElement) return;
      propsRef.current.audioEngine.initAndStart();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 1) {
        primaryPointerId = e.pointerId;
        primaryButton = e.button;
        pointerDownPos = { x: e.clientX, y: e.clientY };
        maxTouchesInGesture = 1;
        lastPinchDist = null;
      } else {
        maxTouchesInGesture = Math.max(maxTouchesInGesture, activePointers.size);
        lastPinchDist = computePinchDistance();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!propsRef.current.entered) return;
      const prev = activePointers.get(e.pointerId);
      if (!prev) return;

      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (activePointers.size === 1) {
        // Free 360-degree yaw & smooth pitch around the character
        camYaw -= dx * 0.0062;
        camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0048, -0.35, 1.22);
      } else if (activePointers.size >= 2) {
        const pinchDist = computePinchDistance();
        if (pinchDist !== null && lastPinchDist !== null) {
          const delta = pinchDist - lastPinchDist;
          camDist = THREE.MathUtils.clamp(
            camDist - delta * 0.024,
            MIN_THIRD_PERSON_CAM_DIST,
            MAX_THIRD_PERSON_CAM_DIST,
          );
        }
        lastPinchDist = pinchDist;
      }
    };

    const handlePointerFinish = (e: PointerEvent, allowTapClick: boolean) => {
      const hadPointer = activePointers.delete(e.pointerId);
      if (!hadPointer) return;

      if (activePointers.size < 2) {
        lastPinchDist = null;
      }

      const wasSinglePrimaryTap =
        allowTapClick &&
        propsRef.current.entered &&
        e.pointerId === primaryPointerId &&
        primaryButton === 0 &&
        maxTouchesInGesture === 1;

      if (e.pointerId === primaryPointerId) {
        primaryPointerId = null;
      }

      if (!wasSinglePrimaryTap) return;
      const movedDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);

      // Short tap / left-click => raycast interactive props or click-to-move on ground/water
      if (movedDist < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        // 1. Check character towel click
        if (selfRig) {
          const towelHits = raycaster.intersectObjects(selfRig.towelHitboxes, false);
          if (towelHits.length > 0) {
            toggleTowel();
            return;
          }
        }

        // 2. Check world interactive targets (DJ Booth, Lantern Stack, Egg Basket, Floating Lanterns, Shoji, Teahouse Shoji, Wind Chimes, Overlook, Omikuji, Bell, Sitting Spots)
        const interactTargets = [
          arch.targets.djBoothHitbox,
          arch.targets.lanternStackHitbox,
          arch.targets.eggBasketHitbox,
          ...arch.targets.lanternHitboxes,
          ...arch.targets.shojiHitboxes,
          ...arch.targets.templeShojiHitboxes,
          ...arch.targets.windChimeHitboxes,
          arch.targets.overlookHitbox,
          arch.targets.omikujiHitbox,
          arch.targets.bellHitbox,
          ...arch.targets.sittingHitboxes,
        ];
        const propHits = raycaster.intersectObjects(interactTargets, false);
        if (propHits.length > 0) {
          const hit = propHits[0].object;
          const t = hit.userData?.interactType as string | undefined;
          if (t === 'dj_booth') {
            if (Math.hypot(selfPos.x - DJ_BOOTH_POS.x, selfPos.z - DJ_BOOTH_POS.z) < 4.5) {
              executeAction({ type: 'dj_booth' });
            } else {
              moveTarget = { x: DJ_STAND_POSE.x, z: DJ_STAND_POSE.z };
              exitDjMode();
              selfIsHandsUp = false;
              sitSnapTarget = null;
              selfIsSitting = false;
              selfSitKind = undefined;
              selfSoakRest = false;
              overlookMode = false;
            }
            return;
          }
          if (t === 'lantern_stack') {
            executeAction({ type: 'lantern_stack' });
            return;
          }
          if (t === 'onsen_egg') {
            if (Math.hypot(selfPos.x - ONSEN_EGG_BASKET_POS.x, selfPos.z - ONSEN_EGG_BASKET_POS.z) < 2.6) {
              executeAction({ type: 'egg_basket' });
            } else {
              moveTarget = { x: ONSEN_EGG_BASKET_POS.x + 1.0, z: ONSEN_EGG_BASKET_POS.z };
              exitDjMode();
              selfIsHandsUp = false;
              sitSnapTarget = null;
              selfIsSitting = false;
              selfSitKind = undefined;
              selfSoakRest = false;
              overlookMode = false;
            }
            return;
          }
          if (t === 'lantern') {
            selectedLanternId = String(hit.userData.lanternId || '');
            return;
          }
          if (t === 'shoji') {
            executeAction({ type: 'shoji' });
            return;
          }
          if (t === 'temple_shoji') {
            executeAction({ type: 'temple_shoji' });
            return;
          }
          if (t === 'wind_chime') {
            const chimeIndex = Number(hit.userData.chimeIndex ?? 0);
            executeAction({ type: 'wind_chime', chimeIndex });
            return;
          }
          if (t === 'overlook') {
            executeAction({ type: 'overlook' });
            return;
          }
          if (t === 'omikuji') {
            executeAction({ type: 'omikuji' });
            return;
          }
          if (t === 'bell') {
            executeAction({ type: 'bell' });
            return;
          }
          if (t === 'sit') {
            const idx = SITTING_SPOTS.findIndex((s) => s.id === hit.userData.spotId);
            if (idx >= 0) {
              executeAction({ type: 'sit', spotIndex: idx });
              return;
            }
          }
        }

        // 3. Otherwise raycast walkable ground/water for click-to-move
        const groundHits = raycaster.intersectObjects([...arch.targets.walkableMeshes, water.mesh], false);
        if (groundHits.length > 0) {
          const pt = groundHits[0].point;
          const resolvedDest = resolveCollision(
            THREE.MathUtils.clamp(pt.x, -38, 38),
            THREE.MathUtils.clamp(pt.z, -45, 46),
            PLAYER_COLLISION_RADIUS,
            propsRef.current.shojiOpen,
            propsRef.current.templeShojiOpen,
          );
          moveTarget = {
            x: resolvedDest.x,
            z: resolvedDest.z,
          };
          exitDjMode();
          stopScrubbing(false);
          selfIsHandsUp = false;
          sitSnapTarget = null;
          selfIsSitting = false;
          selfSitKind = undefined;
          selfSoakRest = false;
          overlookMode = false;
          markerRing.position.set(moveTarget.x, Math.max(0.03, groundHeightAt(moveTarget.x, moveTarget.z) + 0.03), moveTarget.z);
          markerRing.visible = true;
          if (isPointInWater(moveTarget.x, moveTarget.z)) {
            water.triggerRipple(moveTarget.x, moveTarget.z, 0.75);
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => handlePointerFinish(e, true);
    const onPointerCancel = (e: PointerEvent) => handlePointerFinish(e, false);

    const onWheel = (e: WheelEvent) => {
      if (!propsRef.current.entered) return;
      camDist = THREE.MathUtils.clamp(
        camDist + e.deltaY * 0.0055,
        MIN_THIRD_PERSON_CAM_DIST,
        MAX_THIRD_PERSON_CAM_DIST,
      );
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const nextAspect = w / h;
      const framing = computeResponsiveCameraFraming(camDist, nextAspect, selfIsSitting);
      camera.aspect = nextAspect;
      camera.fov = framing.fov;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    // Main Render Loop (with Software-WebGL afterDraw pacing)
    let prevTimeMs = performance.now();
    let frameId = 0;
    let renderedFrames = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateProjectedOverlays(nowMs: number, width: number, height: number): void {
      const { entered, photoMode, selfId, selfName, activeBubbles } = propsRef.current;
      const seenIds = new Set<string>();

      const renderActorLabel = (id: string, name: string, wx: number, wy: number, wz: number) => {
        seenIds.add(id);
        const node = getOrCreateLabelNode(id);
        _projVec.set(wx, wy, wz);
        _projVec.project(camera);

        if (_projVec.z < -1 || _projVec.z > 1) {
          node.style.display = 'none';
          return;
        }

        const sx = ((_projVec.x + 1) * 0.5) * width;
        const sy = ((-_projVec.y + 1) * 0.5) * height;
        if (sx < -60 || sx > width + 60 || sy < -60 || sy > height + 60) {
          node.style.display = 'none';
          return;
        }

        const bubble = activeBubbles.find((b) => b.playerId === id && b.expiresAt > nowMs);
        node.style.display = 'block';
        node.style.left = `${sx.toFixed(1)}px`;
        node.style.top = `${sy.toFixed(1)}px`;

        let bubbleHtml = '';
        if (bubble) {
          if (bubble.isEmoji) {
            const isSplashOnly = bubble.text === '💦';
            const isWarmSoakBubble = bubble.text.includes('暖洋洋');
            const isScrubBubble =
              bubble.text.includes('干干净净') || bubble.text.includes('浑身舒畅');
            const isEdmPartyBubble =
              bubble.text.includes('Put Your Hands Up') ||
              bubble.text.includes('佛祖 Handsome') ||
              bubble.text.includes('功德 +1') ||
              bubble.text.includes('佛系蹦迪');
            const isCozyInteractBubble =
              bubble.text.includes('温泉蛋') ||
              bubble.text.includes('真香') ||
              bubble.text.includes('嘎~') ||
              bubble.text.includes('旅人好') ||
              bubble.text.includes('款待') ||
              bubble.text.includes('暖心') ||
              bubble.text.includes('筋骨');
            bubbleHtml = isSplashOnly
              ? `<div style="margin-bottom:6px;padding:4px 10px;border-radius:12px;background:rgba(229,245,255,0.95);color:#1d3557;border:1px solid rgba(110,168,210,0.55);font-size:16px;line-height:1.2;box-shadow:0 4px 14px rgba(0,0,0,0.22);">${bubble.text}</div>`
              : isScrubBubble
                ? `<div style="margin-bottom:6px;padding:5px 11px;border-radius:11px;background:rgba(255,248,225,0.97);color:#6e4716;border:1px solid rgba(232,188,92,0.72);font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(232,188,92,0.28);">${bubble.text}</div>`
                : isWarmSoakBubble
                  ? `<div style="margin-bottom:6px;padding:5px 11px;border-radius:11px;background:rgba(255,241,234,0.96);color:#8a2c38;border:1px solid rgba(235,120,132,0.58);font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(235,120,132,0.22);">${bubble.text}</div>`
                  : isEdmPartyBubble
                    ? `<div style="margin-bottom:6px;padding:5px 11px;border-radius:10px;background:rgba(48,32,16,0.94);color:#ffde99;border:1px solid rgba(255,190,82,0.72);font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;box-shadow:0 4px 16px rgba(255,175,64,0.28);">${bubble.text}</div>`
                    : isCozyInteractBubble
                      ? `<div style="margin-bottom:6px;padding:5px 11px;border-radius:10px;background:rgba(255,249,238,0.96);color:#5c3d19;border:1px solid rgba(217,184,130,0.65);font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.2);">${bubble.text}</div>`
                      : `<div style="margin-bottom:6px;padding:5px 10px;border-radius:10px;background:rgba(255,236,238,0.95);color:#5c242b;border:1px solid rgba(205,112,126,0.45);font-size:12px;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.22);">${bubble.text}</div>`;
          } else {
            bubbleHtml = `<div style="margin-bottom:6px;padding:6px 12px;border-radius:10px;background:rgba(246,241,231,0.92);color:#231f1a;border:1px solid rgba(110,92,68,0.35);font-size:12px;line-height:1.4;max-width:210px;white-space:normal;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,0.22);">${
              bubble.isZenQuote ? '「' + bubble.text + '」' : bubble.text
            }</div>`;
          }
        }
        const nameHtml = `<div style="padding:2px 8px;border-radius:4px;background:rgba(16,19,24,0.58);color:#f3efe6;font-size:11px;letter-spacing:0.04em;white-space:nowrap;">${name}</div>`;
        const nextHtml = `<div style="display:flex;flex-direction:column;align-items:center;">${bubbleHtml}${nameHtml}</div>`;
        if (node.dataset.cache !== nextHtml) {
          node.innerHTML = nextHtml;
          node.dataset.cache = nextHtml;
        }
      };

      if (entered && !photoMode) {
        if (!firstPerson) {
          renderActorLabel(selfId || 'self', selfName || '旅人', selfPos.x, selfPos.y + (selfIsWading ? 1.58 : 1.48), selfPos.z);
        }
        remoteAvatars.forEach((entry, id) => {
          renderActorLabel(id, entry.name, entry.curX, entry.curY + (entry.isWading ? 1.58 : 1.48), entry.curZ);
        });

        // Floating paper lotus lantern wish tags (visible when selected or within 9m)
        for (const l of waterLanterns) {
          const d = Math.hypot(selfPos.x - l.x, selfPos.z - l.z);
          if (l.id !== selectedLanternId && d > 9.5) continue;
          const lid = `lantern-label-${l.id}`;
          seenIds.add(lid);
          const node = getOrCreateLabelNode(lid);
          _projVec.set(l.x, 0.44, l.z);
          _projVec.project(camera);
          if (_projVec.z < -1 || _projVec.z > 1) {
            node.style.display = 'none';
            continue;
          }
          const sx = ((_projVec.x + 1) * 0.5) * width;
          const sy = ((-_projVec.y + 1) * 0.5) * height;
          if (sx < -80 || sx > width + 80 || sy < -60 || sy > height + 60) {
            node.style.display = 'none';
            continue;
          }
          node.style.display = 'block';
          node.style.left = `${sx.toFixed(1)}px`;
          node.style.top = `${sy.toFixed(1)}px`;
          const wishHtml = `<div style="padding:4px 10px;border-radius:8px;background:rgba(24,20,16,0.82);color:#f9e6be;border:1px solid rgba(242,196,118,0.45);font-size:11px;line-height:1.35;max-width:190px;text-align:center;white-space:normal;box-shadow:0 3px 10px rgba(0,0,0,0.3);">🪷 ${l.wish}<div style="font-size:10px;color:#cbbba0;margin-top:1px;">— ${l.playerName}</div></div>`;
          if (node.dataset.cache !== wishHtml) {
            node.innerHTML = wishHtml;
            node.dataset.cache = wishHtml;
          }
        }
      }

      // Remove stale label nodes
      for (const [id, node] of domLabelNodes.entries()) {
        if (!seenIds.has(id)) {
          node.remove();
          domLabelNodes.delete(id);
        }
      }
    }

    function tick() {
      if (disposed) return;

      const nowPerf = performance.now();
      const rawDt = Math.max(0, (nowPerf - prevTimeMs) * 0.001);
      const dt = Math.min(rawDt, 0.05);
      const audioDt = Math.min(rawDt, 0.5);
      prevTimeMs = nowPerf;
      elapsed += dt;
      const nowMs = Date.now();
      const p = propsRef.current;

      // Sync remote bell ring triggers
      if (p.bellTriggerSeq !== lastBellSeq) {
        lastBellSeq = p.bellTriggerSeq;
        arch.triggerBellSwing();
        atmosphere.triggerPetalBurst();
        p.audioEngine.playTempleBell();
      }

      // Sync initial spawn from server when joining
      if (p.entered && p.selfId && !appliedServerSpawn) {
        const serverSelf = p.remotePlayers.get(p.selfId);
        if (serverSelf) {
          selfPos.x = serverSelf.x;
          selfPos.y = serverSelf.y;
          selfPos.z = serverSelf.z;
          selfPos.yaw = serverSelf.yaw;
          appliedServerSpawn = true;
        }
      }

      // Day-night world clock & seasonal atmosphere
      const gameHour = calculateWorldHour(nowMs, p.worldEpochMs, p.timePreset);
      const atmoState = atmosphere.update(dt, elapsed, gameHour, p.season);
      syncOutlineFog(atmoState.fogColor, atmoState.fogDensity);
      water.update(
        elapsed,
        atmoState.fogColor,
        atmoState.fogDensity,
        atmoState.skyHorizon,
        atmoState.skyAfterglow,
        atmoState.lanternFactor,
        atmoState.duskFactor,
        atmoState.sunDir,
      );

      // Process delayed aroma bursts & prop return ripples onto water
      for (let i = pendingAromaBursts.length - 1; i >= 0; i--) {
        if (elapsed >= pendingAromaBursts[i].atSec) {
          const b = pendingAromaBursts.splice(i, 1)[0];
          particles.emitYuzuAroma(b.x, b.y, b.z);
        }
      }

      for (let i = pendingPropDrops.length - 1; i >= 0; i--) {
        if (elapsed >= pendingPropDrops[i].dropAtSec) {
          const item = pendingPropDrops.splice(i, 1)[0];
          const fpTarget = floatingProps.find((fp) => fp.id === item.propId);
          if (fpTarget) {
            const dropX = selfPos.x - Math.sin(selfPos.yaw) * (item.kind === 'yuzu' ? 0.52 : 0.64);
            const dropZ = selfPos.z - Math.cos(selfPos.yaw) * (item.kind === 'yuzu' ? 0.52 : 0.64);
            if (isPointInWater(dropX, dropZ)) {
              fpTarget.x = dropX;
              fpTarget.z = dropZ;
            }
            water.triggerRipple(fpTarget.x, fpTarget.z, item.kind === 'yuzu' ? 0.92 : 0.78);
            p.onPushProp(fpTarget);
          }
        }
      }

      // Clean up expired held prop states
      for (const [hid, hState] of heldProps.entries()) {
        if (hState.untilSec <= elapsed) {
          heldProps.delete(hid);
        }
      }

      // Update floating buckets, sake trays & yuzu physics using all wading actors
      const actorsForWater: Array<{ x: number; z: number; isWading: boolean; isSelf?: boolean }> = [];
      if (p.entered) {
        actorsForWater.push({ x: selfPos.x, z: selfPos.z, isWading: selfIsWading, isSelf: true });
      }
      remoteAvatars.forEach((entry) => {
        actorsForWater.push({ x: entry.curX, z: entry.curZ, isWading: entry.isWading });
      });
      const pushedIds = updateFloatingProps(floatingProps, actorsForWater, dt);
      for (const pid of pushedIds) {
        const lastSent = propPushThrottle.get(pid) ?? 0;
        if (nowPerf - lastSent >= 90) {
          propPushThrottle.set(pid, nowPerf);
          const pushedProp = floatingProps.find((fp) => fp.id === pid);
          if (pushedProp) {
            p.onPushProp(pushedProp);
          }
        }
      }

      // Advance drifting paper lotus lanterns
      if (waterLanterns.length > 0) {
        waterLanterns = waterLanterns.filter((l) => l.expiresAt > nowMs);
        for (const l of waterLanterns) {
          stepWaterLantern(l, dt);
        }
      }
      const djPlaying = p.djState.isPlaying || selfIsDj;
      const djMeta = resolveDjTrackMeta(p.djState);
      const djEdmParty = djPlaying && djMeta.isEdm;

      arch.syncWaterLanterns(waterLanterns, elapsed, djEdmParty);
      particles.update(dt);

      waterfallRippleTimer -= dt;
      if (waterfallRippleTimer <= 0) {
        waterfallRippleTimer = 0.85;
        water.triggerRipple(ONSEN_WATERFALL_SPLASH_POS.x, ONSEN_WATERFALL_SPLASH_POS.z, 0.72);
      }

      if (djPlaying) {
        djNoteTimer -= dt;
        if (djNoteTimer <= 0) {
          djNoteTimer = djEdmParty ? 0.18 : 0.36;
          particles.emitMusicNote(DJ_BOOTH_POS.x, 1.25, DJ_BOOTH_POS.z);
        }
      } else {
        djNoteTimer = 0;
      }

      // Update temple architecture animations (Bathhouse & Teahouse Shoji, Wind Chimes, Hearth, Shishi-odoshi, Bell, Omikuji, DJ Decks, Floating Props)
      const { shishiOdoshiStruck, breezeChimeIndices } = arch.updateDynamicWorld(
        dt,
        elapsed,
        p.shojiOpen,
        p.templeShojiOpen,
        atmoState.lanternFactor,
        p.season,
        floatingProps,
        heldProps,
        elapsed,
        djPlaying,
        djEdmParty,
        djPlaying ? djMeta.title : '山间电台 · 待机中',
        atmoState.duskFactor,
      );
      if (shishiOdoshiStruck && p.entered) {
        p.audioEngine.playShishiOdoshiClack();
      }
      if (p.entered && breezeChimeIndices.length > 0) {
        for (const ci of breezeChimeIndices) {
          const cp = ALL_WIND_CHIME_POSITIONS[ci];
          if (!cp) continue;
          const atten = computeChimeBreezeAttenuation(selfPos, cp, 24);
          if (atten > 0) {
            p.audioEngine.playWindChime(ci, atten * 0.72);
          }
        }
      }

      // Reconcile local DJ status if server reports someone else holds the booth
      if (selfIsDj && p.djState.occupiedById && p.selfId && p.djState.occupiedById !== p.selfId) {
        selfIsDj = false;
        djSnapTarget = null;
      }
      if (!djPlaying && selfIsHandsUp) {
        selfIsHandsUp = false;
        emitSelfMove(false);
      }

      // Update Wooden Occupancy Signboard when roster changes
      const rosterList: PlayerState[] = [];
      if (p.entered) {
        rosterList.push({
          id: p.selfId || 'self',
          name: p.selfName || '旅人',
          appearance: p.selfAppearance,
          x: selfPos.x,
          y: selfPos.y,
          z: selfPos.z,
          yaw: selfPos.yaw,
          isWading: selfIsWading,
          isSitting: selfIsSitting,
          sitKind: selfSitKind,
          soakRest: selfSoakRest,
          isTipsy: selfIsTipsy,
          towelOnHead: selfTowelOnHead,
          isDj: selfIsDj,
          isHandsUp: selfIsHandsUp,
          blushLevel: Number(selfBlushLevel.toFixed(3)),
          moving: false,
          joinedAt: 0,
        });
      }
      p.remotePlayers.forEach((rp, id) => {
        if (id !== p.selfId) rosterList.push(rp);
      });
      const signHash = `${rosterList.length}:${rosterList.map((r) => r.name).join('|')}`;
      if (signHash !== lastSignHash) {
        lastSignHash = signHash;
        arch.updateSignboard(
          rosterList.length,
          30,
          rosterList.map((r) => r.name),
        );
      }

      // Local Character Movement & Wading Physics
      const rig = ensureSelfRig();
      let isMoving = false;
      if (p.entered) {
        let inputX = 0;
        let inputForward = 0;
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) inputForward += 1;
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) inputForward -= 1;
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) inputX -= 1;
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) inputX += 1;

        inputX += joystickInput.x;
        inputForward += joystickInput.y;

        const inputMag = Math.min(1, Math.hypot(inputX, inputForward));
        if (inputMag > 0.01) {
          exitDjMode();
          stopScrubbing(false);
          selfIsHandsUp = false;
          selfActiveEmote = null;
          selfEmoteTimer = 0;
          pendingTurnAction = null;
          sitSnapTarget = null;
          moveTarget = null;
          markerRing.visible = false;
          selfIsSitting = false;
          selfSitKind = undefined;
          selfSoakRest = false;
          overlookMode = false;
          const move = computeCameraRelativeMove(inputX, inputForward, camYaw);
          const speed = (selfIsWading ? 2.45 : 4.25) * inputMag;
          const resolved = resolveCollision(
            selfPos.x + move.worldDx * speed * dt,
            selfPos.z + move.worldDz * speed * dt,
            PLAYER_COLLISION_RADIUS,
            p.shojiOpen,
            p.templeShojiOpen,
          );
          selfPos.x = resolved.x;
          selfPos.z = resolved.z;
          selfPos.yaw += shortestAngleDiff(selfPos.yaw, move.targetYaw) * Math.min(1, 14 * dt);
          isMoving = true;
        } else if (pendingTurnAction) {
          const diff = shortestAngleDiff(selfPos.yaw, pendingTurnAction.targetYaw);
          selfPos.yaw += diff * Math.min(1, 20 * dt);
          pendingTurnAction.remainingSec -= dt;
          if (pendingTurnAction.remainingSec <= 0 || Math.abs(diff) < 0.06) {
            selfPos.yaw = pendingTurnAction.targetYaw;
            const act = pendingTurnAction.action;
            pendingTurnAction = null;
            performResolvedAction(act);
          }
        } else if (moveTarget) {
          const dx = moveTarget.x - selfPos.x;
          const dz = moveTarget.z - selfPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.25) {
            moveTarget = null;
            markerRing.visible = false;
          } else {
            const nx = dx / dist;
            const nz = dz / dist;
            const speed = selfIsWading ? 2.45 : 4.25;
            let resolved = resolveCollision(
              selfPos.x + nx * speed * dt,
              selfPos.z + nz * speed * dt,
              PLAYER_COLLISION_RADIUS,
              p.shojiOpen,
              p.templeShojiOpen,
            );
            // If dead-center on a circular obstacle, nudge along tangent so click-to-move glides smoothly around rocks
            if (Math.hypot(resolved.x - selfPos.x, resolved.z - selfPos.z) < 0.002) {
              const tangentStep = resolveCollision(
                selfPos.x + (nx * 0.4 - nz * 0.9) * speed * dt,
                selfPos.z + (nz * 0.4 + nx * 0.9) * speed * dt,
                PLAYER_COLLISION_RADIUS,
                p.shojiOpen,
                p.templeShojiOpen,
              );
              const altStep = resolveCollision(
                selfPos.x + (nx * 0.4 + nz * 0.9) * speed * dt,
                selfPos.z + (nz * 0.4 - nx * 0.9) * speed * dt,
                PLAYER_COLLISION_RADIUS,
                p.shojiOpen,
                p.templeShojiOpen,
              );
              const dA = Math.hypot(moveTarget.x - tangentStep.x, moveTarget.z - tangentStep.z);
              const dB = Math.hypot(moveTarget.x - altStep.x, moveTarget.z - altStep.z);
              resolved = dA <= dB ? tangentStep : altStep;
            }
            if (Math.hypot(resolved.x - selfPos.x, resolved.z - selfPos.z) < 0.002) {
              moveTarget = null;
              markerRing.visible = false;
            } else {
              const stepX = resolved.x - selfPos.x;
              const stepZ = resolved.z - selfPos.z;
              selfPos.x = resolved.x;
              selfPos.z = resolved.z;
              const targetYaw = Math.hypot(stepX, stepZ) > 0.001 ? Math.atan2(-stepX, -stepZ) : Math.atan2(-nx, -nz);
              selfPos.yaw += shortestAngleDiff(selfPos.yaw, targetYaw) * Math.min(1, 14 * dt);
              isMoving = true;
            }
          }
        }

        // Smoothly glide into poolside leaning surface, cushion, DJ booth stand pose, or 0.65m behind scrub target
        if (selfIsSitting && sitSnapTarget) {
          const nextSitX = THREE.MathUtils.damp(selfPos.x, sitSnapTarget.x, 12, dt);
          const nextSitZ = THREE.MathUtils.damp(selfPos.z, sitSnapTarget.z, 12, dt);
          const safeSit = selfSoakRest
            ? resolveCollision(nextSitX, nextSitZ, PLAYER_COLLISION_RADIUS, p.shojiOpen, p.templeShojiOpen)
            : { x: nextSitX, z: nextSitZ };
          selfPos.x = safeSit.x;
          selfPos.y = THREE.MathUtils.damp(selfPos.y, sitSnapTarget.y, 12, dt);
          selfPos.z = safeSit.z;
          selfPos.yaw += shortestAngleDiff(selfPos.yaw, sitSnapTarget.yaw) * Math.min(1, 14 * dt);
        } else if (selfIsDj && djSnapTarget) {
          selfPos.x = THREE.MathUtils.damp(selfPos.x, djSnapTarget.x, 12, dt);
          selfPos.y = THREE.MathUtils.damp(selfPos.y, djSnapTarget.y, 12, dt);
          selfPos.z = THREE.MathUtils.damp(selfPos.z, djSnapTarget.z, 12, dt);
          selfPos.yaw += shortestAngleDiff(selfPos.yaw, djSnapTarget.yaw) * Math.min(1, 14 * dt);
        } else if (selfScrubbingTargetId) {
          const target = remoteAvatars.get(selfScrubbingTargetId);
          if (!target || target.isDj || Math.hypot(target.curX - selfPos.x, target.curZ - selfPos.z) > 2.2) {
            stopScrubbing(true);
          } else {
            const align = computeScrubAlignmentPose({
              x: target.curX,
              y: target.curY,
              z: target.curZ,
              yaw: target.curYaw,
            });
            const cleared = resolveCollision(align.standX, align.standZ, 0.34, p.shojiOpen, p.templeShojiOpen);
            const standY = groundHeightAt(cleared.x, cleared.z);
            selfPos.x = THREE.MathUtils.damp(selfPos.x, cleared.x, 14, dt);
            selfPos.y = THREE.MathUtils.damp(selfPos.y, standY, 14, dt);
            selfPos.z = THREE.MathUtils.damp(selfPos.z, cleared.z, 14, dt);
            selfPos.yaw += shortestAngleDiff(selfPos.yaw, align.standYaw) * Math.min(1, 16 * dt);
            selfIsWading = waterDepthAt(selfPos.x, selfPos.z) > 0.2;

            selfScrubElapsed += dt;
            selfScrubBubbleTimer -= dt;
            selfScrubSoundTimer -= dt;
            if (selfScrubBubbleTimer <= 0) {
              selfScrubBubbleTimer = 0.18;
              particles.emitSoapBubbles(align.midX, Math.max(target.curY, selfPos.y) + 0.72, align.midZ);
            }
            if (selfScrubSoundTimer <= 0) {
              selfScrubSoundTimer = 0.36;
              p.audioEngine.playScrubStroke();
            }
            if (selfScrubElapsed >= SCRUB_DURATION_SECONDS) {
              const completedTargetId = selfScrubbingTargetId;
              target.isTipsy = false;
              target.blushLevel = Math.max(0, target.blushLevel - 0.45);
              particles.emitSoapBubbles(align.midX, Math.max(target.curY, selfPos.y) + 0.80, align.midZ);
              p.audioEngine.playScrubComplete();
              p.onBathAction('scrub_complete', align.midX, align.midZ, undefined, completedTargetId);
              stopScrubbing(true);
            }
          }
        }

        // Check wading depth & automatic yukata/towel transition
        if (!selfIsSitting && !selfIsDj && !selfScrubbingTargetId) {
          const depth = waterDepthAt(selfPos.x, selfPos.z);
          selfIsWading = depth > 0.2;
          const targetY = groundHeightAt(selfPos.x, selfPos.z);
          selfPos.y = THREE.MathUtils.damp(selfPos.y, targetY, 12, dt);

          if (selfIsWading && !selfWasWading) {
            // Entered hot spring: auto-place towel on head unless manually overridden this soak
            if (manualTowelOverride === null) {
              selfTowelOnHead = true;
              rig.triggerTowelGesture();
            }
            water.triggerRipple(selfPos.x, selfPos.z, 1.15);
          } else if (!selfIsWading && selfWasWading) {
            // Left water: return towel to shoulder unless manually kept on head
            if (manualTowelOverride === null) {
              selfTowelOnHead = false;
              rig.triggerTowelGesture();
            }
          }
          selfWasWading = selfIsWading;

          if (selfIsWading && isMoving) {
            rippleStepTimer -= dt;
            if (rippleStepTimer <= 0) {
              rippleStepTimer = 0.28;
              const wakePos = computeWadingWakePositions(selfPos.x, selfPos.z, selfPos.yaw, selfWakeLeft);
              selfWakeLeft = !selfWakeLeft;
              water.triggerRipple(wakePos.x, wakePos.z, 0.48);
            }
          } else {
            rippleStepTimer = 0;
          }
          if (selfIsWading && selfIsHandsUp && !isMoving) {
            selfGoldRippleTimer -= dt;
            if (selfGoldRippleTimer <= 0) {
              selfGoldRippleTimer = 0.46875;
              water.triggerRipple(selfPos.x, selfPos.z, 1.05, true);
            }
          } else {
            selfGoldRippleTimer = 0;
          }
        }

        // Advance soak timer (+1s/s in water) & breeze cooldown (-2s/s on dry shore) in lockstep with cheek blush
        const thermal = stepSoakThermalState(
          { soakSeconds: selfSoakSeconds, blushLevel: selfBlushLevel },
          { dt, isWading: selfIsWading },
        );
        selfSoakSeconds = thermal.soakSeconds;
        selfBlushLevel = thermal.blushLevel;

        if (selfIsWading && selfBlushLevel >= BLUSH_STEAM_THRESHOLD) {
          if (!warmBubbleEmittedThisSoak) {
            warmBubbleEmittedThisSoak = true;
            p.onBathAction('warm_soak', selfPos.x, selfPos.z);
          }
        } else if (selfBlushLevel <= 0.15) {
          warmBubbleEmittedThisSoak = false;
        }

        if (selfBlushLevel >= BLUSH_STEAM_THRESHOLD && !firstPerson) {
          selfHeadSteamTimer -= dt;
          if (selfHeadSteamTimer <= 0) {
            selfHeadSteamTimer = 0.24;
            particles.emitHeadSteamWisp(selfPos.x, selfPos.y + (selfIsWading ? 1.46 : 1.36), selfPos.z);
          }
        } else {
          selfHeadSteamTimer = 0;
        }

        // Update dynamic seasonal & time-of-day Web Audio mixing + indoor Shoji muffling + waterfall proximity
        const waterfallAtten = computeWaterfallAttenuation(selfPos, ONSEN_WATERFALL_SPLASH_POS);
        p.audioEngine.updateAmbientMix(
          audioDt,
          p.season,
          gameHour,
          isPointInIndoorBathhouse(selfPos.x, selfPos.z),
          p.shojiOpen,
          waterfallAtten,
        );
        p.audioEngine.updateFootstep(dt, isMoving && !selfIsSitting, selfIsWading);

        // Auto-clear timed social emote
        if (selfEmoteTimer > 0) {
          selfEmoteTimer -= dt;
          if (selfEmoteTimer <= 0) {
            selfEmoteTimer = 0;
            selfActiveEmote = null;
            emitSelfMove(isMoving);
          }
        }

        // Network throttle (~14Hz)
        netSyncTimer += dt;
        if (netSyncTimer >= 0.07) {
          netSyncTimer = 0;
          emitSelfMove(isMoving);
        }
      }

      const selfBeingScrubbed = Array.from(remoteAvatars.values()).some(
        (entry) => Boolean(p.selfId && entry.scrubbingTargetId === p.selfId),
      );

      rig.root.position.set(selfPos.x, selfPos.y, selfPos.z);
      rig.root.rotation.y = selfPos.yaw;
      rig.updatePose({
        dt,
        elapsed,
        moving: isMoving,
        isWading: selfIsWading,
        isSitting: selfIsSitting,
        teaSitting: selfIsSitting && selfSitKind === 'tea_cushion',
        soakRest: selfSoakRest,
        isDj: selfIsDj,
        djEdmParty,
        isHandsUp: selfIsHandsUp,
        activeEmote: selfActiveEmote,
        isScrubbing: Boolean(selfScrubbingTargetId),
        beingScrubbed: selfBeingScrubbed,
        isTipsy: selfIsTipsy,
        blushLevel: selfBlushLevel,
        towelOnHead: selfTowelOnHead,
        firstPerson: p.entered && firstPerson,
      });

      // Reconcile & Lerp Remote Players (up to 30 concurrent)
      const activeRemoteIds = new Set<string>();
      p.remotePlayers.forEach((rp, id) => {
        if (id === p.selfId) return;
        activeRemoteIds.add(id);
        let entry = remoteAvatars.get(id);
        const appKey = `${rp.appearance.gender}-${rp.appearance.yukata}`;
        if (!entry || entry.appearanceKey !== appKey) {
          if (entry) scene.remove(entry.rig.root);
          const rRig = createCharacterRig(rp.appearance, false, isSoftwareGl);
          rRig.root.position.set(rp.x, rp.y, rp.z);
          scene.add(rRig.root);
          entry = {
            rig: rRig,
            targetX: rp.x,
            targetY: rp.y,
            targetZ: rp.z,
            targetYaw: rp.yaw,
            curX: rp.x,
            curY: rp.y,
            curZ: rp.z,
            curYaw: rp.yaw,
            isWading: rp.isWading,
            isSitting: rp.isSitting,
            sitKind: rp.sitKind,
            soakRest: rp.soakRest,
            isTipsy: rp.isTipsy,
            towelOnHead: rp.towelOnHead,
            isDj: Boolean(rp.isDj || p.djState.occupiedById === id),
            isHandsUp: Boolean(rp.isHandsUp && djPlaying),
            activeEmote: rp.activeEmote ?? null,
            scrubbingTargetId: rp.scrubbingTargetId ?? null,
            scrubBubbleTimer: 0,
            blushLevel: typeof rp.blushLevel === 'number' ? rp.blushLevel : 0,
            headSteamTimer: 0,
            moving: rp.moving,
            lastTowel: rp.towelOnHead,
            wasWading: rp.isWading,
            name: rp.name,
            appearanceKey: appKey,
            rippleTimer: 0,
            goldRippleTimer: 0,
            wakeLeft: true,
          };
          remoteAvatars.set(id, entry);
        } else {
          entry.targetX = rp.x;
          entry.targetY = rp.y;
          entry.targetZ = rp.z;
          entry.targetYaw = rp.yaw;
          entry.isWading = rp.isWading;
          entry.isSitting = rp.isSitting;
          entry.sitKind = rp.sitKind;
          entry.soakRest = rp.soakRest;
          entry.isTipsy = rp.isTipsy;
          entry.towelOnHead = rp.towelOnHead;
          entry.isDj = Boolean(rp.isDj || p.djState.occupiedById === id);
          entry.isHandsUp = Boolean(rp.isHandsUp && djPlaying && !entry.isDj);
          entry.activeEmote = rp.activeEmote ?? null;
          entry.scrubbingTargetId = rp.scrubbingTargetId ?? null;
          if (typeof rp.blushLevel === 'number') {
            entry.blushLevel = rp.blushLevel;
          }
          entry.moving = rp.moving;
          entry.name = rp.name;
        }

        const jumpDist = Math.hypot(entry.targetX - entry.curX, entry.targetZ - entry.curZ);
        if (jumpDist > 3.0) {
          entry.curX = entry.targetX;
          entry.curY = entry.targetY;
          entry.curZ = entry.targetZ;
          entry.curYaw = entry.targetYaw;
        } else {
          const lerpAlpha = 1 - Math.exp(-12 * dt);
          entry.curX = THREE.MathUtils.lerp(entry.curX, entry.targetX, lerpAlpha);
          entry.curY = THREE.MathUtils.lerp(entry.curY, entry.targetY, lerpAlpha);
          entry.curZ = THREE.MathUtils.lerp(entry.curZ, entry.targetZ, lerpAlpha);
          entry.curYaw += shortestAngleDiff(entry.curYaw, entry.targetYaw) * lerpAlpha;
        }

        if (entry.towelOnHead !== entry.lastTowel) {
          entry.lastTowel = entry.towelOnHead;
          entry.rig.triggerTowelGesture();
        }
        if (entry.isWading && !entry.wasWading) {
          water.triggerRipple(entry.curX, entry.curZ, 0.86);
          entry.rippleTimer = 0.36;
        } else if (entry.isWading && entry.moving && entry.rippleTimer <= 0) {
          const rWake = computeWadingWakePositions(entry.curX, entry.curZ, entry.curYaw, entry.wakeLeft);
          entry.wakeLeft = !entry.wakeLeft;
          water.triggerRipple(rWake.x, rWake.z, 0.44);
          entry.rippleTimer = 0.36;
        }
        if (entry.isWading && entry.isHandsUp && !entry.moving && !entry.isSitting && !entry.isDj) {
          entry.goldRippleTimer -= dt;
          if (entry.goldRippleTimer <= 0) {
            entry.goldRippleTimer = 0.46875;
            water.triggerRipple(entry.curX, entry.curZ, 0.98, true);
          }
        } else {
          entry.goldRippleTimer = 0;
        }
        if (entry.scrubbingTargetId) {
          entry.scrubBubbleTimer -= dt;
          if (entry.scrubBubbleTimer <= 0) {
            entry.scrubBubbleTimer = 0.18;
            const bTarget =
              p.selfId && entry.scrubbingTargetId === p.selfId
                ? { x: selfPos.x, y: selfPos.y, z: selfPos.z, yaw: selfPos.yaw }
                : remoteAvatars.get(entry.scrubbingTargetId)
                  ? {
                      x: remoteAvatars.get(entry.scrubbingTargetId)!.curX,
                      y: remoteAvatars.get(entry.scrubbingTargetId)!.curY,
                      z: remoteAvatars.get(entry.scrubbingTargetId)!.curZ,
                      yaw: remoteAvatars.get(entry.scrubbingTargetId)!.curYaw,
                    }
                  : null;
            if (bTarget) {
              const bAlign = computeScrubAlignmentPose(bTarget);
              particles.emitSoapBubbles(bAlign.midX, bTarget.y + 0.72, bAlign.midZ);
              if (p.selfId && entry.scrubbingTargetId === p.selfId) {
                p.audioEngine.playScrubStroke();
              }
            }
          }
        } else {
          entry.scrubBubbleTimer = 0;
        }
        if (entry.blushLevel >= BLUSH_STEAM_THRESHOLD) {
          entry.headSteamTimer -= dt;
          if (entry.headSteamTimer <= 0) {
            entry.headSteamTimer = 0.24;
            particles.emitHeadSteamWisp(entry.curX, entry.curY + (entry.isWading ? 1.46 : 1.36), entry.curZ);
          }
        } else {
          entry.headSteamTimer = 0;
        }
        entry.wasWading = entry.isWading;
        entry.rippleTimer = Math.max(0, entry.rippleTimer - dt);

        const remoteBeingScrubbed =
          selfScrubbingTargetId === id ||
          Array.from(remoteAvatars.values()).some((other) => other.scrubbingTargetId === id);

        entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
        entry.rig.root.rotation.y = entry.curYaw;
        entry.rig.updatePose({
          dt,
          elapsed,
          moving: entry.moving,
          isWading: entry.isWading,
          isSitting: entry.isSitting,
          teaSitting: entry.isSitting && entry.sitKind === 'tea_cushion',
          soakRest: entry.soakRest,
          isDj: entry.isDj,
          djEdmParty,
          isHandsUp: entry.isHandsUp,
          activeEmote: entry.activeEmote,
          isScrubbing: Boolean(entry.scrubbingTargetId),
          beingScrubbed: remoteBeingScrubbed,
          isTipsy: entry.isTipsy,
          blushLevel: entry.blushLevel,
          towelOnHead: entry.towelOnHead,
          firstPerson: false,
        });
      });

      for (const [id, entry] of remoteAvatars.entries()) {
        if (!activeRemoteIds.has(id)) {
          scene.remove(entry.rig.root);
          remoteAvatars.delete(id);
        }
      }

      // Camera Choreography: Title Vista Sweep vs Smooth 360° Anti-Clipping Orbit vs High-Altitude Overlook
      const activeFraming = computeResponsiveCameraFraming(camDist, camera.aspect, selfIsSitting);
      if (Math.abs(camera.fov - activeFraming.fov) > 0.05) {
        camera.fov = activeFraming.fov;
        camera.updateProjectionMatrix();
      }

      if (!p.entered) {
        entryBlend = 0;
        overlookBlend = 0;
        const sway = Math.sin(elapsed * 0.22) * 14;
        camera.position.set(sway, 11.2 + Math.sin(elapsed * 0.16) * 0.8, 39.5);
        camera.lookAt(0, 2.2, -12);
        _smoothLook.set(selfPos.x, selfPos.y + activeFraming.lookHeightOffset, selfPos.z);
        smoothCamYaw = camYaw;
        smoothCamPitch = camPitch + activeFraming.pitchBoost;
        smoothCamDist = activeFraming.effectiveDist;
        occludedCamDist = activeFraming.effectiveDist;
      } else {
        if (entryBlend === 0 && window.location.search.includes('autostart=1')) {
          entryBlend = 1.0;
          _smoothLook.set(selfPos.x, selfPos.y + activeFraming.lookHeightOffset, selfPos.z);
          smoothCamYaw = camYaw;
          smoothCamPitch = camPitch + activeFraming.pitchBoost;
          smoothCamDist = activeFraming.effectiveDist;
          occludedCamDist = activeFraming.effectiveDist;
        }
        entryBlend = THREE.MathUtils.damp(entryBlend, 1.0, 4.5, dt);
        overlookBlend = THREE.MathUtils.damp(overlookBlend, overlookMode ? 1.0 : 0.0, 4.2, dt);

        if (firstPerson && overlookBlend < 0.02) {
          _camDesired.set(selfPos.x, selfPos.y + 1.04, selfPos.z);
          _camLook.set(
            selfPos.x - Math.sin(camYaw) * 8,
            selfPos.y + 1.04 - Math.sin(camPitch) * 6,
            selfPos.z - Math.cos(camYaw) * 8,
          );
          camera.position.lerp(_camDesired, 1 - Math.exp(-16 * dt));
          camera.lookAt(_camLook);
        } else {
          const orbitAlpha = 1 - Math.exp(-18 * dt);
          const targetPitch = THREE.MathUtils.clamp(camPitch + activeFraming.pitchBoost, -0.35, 1.25);
          smoothCamYaw += (camYaw - smoothCamYaw) * orbitAlpha;
          smoothCamPitch = THREE.MathUtils.lerp(smoothCamPitch, targetPitch, orbitAlpha);
          smoothCamDist = THREE.MathUtils.lerp(smoothCamDist, activeFraming.effectiveDist, orbitAlpha);

          _camLook.set(selfPos.x, selfPos.y + activeFraming.lookHeightOffset, selfPos.z);
          _smoothLook.lerp(_camLook, 1 - Math.exp(-12 * dt));

          const horiz = Math.cos(smoothCamPitch) * smoothCamDist;
          const vert = Math.sin(smoothCamPitch) * smoothCamDist;
          _camDesired.set(
            _smoothLook.x + Math.sin(smoothCamYaw) * horiz,
            Math.max(0.28, _smoothLook.y + vert),
            _smoothLook.z + Math.cos(smoothCamYaw) * horiz,
          );

          if (overlookBlend > 0.002) {
            occludedCamDist = smoothCamDist;
            if (overlookMode) {
              _camDesired.z = Math.max(_camDesired.z, -29.8);
            }
            _camDesired.lerp(_overlookCamPos, overlookBlend);
            _camLook.copy(_smoothLook).lerp(_overlookCamLook, overlookBlend);
          } else {
            _camRayOrigin.copy(_smoothLook);
            _camRayDir.subVectors(_camDesired, _camRayOrigin);
            const desiredRayDist = _camRayDir.length();
            let hitDistance: number | null = null;
            if (desiredRayDist > 0.2) {
              _camRayDir.divideScalar(desiredRayDist);
              _camRaycaster.set(_camRayOrigin, _camRayDir);
              _camRaycaster.near = 0.15;
              _camRaycaster.far = desiredRayDist;
              const occHits = _camRaycaster.intersectObjects(arch.targets.cameraOcclusionMeshes, false);
              if (occHits.length > 0) {
                hitDistance = occHits[0].distance;
              }
            } else {
              _camRayDir.set(0, 0, 1);
            }
            occludedCamDist = resolveOccludedCameraDistance({
              desiredDist: desiredRayDist,
              hitDistance,
              currentOccludedDist: occludedCamDist,
              dt,
              minDist: 0.72,
              wallMargin: 0.28,
            });
            _camDesired.copy(_camRayOrigin).addScaledVector(_camRayDir, occludedCamDist);
            const minSafeCamY = Math.max(0.28, groundHeightAt(_camDesired.x, _camDesired.z) + 0.24);
            if (_camDesired.y < minSafeCamY) {
              _camDesired.y = minSafeCamY;
            }
            _camLook.copy(_smoothLook);
          }

          if (entryBlend < 0.98) {
            camera.position.lerp(_camDesired, 1 - Math.exp(-3.8 * dt));
          } else {
            camera.position.copy(_camDesired);
          }
          camera.lookAt(_camLook);
        }
      }

      // Throttled HUD snapshot (~10Hz)
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.1) {
        hudEmitTimer = 0;
        emitHudSnapshot(gameHour);
      }

      if (bloomPass) {
        bloomPass.strength =
          0.12 + atmoState.lanternFactor * 0.16 + atmoState.duskFactor * 0.08 + (djPlaying && djEdmParty ? 0.07 : 0);
      }
      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      renderedFrames += 1;
      updateProjectedOverlays(nowMs, host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const testApi = {
      setPose: (x: number, z: number, yaw = 0) => {
        teleportPlayerTo(x, z, yaw, false);
      },
      captureSnapshotDataUrl,
      setSoakProgress: (soakSeconds: number, blushLevel: number) => {
        selfSoakSeconds = Math.max(0, soakSeconds);
        selfBlushLevel = Math.max(0, Math.min(1, blushLevel));
        if (selfIsWading && selfBlushLevel >= BLUSH_STEAM_THRESHOLD && !warmBubbleEmittedThisSoak) {
          warmBubbleEmittedThisSoak = true;
          propsRef.current.onBathAction('warm_soak', selfPos.x, selfPos.z);
        } else if (selfBlushLevel <= 0.15) {
          warmBubbleEmittedThisSoak = false;
        }
        emitSelfMove(false);
        emitHudSnapshot(calculateWorldHour(Date.now(), propsRef.current.worldEpochMs, propsRef.current.timePreset));
      },
      setScrubProgress: (sec: number) => {
        if (selfScrubbingTargetId) {
          selfScrubElapsed = Math.max(0, sec);
        }
      },
      setOrbit: (yaw: number, pitch: number, dist: number) => {
        camYaw = yaw;
        smoothCamYaw = yaw;
        camPitch = pitch;
        camDist = THREE.MathUtils.clamp(dist, MIN_THIRD_PERSON_CAM_DIST, MAX_THIRD_PERSON_CAM_DIST);
        const f = computeResponsiveCameraFraming(camDist, camera.aspect, selfIsSitting);
        smoothCamPitch = camPitch + f.pitchBoost;
        smoothCamDist = f.effectiveDist;
        occludedCamDist = f.effectiveDist;
      },
      interact: () => {
        const near = findNearbyAction();
        if (near) executeAction(near);
        return near?.label ?? null;
      },
      triggerEmote: (kind: EmoteKind) => {
        triggerEmote(kind);
      },
      getState: () => {
        const framing = computeResponsiveCameraFraming(camDist, camera.aspect, selfIsSitting);
        return {
          x: selfPos.x,
          y: selfPos.y,
          z: selfPos.z,
          yaw: selfPos.yaw,
          isWading: selfIsWading,
          isSitting: selfIsSitting,
          sitKind: selfSitKind,
          isDj: selfIsDj,
          isHandsUp: selfIsHandsUp,
          activeEmote: selfActiveEmote,
          isScrubbing: Boolean(selfScrubbingTargetId),
          scrubbingTargetId: selfScrubbingTargetId,
          beingScrubbed: Array.from(remoteAvatars.values()).some(
            (entry) => Boolean(propsRef.current.selfId && entry.scrubbingTargetId === propsRef.current.selfId),
          ),
          overlookMode,
          camDist,
          effectiveCamDist: Number(smoothCamDist.toFixed(3)),
          fov: camera.fov,
          isPortrait: framing.isPortrait,
          occludedCamDist: Number(occludedCamDist.toFixed(3)),
          soakSeconds: Number(selfSoakSeconds.toFixed(2)),
          blushLevel: Number(selfBlushLevel.toFixed(3)),
          templeShojiOpen: propsRef.current.templeShojiOpen,
          zoneLabel: detectZoneLabel(selfPos.x, selfPos.z),
          frameCount: renderedFrames,
        };
      },
      getAudioMetrics: () => propsRef.current.audioEngine.getAudioMetrics(),
    };
    (window as unknown as Record<string, unknown>).__ONSEN_TEST__ = testApi;

    tick();

    return () => {
      disposed = true;
      delete (window as unknown as Record<string, unknown>).__ONSEN_TEST__;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('wheel', onWheel);
      for (const node of domLabelNodes.values()) node.remove();
      domLabelNodes.clear();
      particles.dispose();
      if (composer) composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden" style={{ touchAction: 'none' }}>
      <div
        ref={mountRef}
        data-testid="onsen-canvas-mount"
        style={{ touchAction: 'none' }}
        className="absolute inset-0 w-full h-full"
      />
      <div
        ref={overlayLayerRef}
        className="absolute inset-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
      />
    </div>
  );
}
