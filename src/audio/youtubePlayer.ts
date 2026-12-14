import { DEFAULT_YOUTUBE_VIDEO_ID } from '../shared/protocol.ts';

export type YouTubePlaybackStatus = 'idle' | 'loading' | 'playing' | 'fallback';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTGlobal | null> | null = null;

function ensureYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTGlobal | null>((resolve) => {
    let settled = false;
    const finish = (yt: YTGlobal | null) => {
      if (settled) return;
      settled = true;
      resolve(yt);
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      finish(window.YT ?? null);
    };

    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => finish(null);
      document.head.appendChild(tag);
    }

    // Never hang indefinitely if YouTube script cannot load (e.g. offline/restricted sandbox)
    window.setTimeout(() => {
      if (!settled) {
        finish(window.YT && typeof window.YT.Player === 'function' ? window.YT : null);
      }
    }, 3500);
  });

  return apiPromise;
}

export interface YouTubeSyncOptions {
  isPlaying: boolean;
  videoId: string | null;
  muted: boolean;
  vinylFilter: boolean;
}

export class YouTubeDjController {
  private containerId: string;
  private player: YTPlayerInstance | null = null;
  private playerReady = false;
  private initializing = false;
  private destroyed = false;
  private desired: YouTubeSyncOptions = {
    isPlaying: false,
    videoId: DEFAULT_YOUTUBE_VIDEO_ID,
    muted: false,
    vinylFilter: false,
  };
  private loadedVideoId: string | null = DEFAULT_YOUTUBE_VIDEO_ID;
  private status: YouTubePlaybackStatus = 'idle';
  private fallbackTimer: number | null = null;
  private onStatusChange?: (status: YouTubePlaybackStatus, videoId: string | null) => void;

  constructor(
    containerId: string,
    onStatusChange?: (status: YouTubePlaybackStatus, videoId: string | null) => void,
  ) {
    this.containerId = containerId;
    this.onStatusChange = onStatusChange;
  }

  public getStatus(): YouTubePlaybackStatus {
    return this.status;
  }

  private setStatus(next: YouTubePlaybackStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.onStatusChange?.(next, this.desired.videoId);
  }

  private clearFallbackTimer(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private armFallbackTimer(): void {
    this.clearFallbackTimer();
    this.fallbackTimer = window.setTimeout(() => {
      if (!this.destroyed && this.desired.isPlaying && this.desired.videoId && this.status !== 'playing') {
        this.setStatus('fallback');
      }
    }, 2000);
  }

  public async mount(): Promise<void> {
    if (this.destroyed || this.player || this.initializing) return;
    const el = document.getElementById(this.containerId);
    if (!el) return;

    this.initializing = true;
    const YT = await ensureYouTubeIframeApi();
    this.initializing = false;

    if (this.destroyed) return;
    if (!YT || typeof YT.Player !== 'function') {
      if (this.desired.isPlaying && this.desired.videoId) {
        this.setStatus('fallback');
      }
      return;
    }

    try {
      this.loadedVideoId = this.desired.videoId || DEFAULT_YOUTUBE_VIDEO_ID;
      this.player = new YT.Player(el, {
        width: 200,
        height: 112,
        videoId: this.loadedVideoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        },
        events: {
          onReady: () => {
            if (this.destroyed) return;
            this.playerReady = true;
            this.applyPlaybackState();
          },
          onStateChange: (ev) => {
            if (this.destroyed) return;
            const PLAYING = YT.PlayerState?.PLAYING ?? 1;
            const ENDED = YT.PlayerState?.ENDED ?? 0;
            const PAUSED = YT.PlayerState?.PAUSED ?? 2;

            if (ev.data === PLAYING) {
              this.clearFallbackTimer();
              if (this.desired.isPlaying && this.desired.videoId) {
                this.setStatus('playing');
              } else {
                this.player?.pauseVideo();
              }
            } else if (ev.data === ENDED) {
              if (this.desired.isPlaying && this.desired.videoId) {
                this.player?.playVideo();
              }
            } else if (ev.data === PAUSED && this.desired.isPlaying && this.desired.videoId) {
              if (this.status !== 'playing') {
                this.setStatus('fallback');
              }
            }
          },
          onError: () => {
            if (this.destroyed) return;
            this.clearFallbackTimer();
            if (this.desired.isPlaying && this.desired.videoId) {
              this.setStatus('fallback');
            } else {
              this.setStatus('idle');
            }
          },
        },
      });
    } catch {
      if (this.desired.isPlaying && this.desired.videoId) {
        this.setStatus('fallback');
      }
    }
  }

  public sync(next: YouTubeSyncOptions): void {
    this.desired = { ...next };
    if (!this.player && !this.initializing) {
      void this.mount();
    }
    this.applyPlaybackState();
  }

  /**
   * Call directly inside user gesture handlers (Enter DJ, Switch Track, Apply URL)
   * so browsers allow unmuted iframe playback immediately.
   */
  public kickPlay(): void {
    if (!this.player || !this.playerReady || !this.desired.isPlaying || !this.desired.videoId) {
      return;
    }
    try {
      if (this.desired.muted) {
        this.player.mute();
      } else {
        this.player.unMute();
        this.player.setVolume(this.desired.vinylFilter ? 70 : 88);
      }
      this.player.playVideo();
    } catch {
      this.setStatus('fallback');
    }
  }

  private applyPlaybackState(): void {
    const { isPlaying, videoId, muted, vinylFilter } = this.desired;

    if (!isPlaying || !videoId) {
      this.clearFallbackTimer();
      this.setStatus('idle');
      if (this.player && this.playerReady) {
        try {
          this.player.pauseVideo();
        } catch {
          // ignore
        }
      }
      return;
    }

    if (!this.player || !this.playerReady) {
      this.setStatus('loading');
      this.armFallbackTimer();
      return;
    }

    try {
      if (muted) {
        this.player.mute();
      } else {
        this.player.unMute();
        this.player.setVolume(vinylFilter ? 70 : 88);
      }

      if (this.loadedVideoId !== videoId) {
        this.loadedVideoId = videoId;
        this.setStatus('loading');
        this.armFallbackTimer();
        this.player.loadVideoById(videoId);
      } else {
        const state = this.player.getPlayerState?.() ?? -1;
        if (state !== 1) {
          this.setStatus('loading');
          this.armFallbackTimer();
          this.player.playVideo();
        } else {
          this.clearFallbackTimer();
          this.setStatus('playing');
        }
      }
    } catch {
      this.setStatus('fallback');
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearFallbackTimer();
    try {
      this.player?.destroy();
    } catch {
      // ignore
    }
    this.player = null;
    this.playerReady = false;
  }
}
