import { resolveDjTrackMeta, type DjRadioState, type Season } from '../shared/protocol.ts';
import {
  buildBambooBirdPhrase,
  buildBambooBreezeGust,
  computeAmbienceMix,
  pickRandomAmbienceCue,
  type AmbientCueKind,
  type BambooBirdPhrase,
  type BambooBirdSpecies,
  type BambooBreezeGustProfile,
} from './audioAmbience.ts';
import {
  computeRadioFilterParams,
  getDjTrackProfile,
  normalizeTrackIndex,
  type DjTrackIndex,
} from './djRadioConfig.ts';

export class OnsenAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outdoorFilter: BiquadFilterNode | null = null;
  private indoorGain: GainNode | null = null;
  private windBand: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private bambooLeafBand: BiquadFilterNode | null = null;
  private bambooLeafGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private waterfallGain: GainNode | null = null;
  private cicadaBedGain: GainNode | null = null;
  private cricketBedGain: GainNode | null = null;
  private radioMasterGain: GainNode | null = null;
  private radioWarmShelf: BiquadFilterNode | null = null;
  private radioToneLp: BiquadFilterNode | null = null;
  private radioRainGain: GainNode | null = null;
  private radioBreezeGain: GainNode | null = null;
  private idleBgmGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBuf: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private stepTimer = 0;
  private nextAmbientCueTimer = 2.8;
  private nextBambooBirdTimer = 0.8;
  private nextBreezeGustTimer = 1.2;
  private birdCallsTriggered = 0;
  private breezeGustsTriggered = 0;
  private lastBirdSpecies: BambooBirdSpecies | null = null;
  private djPlaying = false;
  private djTrackIndex: DjTrackIndex = 0;
  private djActiveVideoId: string | null = null;
  private youtubePlaybackActive = false;
  private djVinylFilter = false;
  private djStepTimer = 0;
  private djStepCount = 0;
  private idleBgmTimer = 0.15;
  private idleBgmStep = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.62, this.ctx.currentTime, 0.08);
    }
  }

  public setYouTubePlaybackActive(active: boolean): void {
    const next = Boolean(active);
    if (this.youtubePlaybackActive === next) return;
    this.youtubePlaybackActive = next;
    this.applyDjBusParams();
  }

  public getAudioMetrics(): {
    started: boolean;
    state: string;
    djPlaying: boolean;
    trackIndex: number;
    activeVideoId: string | null;
    youtubePlaying: boolean;
    vinylFilter: boolean;
    radioGain: number;
    bambooLeafGain: number;
    birdCallsTriggered: number;
    breezeGustsTriggered: number;
    lastBirdSpecies: BambooBirdSpecies | null;
    rms: number;
  } {
    let rms = 0;
    if (this.analyser && this.analyserBuf && this.ctx?.state === 'running') {
      this.analyser.getFloatTimeDomainData(this.analyserBuf);
      let sumSq = 0;
      for (let i = 0; i < this.analyserBuf.length; i++) {
        const s = this.analyserBuf[i];
        sumSq += s * s;
      }
      rms = Math.sqrt(sumSq / this.analyserBuf.length);
    }
    return {
      started: this.started,
      state: this.ctx?.state ?? 'uninitialized',
      djPlaying: this.djPlaying,
      trackIndex: this.djTrackIndex,
      activeVideoId: this.djActiveVideoId,
      youtubePlaying: this.youtubePlaybackActive,
      vinylFilter: this.djVinylFilter,
      radioGain: this.radioMasterGain?.gain.value ?? 0,
      bambooLeafGain: this.bambooLeafGain?.gain.value ?? 0,
      birdCallsTriggered: this.birdCallsTriggered,
      breezeGustsTriggered: this.breezeGustsTriggered,
      lastBirdSpecies: this.lastBirdSpecies,
      rms,
    };
  }

  public initAndStart(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    this.started = true;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.62;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    master.connect(analyser);
    analyser.connect(ctx.destination);
    this.masterGain = master;
    this.analyser = analyser;
    this.analyserBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));

    // Shared pink-noise buffer (3 seconds loop)
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 1.4;
    }
    this.noiseBuffer = noiseBuffer;

    // Outdoor wind + stream + nature routed through dynamic low-pass filter
    const outdoorFilter = ctx.createBiquadFilter();
    outdoorFilter.type = 'lowpass';
    outdoorFilter.frequency.value = 11500;
    outdoorFilter.Q.value = 0.7;
    outdoorFilter.connect(master);
    this.outdoorFilter = outdoorFilter;

    // 1. Bamboo Forest Breeze (dynamic gain & bandpass center per season)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windBand = ctx.createBiquadFilter();
    windBand.type = 'bandpass';
    windBand.frequency.value = 500;
    windBand.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.13;
    windSrc.connect(windBand);
    windBand.connect(windGain);
    windGain.connect(outdoorFilter);
    windSrc.start();
    this.windBand = windBand;
    this.windGain = windGain;

    // Slow wind gust LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.055;
    lfo.connect(lfoGain);
    lfoGain.connect(windGain.gain);
    lfo.start();

    // 1b. Bamboo Canopy Leaf Shimmer Bed (asynchronous gentle leaf rustle modulation)
    const leafSrc = ctx.createBufferSource();
    leafSrc.buffer = noiseBuffer;
    leafSrc.loop = true;
    const leafBand = ctx.createBiquadFilter();
    leafBand.type = 'bandpass';
    leafBand.frequency.value = 2350;
    leafBand.Q.value = 1.05;
    const bambooLeafGain = ctx.createGain();
    bambooLeafGain.gain.value = 0.055;
    leafSrc.connect(leafBand);
    leafBand.connect(bambooLeafGain);
    bambooLeafGain.connect(outdoorFilter);
    leafSrc.start(0, 0.75);
    this.bambooLeafBand = leafBand;
    this.bambooLeafGain = bambooLeafGain;

    const leafLfo = ctx.createOscillator();
    leafLfo.type = 'sine';
    leafLfo.frequency.value = 0.075;
    const leafLfoGain = ctx.createGain();
    leafLfoGain.gain.value = 0.026;
    leafLfo.connect(leafLfoGain);
    leafLfoGain.connect(bambooLeafGain.gain);
    leafLfo.start();

    const leafFreqLfo = ctx.createOscillator();
    leafFreqLfo.type = 'sine';
    leafFreqLfo.frequency.value = 0.05;
    const leafFreqLfoGain = ctx.createGain();
    leafFreqLfoGain.gain.value = 420;
    leafFreqLfo.connect(leafFreqLfoGain);
    leafFreqLfoGain.connect(leafBand.frequency);
    leafFreqLfo.start();

    // 2. Onsen Hot Spring Water Flow
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = noiseBuffer;
    waterSrc.loop = true;
    const waterLp = ctx.createBiquadFilter();
    waterLp.type = 'lowpass';
    waterLp.frequency.value = 980;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.24;
    waterSrc.connect(waterLp);
    waterLp.connect(waterGain);
    waterGain.connect(outdoorFilter);
    waterSrc.start();
    this.waterGain = waterGain;

    // 2b. Spatial Mountain Waterfall Cascade Layer (modulated by player proximity to plunge basin)
    const wfSrc = ctx.createBufferSource();
    wfSrc.buffer = noiseBuffer;
    wfSrc.loop = true;
    const wfBp = ctx.createBiquadFilter();
    wfBp.type = 'bandpass';
    wfBp.frequency.value = 1380;
    wfBp.Q.value = 0.68;
    const waterfallGain = ctx.createGain();
    waterfallGain.gain.value = 0.0;
    wfSrc.connect(wfBp);
    wfBp.connect(waterfallGain);
    waterfallGain.connect(outdoorFilter);
    wfSrc.start();
    this.waterfallGain = waterfallGain;

    // 3. Seasonal Continuous Insect Beds (Summer Daytime Cicada Bed + Warm Evening Cricket Bed)
    const cicadaSrc = ctx.createBufferSource();
    cicadaSrc.buffer = noiseBuffer;
    cicadaSrc.loop = true;
    const cicadaBp = ctx.createBiquadFilter();
    cicadaBp.type = 'bandpass';
    cicadaBp.frequency.value = 4150;
    cicadaBp.Q.value = 3.2;
    const cicadaBedGain = ctx.createGain();
    cicadaBedGain.gain.value = 0.0;
    cicadaSrc.connect(cicadaBp);
    cicadaBp.connect(cicadaBedGain);
    cicadaBedGain.connect(outdoorFilter);
    cicadaSrc.start();
    this.cicadaBedGain = cicadaBedGain;

    const cricketOsc = ctx.createOscillator();
    cricketOsc.type = 'sine';
    cricketOsc.frequency.value = 3920;
    const cricketPulse = ctx.createOscillator();
    cricketPulse.type = 'sine';
    cricketPulse.frequency.value = 6.5;
    const cricketPulseGain = ctx.createGain();
    cricketPulseGain.gain.value = 0.015;
    const cricketBedGain = ctx.createGain();
    cricketBedGain.gain.value = 0.0;
    cricketPulse.connect(cricketPulseGain);
    cricketPulseGain.connect(cricketBedGain.gain);
    cricketOsc.connect(cricketBedGain);
    cricketBedGain.connect(outdoorFilter);
    cricketOsc.start();
    cricketPulse.start();
    this.cricketBedGain = cricketBedGain;

    // 4. Indoor Bathhouse Warm Echo Layer (gains subtle presence when enclosed)
    const indoorGain = ctx.createGain();
    indoorGain.gain.value = 0.02;
    indoorGain.connect(master);
    this.indoorGain = indoorGain;

    const dripSrc = ctx.createBufferSource();
    dripSrc.buffer = noiseBuffer;
    dripSrc.loop = true;
    const dripFilter = ctx.createBiquadFilter();
    dripFilter.type = 'lowpass';
    dripFilter.frequency.value = 340;
    dripSrc.connect(dripFilter);
    dripFilter.connect(indoorGain);
    dripSrc.start();

    // 5. Mountain Radio Lo-Fi DJ Bus (warm peak EQ + vinyl low-pass filter + track atmospheric beds)
    const radioMasterGain = ctx.createGain();
    radioMasterGain.gain.value = 0.0;
    const radioWarmShelf = ctx.createBiquadFilter();
    radioWarmShelf.type = 'peaking';
    radioWarmShelf.frequency.value = 420;
    radioWarmShelf.Q.value = 0.8;
    radioWarmShelf.gain.value = 0.6;
    const radioToneLp = ctx.createBiquadFilter();
    radioToneLp.type = 'lowpass';
    radioToneLp.frequency.value = 5400;
    radioToneLp.Q.value = 0.9;

    radioWarmShelf.connect(radioToneLp);
    radioToneLp.connect(radioMasterGain);
    radioMasterGain.connect(master);
    this.radioMasterGain = radioMasterGain;
    this.radioWarmShelf = radioWarmShelf;
    this.radioToneLp = radioToneLp;

    // Radio rain bed (for 《竹林夜雨 · Lo-Fi》)
    const rRainSrc = ctx.createBufferSource();
    rRainSrc.buffer = noiseBuffer;
    rRainSrc.loop = true;
    const rRainHp = ctx.createBiquadFilter();
    rRainHp.type = 'highpass';
    rRainHp.frequency.value = 1100;
    const radioRainGain = ctx.createGain();
    radioRainGain.gain.value = 0.0;
    rRainSrc.connect(rRainHp);
    rRainHp.connect(radioRainGain);
    radioRainGain.connect(radioWarmShelf);
    rRainSrc.start();
    this.radioRainGain = radioRainGain;

    // Radio pine breeze bed (for 《山风松涛 · Ambient》)
    const rBreezeSrc = ctx.createBufferSource();
    rBreezeSrc.buffer = noiseBuffer;
    rBreezeSrc.loop = true;
    const rBreezeBp = ctx.createBiquadFilter();
    rBreezeBp.type = 'bandpass';
    rBreezeBp.frequency.value = 460;
    rBreezeBp.Q.value = 1.2;
    const radioBreezeGain = ctx.createGain();
    radioBreezeGain.gain.value = 0.0;
    rBreezeSrc.connect(rBreezeBp);
    rBreezeBp.connect(radioBreezeGain);
    radioBreezeGain.connect(radioWarmShelf);
    rBreezeSrc.start();
    this.radioBreezeGain = radioBreezeGain;

    // 6. Gentle Courtyard Idle Ryokan BGM Bus (plays softly when nobody is on the DJ booth)
    const idleBgmGain = ctx.createGain();
    idleBgmGain.gain.value = this.djPlaying ? 0.0 : 0.46;
    idleBgmGain.connect(master);
    this.idleBgmGain = idleBgmGain;

    this.applyDjBusParams();
  }

  private applyDjBusParams(): void {
    if (!this.ctx || !this.radioMasterGain || !this.radioToneLp || !this.radioWarmShelf) return;
    const now = this.ctx.currentTime;
    const synthProfileIdx = this.djActiveVideoId ? 0 : this.djTrackIndex;
    const profile = getDjTrackProfile(synthProfileIdx);
    const filter = computeRadioFilterParams(synthProfileIdx, this.djVinylFilter);
    const useSynthFallback = this.djPlaying && (!this.djActiveVideoId || !this.youtubePlaybackActive);

    this.radioMasterGain.gain.setTargetAtTime(useSynthFallback ? 0.96 : 0.0, now, useSynthFallback ? 0.03 : 0.16);
    this.radioToneLp.frequency.setTargetAtTime(filter.cutoffHz, now, 0.18);
    this.radioWarmShelf.gain.setTargetAtTime(filter.warmBoostDb, now, 0.18);
    this.radioRainGain?.gain.setTargetAtTime(useSynthFallback ? profile.rainBedGain * 0.65 : 0.0, now, 0.35);
    this.radioBreezeGain?.gain.setTargetAtTime(useSynthFallback ? profile.breezeBedGain * 0.65 : 0.0, now, 0.35);
    this.idleBgmGain?.gain.setTargetAtTime(this.djPlaying ? 0.0 : 0.46, now, 0.12);
  }

  public syncDjState(state: DjRadioState): void {
    const nextTrack = normalizeTrackIndex(state.trackIndex);
    const meta = resolveDjTrackMeta(state);
    const changedTrack =
      nextTrack !== this.djTrackIndex ||
      meta.activeVideoId !== this.djActiveVideoId ||
      (!this.djPlaying && state.isPlaying);
    this.djPlaying = Boolean(state.isPlaying);
    this.djTrackIndex = nextTrack;
    this.djActiveVideoId = meta.activeVideoId;
    this.djVinylFilter = Boolean(state.vinylFilter);
    if (!this.djPlaying || !this.djActiveVideoId) {
      this.youtubePlaybackActive = false;
    }
    if (changedTrack) {
      this.djStepTimer = 0.0;
      this.djStepCount = 0;
    }
    this.applyDjBusParams();
  }

  /**
   * Smoothly muffles outdoor wind/water via low-pass filter when player is inside
   * the Indoor Hinoki Bathhouse with Shoji doors closed; opens immediately when doors open.
   */
  public updateAcousticEnvironment(isIndoors: boolean, shojiOpen: boolean): void {
    if (!this.ctx || !this.outdoorFilter || !this.indoorGain) return;
    const now = this.ctx.currentTime;
    const muffled = isIndoors && !shojiOpen;
    this.outdoorFilter.frequency.setTargetAtTime(muffled ? 410 : 11500, now, 0.22);
    this.indoorGain.gain.setTargetAtTime(isIndoors ? (shojiOpen ? 0.08 : 0.18) : 0.015, now, 0.22);
  }

  /**
   * Dynamically mixes wind, hot spring flow, seasonal insect beds, indoor muffling,
   * and triggers randomized seasonal/time nature cues (spring birdsong, summer cicadas,
   * nocturnal crickets, autumn foliage rustles, winter wind gusts, distant owls).
   */
  public updateAmbientMix(
    dt: number,
    season: Season,
    gameHour: number,
    isIndoors: boolean,
    shojiOpen: boolean,
    waterfallAtten = 0,
  ): void {
    if (!this.ctx || !this.outdoorFilter || !this.indoorGain) return;
    const now = this.ctx.currentTime;
    const mix = computeAmbienceMix(season, gameHour, isIndoors, shojiOpen);
    const noiseDuck = this.djPlaying ? 0.44 : 0.65;

    this.outdoorFilter.frequency.setTargetAtTime(mix.outdoorCutoffHz, now, 0.25);
    this.indoorGain.gain.setTargetAtTime(mix.indoorGain * noiseDuck, now, 0.25);
    this.windGain?.gain.setTargetAtTime(mix.windGain * noiseDuck, now, 0.45);
    this.windBand?.frequency.setTargetAtTime(mix.windFreqHz, now, 0.6);
    this.bambooLeafGain?.gain.setTargetAtTime(mix.bambooLeafGain * noiseDuck, now, 0.55);
    this.bambooLeafBand?.frequency.setTargetAtTime(
      season === 'autumn' ? 2650 : season === 'winter' ? 2800 : 2280,
      now,
      0.8,
    );
    this.waterGain?.gain.setTargetAtTime(mix.waterGain * noiseDuck, now, 0.45);
    const clampedWf = Math.max(0, Math.min(1, waterfallAtten));
    const wfFloor = isIndoors && !shojiOpen ? 0.04 : 0.22;
    this.waterfallGain?.gain.setTargetAtTime(clampedWf * wfFloor * noiseDuck, now, 0.28);
    this.cicadaBedGain?.gain.setTargetAtTime(mix.cicadaBedGain * noiseDuck, now, 0.8);
    this.cricketBedGain?.gain.setTargetAtTime(mix.cricketBedGain * noiseDuck, now, 0.8);

    if (this.muted || this.ctx.state !== 'running') return;

    this.nextAmbientCueTimer -= dt;
    if (this.nextAmbientCueTimer <= 0) {
      const span = Math.max(0.5, mix.cueMaxIntervalSec - mix.cueMinIntervalSec);
      this.nextAmbientCueTimer = mix.cueMinIntervalSec + Math.random() * span;
      const cue = pickRandomAmbienceCue(season, gameHour);
      if (cue) {
        this.playAmbientCue(cue, season, gameHour);
      }
    }

    // Randomized bamboo grove songbird synthesizer (dawn through twilight)
    this.nextBambooBirdTimer -= dt;
    if (this.nextBambooBirdTimer <= 0) {
      const phrase = buildBambooBirdPhrase(season, gameHour);
      if (phrase) {
        const span = Math.max(0.6, phrase.maxIntervalSec - phrase.minIntervalSec);
        this.nextBambooBirdTimer = phrase.minIntervalSec + Math.random() * span;
        this.playBambooBirdPhrase(phrase);
      } else {
        this.nextBambooBirdTimer = 6.0;
      }
    }

    // Randomized sweeping bamboo breeze gusts across all seasons/hours
    this.nextBreezeGustTimer -= dt;
    if (this.nextBreezeGustTimer <= 0) {
      const gust = buildBambooBreezeGust(season, gameHour);
      const span = Math.max(0.8, gust.nextMaxIntervalSec - gust.nextMinIntervalSec);
      this.nextBreezeGustTimer = gust.nextMinIntervalSec + Math.random() * span;
      this.playBambooBreezeGust(gust);
    }

    if (this.djPlaying) {
      this.updateDjSynth(dt);
    } else {
      this.updateIdleBgm(dt);
    }
  }

  private updateIdleBgm(dt: number): void {
    if (this.djPlaying || !this.ctx || !this.idleBgmGain || this.muted || this.ctx.state !== 'running') {
      return;
    }
    this.idleBgmTimer -= dt;
    if (this.idleBgmTimer > 0) return;
    this.idleBgmTimer += 0.68;

    const step = this.idleBgmStep++;
    const barStep = step % 8;
    const now = this.ctx.currentTime;

    const padChords = [
      [293.66, 369.99, 440.0, 587.33], // Dmaj7/9 open
      [246.94, 329.63, 440.0, 587.33], // Bm11
      [196.0, 293.66, 369.99, 493.88], // Gmaj7
      [220.0, 293.66, 329.63, 440.0], // A6sus4
    ];
    const kotoPhrase: Array<number | null> = [587.33, 659.25, 493.88, null, 440.0, 587.33, 739.99, null];
    const chord = padChords[Math.floor(step / 8) % padChords.length];

    if (barStep === 0) {
      chord.forEach((f, idx) => {
        if (!this.ctx || !this.idleBgmGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.04);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 5.1);
        osc.connect(g);
        g.connect(this.idleBgmGain);
        osc.start(now + idx * 0.04);
        osc.stop(now + 5.2);
      });
    }

    const note = kotoPhrase[barStep];
    if (note) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note, now);
      const over = this.ctx.createOscillator();
      over.type = 'sine';
      over.frequency.setValueAtTime(note * 2, now);
      const overG = this.ctx.createGain();
      overG.gain.setValueAtTime(0.22, now);
      overG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      osc.connect(g);
      over.connect(overG);
      overG.connect(g);
      g.connect(this.idleBgmGain);
      osc.start(now);
      over.start(now);
      osc.stop(now + 1.6);
      over.stop(now + 1.6);
    }
  }

  private updateDjSynth(dt: number): void {
    if (!this.djPlaying || !this.ctx || !this.radioWarmShelf || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const synthIdx = this.djActiveVideoId ? 0 : this.djTrackIndex;
    const profile = getDjTrackProfile(synthIdx);
    const filterParams = computeRadioFilterParams(synthIdx, this.djVinylFilter);

    this.djStepTimer -= dt;
    if (this.djStepTimer > 0) return;
    this.djStepTimer += profile.stepIntervalSec;

    // When YouTube audio is actively playing in the browser, only emit occasional tactile vinyl crackle if filter is ON
    if (this.djActiveVideoId && this.youtubePlaybackActive) {
      if (this.djVinylFilter && Math.random() < 0.45) {
        this.triggerVinylCracklePop(this.ctx.currentTime + Math.random() * 0.1, true);
      }
      return;
    }

    const step = this.djStepCount++;
    const barStep = step % 8;
    const chordIdx = Math.floor(step / 8) % profile.chords.length;
    const now = this.ctx.currentTime;

    // 1. Optional warm vinyl dust crackle pop
    if (filterParams.crackleActivity > 0 && Math.random() < filterParams.crackleActivity) {
      this.triggerVinylCracklePop(now + Math.random() * 0.14);
    }

    // 2. Track-specific synthesizer voice triggering (rich presence across every beat)
    if (synthIdx === 0) {
      // Track 0 / Custom YouTube EDM 132 BPM Fallback Groove: Four-on-the-floor kick + offbeat bass + bright synth lead
      if (barStep % 2 === 0) {
        this.playSoftKick(now);
      } else {
        this.playAcousticBass(profile.bassNotes[chordIdx], now, profile.stepIntervalSec * 0.9, 0.36);
        this.playClosedHat(now, 0.095);
      }
      if (barStep === 0 || barStep === 4) {
        this.playRhodesChord(profile.chords[chordIdx], now, profile.stepIntervalSec * 2.2, 0.11);
      }
      if (barStep === 2 || barStep === 6) {
        this.playBrushSnare(now, 0.16);
      }
      const mel = profile.melodyNotes[barStep];
      if (mel) {
        this.playRhodesNote(mel, now, 0.34, 0.22);
      }
    } else if (synthIdx === 1) {
      // 《竹林夜雨 · Lo-Fi》: Lush Rhodes chords + sub bass + lazy boom-bap + soft melody
      if (barStep === 0) {
        this.playRhodesChord(profile.chords[chordIdx], now, profile.stepIntervalSec * 7.8, 0.135);
        this.playAcousticBass(profile.bassNotes[chordIdx], now, profile.stepIntervalSec * 3.8, 0.32);
        this.playSoftKick(now);
      } else if (barStep === 3) {
        this.playSoftKick(now + 0.02); // Lazy swung kick
      } else if (barStep === 4) {
        this.playAcousticBass(profile.bassNotes[chordIdx], now, profile.stepIntervalSec * 3.6, 0.28);
      } else if (barStep === 5) {
        this.playRhodesChord(profile.chords[chordIdx], now, profile.stepIntervalSec * 2.8, 0.075);
      }
      if (barStep === 2 || barStep === 6) {
        this.playBrushSnare(now, 0.18);
      }
      if (barStep % 2 === 1) {
        this.playClosedHat(now + 0.015, 0.085);
      }
      const mel = profile.melodyNotes[barStep];
      if (mel) {
        this.playRhodesNote(mel, now + 0.01, 0.65, 0.21);
      }
    } else if (synthIdx === 2) {
      // 《汤烟月影 · Jazz》: Upright walking bass + warm chords + wind-chime jazz sparkles
      if (barStep === 0 || barStep === 4) {
        this.playRhodesChord(profile.chords[chordIdx], now, profile.stepIntervalSec * 4.2, barStep === 0 ? 0.12 : 0.085);
      }
      if (barStep % 2 === 0) {
        const chord = profile.chords[chordIdx];
        const walkFreq = barStep === 0 ? profile.bassNotes[chordIdx] : chord[(barStep / 2) % chord.length] * 0.5;
        this.playAcousticBass(walkFreq, now, 0.48, 0.34);
        this.playClosedHat(now, 0.08);
      } else if (barStep === 3 || barStep === 7) {
        this.playClosedHat(now + 0.03, 0.065); // Swung ride brush
      }
      const mel = profile.melodyNotes[barStep];
      if (mel) {
        this.playWindChimeJazzNote(mel, now, 1.05);
      }
    } else if (synthIdx === 3) {
      // 《山风松涛 · Ambient》: Deep warm pad drone + root bass + ethereal Shakuhachi harmonics
      if (barStep === 0 || barStep === 4) {
        this.playAmbientDrone(profile.chords[chordIdx], now, profile.stepIntervalSec * 5.5);
      }
      if (barStep === 0) {
        this.playAcousticBass(profile.bassNotes[chordIdx] * 2, now, profile.stepIntervalSec * 7.2, 0.22);
      }
      const mel = profile.melodyNotes[barStep];
      if (mel) {
        this.playShakuhachiNote(mel, now, 1.65);
      }
    } else {
      // 《落樱微醺 · Chill》: Warm pad chords + Lo-Fi pulse + sparkling music-box arpeggio
      if (barStep === 0) {
        this.playRhodesChord(profile.chords[chordIdx], now, profile.stepIntervalSec * 7.5, 0.11);
        this.playSoftKick(now);
        this.playAcousticBass(profile.bassNotes[chordIdx] * 2, now, profile.stepIntervalSec * 4.2, 0.28);
      } else if (barStep === 4) {
        this.playBrushSnare(now, 0.14);
        this.playAcousticBass(profile.bassNotes[chordIdx] * 2, now, profile.stepIntervalSec * 3.5, 0.22);
      }
      const mel = profile.melodyNotes[barStep];
      if (mel) {
        this.playMusicBoxNote(mel, now, 0.85);
      }
    }
  }

  private triggerVinylCracklePop(t: number, directToMaster = false): void {
    const dest = directToMaster ? this.masterGain : this.radioWarmShelf;
    if (!this.ctx || !dest || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2600 + Math.random() * 2200, t);
    hp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime((directToMaster ? 0.032 : 0.065) + Math.random() * 0.03, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 2.2, 0.04);
  }

  private playRhodesNote(freq: number, t: number, dur: number, amp = 0.16): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const overtone = this.ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t);
    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.24, t);
    overGain.gain.exponentialRampToValueAtTime(0.01, t + Math.min(0.28, dur));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    overtone.connect(overGain);
    overGain.connect(g);
    g.connect(this.radioWarmShelf);
    osc.start(t);
    overtone.start(t);
    osc.stop(t + dur + 0.05);
    overtone.stop(t + dur + 0.05);
  }

  private playRhodesChord(freqs: readonly number[], t: number, dur: number, perVoiceAmp = 0.13): void {
    freqs.forEach((f, idx) => {
      this.playRhodesNote(f, t + idx * 0.02, dur, perVoiceAmp);
    });
  }

  private playSoftKick(t: number): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g);
    g.connect(this.radioWarmShelf);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  private playBrushSnare(t: number, amp = 0.17): void {
    if (!this.ctx || !this.radioWarmShelf || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, t);
    bp.Q.value = 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.radioWarmShelf);
    src.start(t, Math.random() * 1.5, 0.17);
  }

  private playClosedHat(t: number, amp = 0.08): void {
    if (!this.ctx || !this.radioWarmShelf || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.radioWarmShelf);
    src.start(t, Math.random() * 1.8, 0.07);
  }

  private playAcousticBass(freq: number, t: number, dur: number, amp = 0.32): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.radioWarmShelf);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  private playWindChimeJazzNote(freq: number, t: number, dur: number): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    [1, 2.0].forEach((mult, idx) => {
      if (!this.ctx || !this.radioWarmShelf) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.19 : 0.075, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (idx === 0 ? 1 : 0.55));
      osc.connect(g);
      g.connect(this.radioWarmShelf);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }

  private playAmbientDrone(freqs: readonly number[], t: number, dur: number): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    freqs.forEach((f) => {
      if (!this.ctx || !this.radioWarmShelf) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.115, t + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.radioWarmShelf);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    });
  }

  private playShakuhachiNote(freq: number, t: number, dur: number): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    // Expressive Shakuhachi upward pitch-bend scoop
    osc.frequency.setValueAtTime(freq * 0.94, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.radioWarmShelf);
    osc.start(t);
    osc.stop(t + dur + 0.08);

    // Subtle airy breath layer
    if (this.noiseBuffer) {
      const breath = this.ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq * 1.4, t);
      bp.Q.value = 4.0;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0005, t);
      bg.gain.linearRampToValueAtTime(0.058, t + 0.14);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.75);
      breath.connect(bp);
      bp.connect(bg);
      bg.connect(this.radioWarmShelf);
      breath.start(t, Math.random() * 1.5, dur);
    }
  }

  private playMusicBoxNote(freq: number, t: number, dur: number): void {
    if (!this.ctx || !this.radioWarmShelf) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2, t);
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const subG = this.ctx.createGain();
    subG.gain.value = 0.42;
    osc.connect(g);
    sub.connect(subG);
    subG.connect(g);
    g.connect(this.radioWarmShelf);
    osc.start(t);
    sub.start(t);
    osc.stop(t + dur + 0.04);
    sub.stop(t + dur + 0.04);
  }

  private createPanNode(pan: number): AudioNode | null {
    if (!this.ctx || !this.outdoorFilter) return null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(this.outdoorFilter);
      return panner;
    }
    return this.outdoorFilter;
  }

  public playBambooBirdPhrase(phrase: BambooBirdPhrase): void {
    if (!this.ctx || !this.outdoorFilter || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dest = this.createPanNode(phrase.pan) ?? this.outdoorFilter;
    this.birdCallsTriggered += 1;
    this.lastBirdSpecies = phrase.species;

    phrase.notes.forEach((note) => {
      if (!this.ctx) return;
      const t = now + note.delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, note.f1), t + note.dur);

      // Subtle harmonic shimmer (soft second partial) for natural avian timbre
      const over = this.ctx.createOscillator();
      over.type = 'sine';
      over.frequency.setValueAtTime(note.f0 * 2.0, t);
      over.frequency.exponentialRampToValueAtTime(Math.max(160, note.f1 * 2.0), t + note.dur);
      const overGain = this.ctx.createGain();
      overGain.gain.value = 0.14;

      if (note.vibratoHz && note.vibratoDepthHz) {
        const vib = this.ctx.createOscillator();
        vib.type = 'sine';
        vib.frequency.setValueAtTime(note.vibratoHz, t);
        const vibGain = this.ctx.createGain();
        vibGain.gain.setValueAtTime(note.vibratoDepthHz, t);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);
        vib.start(t);
        vib.stop(t + note.dur + 0.04);
      }

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0004, t);
      env.gain.linearRampToValueAtTime(note.peakAmp, t + Math.min(0.032, note.dur * 0.28));
      env.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

      osc.connect(env);
      over.connect(overGain);
      overGain.connect(env);
      env.connect(dest);
      osc.start(t);
      over.start(t);
      osc.stop(t + note.dur + 0.04);
      over.stop(t + note.dur + 0.04);

      if (note.breathRatio && this.noiseBuffer) {
        const bSrc = this.ctx.createBufferSource();
        bSrc.buffer = this.noiseBuffer;
        bSrc.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(note.f0 * 1.15, t);
        bp.Q.value = 5.0;
        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.0003, t);
        bg.gain.linearRampToValueAtTime(note.peakAmp * note.breathRatio, t + 0.04);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + note.dur * 0.9);
        bSrc.connect(bp);
        bp.connect(bg);
        bg.connect(dest);
        bSrc.start(t, Math.random() * 1.5);
        bSrc.stop(t + note.dur + 0.04);
      }
    });
  }

  public playBambooBreezeGust(gust: BambooBreezeGustProfile): void {
    if (!this.ctx || !this.outdoorFilter || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    const dur = gust.durationSec;
    this.breezeGustsTriggered += 1;

    let dest: AudioNode = this.outdoorFilter;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(gust.panStart, now);
      panner.pan.linearRampToValueAtTime(gust.panEnd, now + dur);
      panner.connect(this.outdoorFilter);
      dest = panner;
    }

    // Layer 1: Smooth mountain valley air swell
    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    airSrc.loop = true;
    const airBp = this.ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.frequency.setValueAtTime(gust.airLowHz, now);
    airBp.frequency.exponentialRampToValueAtTime(gust.airPeakHz, now + dur * 0.42);
    airBp.frequency.exponentialRampToValueAtTime(gust.airLowHz * 0.9, now + dur);
    airBp.Q.value = 0.85;
    const airEnv = this.ctx.createGain();
    airEnv.gain.setValueAtTime(0.0006, now);
    airEnv.gain.linearRampToValueAtTime(gust.airGain, now + dur * 0.36);
    airEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    airSrc.connect(airBp);
    airBp.connect(airEnv);
    airEnv.connect(dest);
    airSrc.start(now, Math.random() * 1.6);
    airSrc.stop(now + dur + 0.08);

    // Layer 2: Upper bamboo foliage shimmer rustle (slightly delayed crest)
    const leafSrc = this.ctx.createBufferSource();
    leafSrc.buffer = this.noiseBuffer;
    leafSrc.loop = true;
    const leafBp = this.ctx.createBiquadFilter();
    leafBp.type = 'bandpass';
    leafBp.frequency.setValueAtTime(gust.leafLowHz, now);
    leafBp.frequency.exponentialRampToValueAtTime(gust.leafPeakHz, now + dur * 0.52);
    leafBp.frequency.exponentialRampToValueAtTime(gust.leafLowHz * 0.88, now + dur);
    leafBp.Q.value = 1.25;
    const leafEnv = this.ctx.createGain();
    leafEnv.gain.setValueAtTime(0.0004, now);
    leafEnv.gain.linearRampToValueAtTime(gust.leafGain, now + dur * 0.48);
    leafEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    leafSrc.connect(leafBp);
    leafBp.connect(leafEnv);
    leafEnv.connect(dest);
    leafSrc.start(now, Math.random() * 1.6);
    leafSrc.stop(now + dur + 0.08);

    // Layer 3: Subtle hollow bamboo culm wind resonance
    const resSrc = this.ctx.createBufferSource();
    resSrc.buffer = this.noiseBuffer;
    resSrc.loop = true;
    const resBp = this.ctx.createBiquadFilter();
    resBp.type = 'bandpass';
    resBp.frequency.setValueAtTime(gust.bambooResonanceHz, now);
    resBp.frequency.linearRampToValueAtTime(gust.bambooResonanceHz * 1.12, now + dur * 0.5);
    resBp.frequency.linearRampToValueAtTime(gust.bambooResonanceHz * 0.94, now + dur);
    resBp.Q.value = 8.5;
    const resEnv = this.ctx.createGain();
    resEnv.gain.setValueAtTime(0.0003, now);
    resEnv.gain.linearRampToValueAtTime(gust.bambooResonanceGain, now + dur * 0.44);
    resEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    resSrc.connect(resBp);
    resBp.connect(resEnv);
    resEnv.connect(dest);
    resSrc.start(now, Math.random() * 1.6);
    resSrc.stop(now + dur + 0.08);
  }

  private playAmbientCue(cue: AmbientCueKind, season: Season = 'spring', gameHour = 10): void {
    if (!this.ctx || !this.outdoorFilter || this.muted) return;
    const now = this.ctx.currentTime;

    if (cue === 'spring_bird') {
      const phrase = buildBambooBirdPhrase(season, gameHour);
      if (phrase) {
        this.playBambooBirdPhrase(phrase);
      }
    } else if (cue === 'summer_cicada') {
      // Rhythmic Japanese Minminzemi / summer cicada trill burst
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3850 + Math.random() * 700, now);
      bp.Q.value = 5.5;

      const carrier = this.ctx.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.value = 4320 + Math.random() * 340;
      const cGain = this.ctx.createGain();
      cGain.gain.value = 0.014;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0005, now);
      // 4 rhythmic "min-min-min-miiin" pulses
      for (let p = 0; p < 4; p++) {
        const pt = now + p * 0.24;
        env.gain.linearRampToValueAtTime(0.055, pt + 0.06);
        env.gain.linearRampToValueAtTime(p === 3 ? 0.042 : 0.015, pt + 0.20);
      }
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

      src.connect(bp);
      bp.connect(env);
      carrier.connect(cGain);
      cGain.connect(env);
      env.connect(this.outdoorFilter);

      src.start(now, Math.random());
      src.stop(now + 1.7);
      carrier.start(now);
      carrier.stop(now + 1.7);
    } else if (cue === 'night_cricket') {
      // Delicate Suzumushi bell-cricket crystalline pulses
      const freq = 4250 + Math.random() * 380;
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.13;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.036, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
        osc.connect(g);
        g.connect(this.outdoorFilter);
        osc.start(t);
        osc.stop(t + 0.11);
      }
    } else if (cue === 'autumn_rustle' || cue === 'winter_gust') {
      // Crisp bamboo/maple foliage rustle or sweeping winter pine gust
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const isWinter = cue === 'winter_gust';
      bp.frequency.setValueAtTime(isWinter ? 360 : 1200, now);
      bp.frequency.linearRampToValueAtTime(isWinter ? 920 : 2100, now + 0.65);
      bp.frequency.linearRampToValueAtTime(isWinter ? 310 : 950, now + 1.6);
      bp.Q.value = isWinter ? 1.4 : 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(isWinter ? 0.11 : 0.065, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.outdoorFilter);
      src.start(now, Math.random() * 1.2);
      src.stop(now + 1.7);
    } else if (cue === 'night_owl') {
      // Soft distant nocturnal owl hoot ("hooo... hooo")
      [0, 0.55].forEach((delay, idx) => {
        if (!this.ctx || !this.outdoorFilter) return;
        const t = now + delay;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 310 : 285, t);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 275 : 250, t + 0.36);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.045, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        osc.connect(g);
        g.connect(this.outdoorFilter);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    }
  }

  public playShishiOdoshiClack(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Hollow bamboo knock (dual woody sine partials)
    [420, 790].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.24 : 0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  public playTempleBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Authentic Bonsho bronze bell partials with long meditative decay
    const partials: Array<[number, number, number]> = [
      [110, 0.36, 5.8],
      [220, 0.22, 4.6],
      [277, 0.14, 3.8],
      [440, 0.09, 2.9],
      [587, 0.05, 1.8],
    ];
    partials.forEach(([freq, amp, dur]) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.1);
    });
  }

  public playShojiSlide(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(195, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playOmikujiRattle(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640 + i * 75, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  public playWaterPour(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.72);
      bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.12);
      g.gain.linearRampToValueAtTime(0.28, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now + 0.1, Math.random() * 1.2);
      src.stop(now + 0.95);
    }
  }

  public playSakeSip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Delicate ceramic cup clink + warm pleasant chime
    [1520, 2280].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.11 : 0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    });
    const warm = this.ctx.createOscillator();
    warm.type = 'triangle';
    warm.frequency.setValueAtTime(392, now + 0.18);
    warm.frequency.exponentialRampToValueAtTime(523, now + 0.45);
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.001, now + 0.18);
    wg.gain.linearRampToValueAtTime(0.08, now + 0.25);
    wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    warm.connect(wg);
    wg.connect(this.masterGain);
    warm.start(now + 0.18);
    warm.stop(now + 0.68);
  }

  public playYuzuSniff(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Gentle airy citrus chime + soft return water droplet at +0.9s
    const chime = this.ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(587, now + 0.08);
    chime.frequency.exponentialRampToValueAtTime(784, now + 0.42);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.08);
    cg.gain.linearRampToValueAtTime(0.075, now + 0.18);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    chime.connect(cg);
    cg.connect(this.masterGain);
    chime.start(now + 0.08);
    chime.stop(now + 0.75);

    const drop = this.ctx.createOscillator();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(420, now + 0.92);
    drop.frequency.exponentialRampToValueAtTime(760, now + 1.02);
    const dg = this.ctx.createGain();
    dg.gain.setValueAtTime(0.09, now + 0.92);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);
    drop.connect(dg);
    dg.connect(this.masterGain);
    drop.start(now + 0.92);
    drop.stop(now + 1.15);
  }

  public playWaterSplash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.38);
      bp.Q.value = 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now, Math.random() * 1.5);
      src.stop(now + 0.45);
    }

    for (let i = 0; i < 3; i++) {
      const t = now + 0.04 + i * 0.06;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340 + i * 110, t);
      osc.frequency.exponentialRampToValueAtTime(680 + i * 90, t + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  public playLanternRelease(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [528, 792].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.06, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.65);
    });
  }

  public playWindChime(chimeIndex = 0, volumeScale = 1.0): void {
    if (!this.ctx || !this.masterGain || this.muted || volumeScale <= 0.02) return;
    const now = this.ctx.currentTime;
    const gainScale = Math.max(0.12, Math.min(1.1, volumeScale));

    // Pentatonic Edo-furin glass bell fundamentals (E6, G6, A6, B6, D7, E7, G7)
    const pentatonicBases = [1318.5, 1568.0, 1760.0, 1975.5, 2349.3, 2637.0, 3136.0];
    const baseFreq = pentatonicBases[((chimeIndex % pentatonicBases.length) + pentatonicBases.length) % pentatonicBases.length];
    const shimmer = 0.992 + Math.random() * 0.016;
    const partials: Array<[number, number, number, number]> = [
      [baseFreq * shimmer, 0.105 * gainScale, 2.05, 0.0],
      [baseFreq * 2.01 * shimmer, 0.068 * gainScale, 1.55, 0.008],
      [baseFreq * 2.76 * shimmer, 0.038 * gainScale, 1.05, 0.014],
      [baseFreq * 3.98 * shimmer, 0.02 * gainScale, 0.68, 0.06],
    ];
    partials.forEach(([freq, amp, dur, delay]) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0004, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });

    // Subtle mountain breeze breath only when full or medium-close chime plays
    if (this.noiseBuffer && gainScale >= 0.35 && Math.random() < 0.55) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.linearRampToValueAtTime(820 + Math.random() * 180, now + 0.52);
      bp.frequency.linearRampToValueAtTime(360, now + 1.35);
      bp.Q.value = 1.1;
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0008, now);
      wg.gain.linearRampToValueAtTime(0.08 * gainScale, now + 0.32);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);
      src.connect(bp);
      bp.connect(wg);
      wg.connect(this.masterGain);
      src.start(now, Math.random() * 1.4);
      src.stop(now + 1.42);
    }
  }

  public playTeaSip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523, now);
    osc.frequency.exponentialRampToValueAtTime(659, now + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  public playScrubStroke(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150 + Math.random() * 260, now);
      bp.frequency.exponentialRampToValueAtTime(1850 + Math.random() * 240, now + 0.16);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now, Math.random() * 1.4);
      src.stop(now + 0.24);
    }
  }

  public playScrubComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playEggTapAndEat(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp eggshell double-tap + warm satisfied pentatonic chime
    [0, 0.14].forEach((delay, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 1180 : 1420, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.045);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.06);
    });

    [523.25, 659.25].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.34 + idx * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playDuckSqueak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Playful dual-chirp rubber duck squeak
    [0, 0.12].forEach((delay, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const base = idx === 0 ? 780 : 880;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.42, t + 0.035);
      osc.frequency.exponentialRampToValueAtTime(base * 0.86, t + 0.095);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playEmoteChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [659.25, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playStampUnlock(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft wooden hanko press + clear two-note celebration chime
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(82, now + 0.075);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.16, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.1);

    [587.33, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.08 + idx * 0.08;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playPhotoShutter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      [0, 0.055].forEach((offset, idx) => {
        if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
        const t = now + offset;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = idx === 0 ? 3200 : 2400;
        hp.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.1, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.masterGain);
        src.start(t, Math.random() * 1.2);
        src.stop(t + 0.042);
      });
    }
    [880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.09 + idx * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playWaypointChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public updateFootstep(dt: number, moving: boolean, isWading: boolean): void {
    if (!moving || !this.ctx || !this.masterGain || this.muted) {
      this.stepTimer = 0;
      return;
    }
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.stepTimer = isWading ? 0.52 : 0.36;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isWading ? 260 + Math.random() * 60 : 120 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(isWading ? 130 : 75, now + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isWading ? 0.06 : 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }
}
