import { DJ_TRACKS } from '../shared/protocol.ts';

export type DjTrackIndex = 0 | 1 | 2 | 3 | 4;

export interface DjTrackSynthProfile {
  index: DjTrackIndex;
  title: string;
  bpm: number;
  stepIntervalSec: number;
  chords: readonly (readonly number[])[];
  bassNotes: readonly number[];
  melodyNotes: readonly (number | null)[];
  rainBedGain: number;
  breezeBedGain: number;
  crackleRate: number;
  defaultCutoffHz: number;
}

export const VINYL_FILTER_CUTOFF_HZ = 1850;
export const VINYL_FILTER_WARM_GAIN_DB = 3.8;
export const CLEAN_RADIO_CUTOFF_HZ = 13500;

export const DJ_TRACK_PROFILES: readonly DjTrackSynthProfile[] = [
  // 0: 🔥 佛祖 Handsome · DJ38SUN (YouTube) — 132 BPM EDM Synth Fallback Groove if iframe is muted/blocked
  {
    index: 0,
    title: DJ_TRACKS[0].title,
    bpm: 132,
    stepIntervalSec: 60 / 132 / 2, // 8th-note EDM groove (~0.227s)
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    bassNotes: [73.42, 58.27, 65.41, 55.0],
    melodyNotes: [587.33, null, 698.46, 587.33, 880.0, null, 783.99, 659.25],
    rainBedGain: 0.0,
    breezeBedGain: 0.0,
    crackleRate: 0.02,
    defaultCutoffHz: 9600,
  },
  // 1: 《竹林夜雨 · Lo-Fi》 — Electric piano chords + lazy boom-bap + soft rain noise
  {
    index: 1,
    title: DJ_TRACKS[1].title,
    bpm: 80,
    stepIntervalSec: 60 / 80 / 2, // 8th-note grid (~0.375s)
    chords: [
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
      [196.0, 246.94, 293.66, 329.63, 440.0], // G6
    ],
    bassNotes: [130.81, 110.0, 87.31, 98.0],
    melodyNotes: [659.25, null, 587.33, 523.25, null, 493.88, 587.33, null],
    rainBedGain: 0.085,
    breezeBedGain: 0.0,
    crackleRate: 0.16,
    defaultCutoffHz: 5200,
  },
  // 2: 《汤烟月影 · Jazz》 — Warm upright acoustic bass + gentle wind-chime jazz melody
  {
    index: 2,
    title: DJ_TRACKS[2].title,
    bpm: 92,
    stepIntervalSec: 60 / 92 / 2, // ~0.326s
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [329.63, 392.0, 493.88, 587.33], // Em7
      [220.0, 277.18, 329.63, 392.0, 493.88], // A9
    ],
    bassNotes: [146.83, 123.47, 164.81, 110.0],
    melodyNotes: [739.99, 880.0, null, 659.25, 739.99, null, 987.77, 880.0],
    rainBedGain: 0.0,
    breezeBedGain: 0.0,
    crackleRate: 0.05,
    defaultCutoffHz: 6800,
  },
  // 3: 《山风松涛 · Ambient》 — Ethereal Shakuhachi harmonics + deep mountain wind
  {
    index: 3,
    title: DJ_TRACKS[3].title,
    bpm: 66,
    stepIntervalSec: 60 / 66 / 2, // ~0.454s
    chords: [
      [146.83, 220.0, 293.66], // D5 open drone
      [164.81, 246.94, 329.63], // E5 open drone
      [196.0, 293.66, 392.0], // G5 open drone
      [146.83, 220.0, 329.63], // Dsus2 drone
    ],
    bassNotes: [73.42, 82.41, 98.0, 73.42],
    melodyNotes: [587.33, null, null, 659.25, 783.99, null, 880.0, null],
    rainBedGain: 0.0,
    breezeBedGain: 0.095,
    crackleRate: 0.0,
    defaultCutoffHz: 6200,
  },
  // 4: 《落樱微醺 · Chill》 — Vinyl dust crackle pops + soothing music-box arpeggio
  {
    index: 4,
    title: DJ_TRACKS[4].title,
    bpm: 76,
    stepIntervalSec: 60 / 76 / 2, // ~0.395s
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
    ],
    bassNotes: [87.31, 82.41, 73.42, 65.41],
    melodyNotes: [523.25, 659.25, 783.99, 987.77, 880.0, 783.99, 659.25, 523.25],
    rainBedGain: 0.0,
    breezeBedGain: 0.0,
    crackleRate: 0.48,
    defaultCutoffHz: 5800,
  },
];

export function normalizeTrackIndex(raw: number): DjTrackIndex {
  const safe = Number.isFinite(raw) ? Math.floor(raw) : 0;
  const count = DJ_TRACK_PROFILES.length;
  return (((safe % count) + count) % count) as DjTrackIndex;
}

export function getDjTrackProfile(trackIndex: number): DjTrackSynthProfile {
  return DJ_TRACK_PROFILES[normalizeTrackIndex(trackIndex)];
}

export function computeRadioFilterParams(trackIndex: number, vinylFilter: boolean): {
  cutoffHz: number;
  warmBoostDb: number;
  crackleActivity: number;
} {
  const profile = getDjTrackProfile(trackIndex);
  if (vinylFilter) {
    return {
      cutoffHz: VINYL_FILTER_CUTOFF_HZ,
      warmBoostDb: VINYL_FILTER_WARM_GAIN_DB,
      crackleActivity: Math.max(0.55, profile.crackleRate),
    };
  }
  return {
    cutoffHz: profile.defaultCutoffHz,
    warmBoostDb: 0.6,
    crackleActivity: profile.crackleRate,
  };
}
