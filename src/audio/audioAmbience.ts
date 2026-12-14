import type { Season } from '../shared/protocol.ts';

export type AmbientCueKind =
  | 'spring_bird'
  | 'summer_cicada'
  | 'night_cricket'
  | 'autumn_rustle'
  | 'winter_gust'
  | 'night_owl';

export interface AmbientMixProfile {
  windGain: number;
  windFreqHz: number;
  bambooLeafGain: number;
  waterGain: number;
  outdoorCutoffHz: number;
  indoorGain: number;
  cicadaBedGain: number;
  cricketBedGain: number;
  cueMinIntervalSec: number;
  cueMaxIntervalSec: number;
}

export type BambooBirdSpecies =
  | 'uguisu'
  | 'bamboo_tit'
  | 'distant_sparrow'
  | 'mountain_thrush';

export interface BambooBirdNote {
  delay: number;
  f0: number;
  f1: number;
  dur: number;
  peakAmp: number;
  vibratoHz?: number;
  vibratoDepthHz?: number;
  breathRatio?: number;
}

export interface BambooBirdPhrase {
  species: BambooBirdSpecies;
  pan: number;
  notes: BambooBirdNote[];
  minIntervalSec: number;
  maxIntervalSec: number;
}

export interface BambooBirdWindow {
  active: boolean;
  minIntervalSec: number;
  maxIntervalSec: number;
  gainScale: number;
}

export interface BambooBreezeGustProfile {
  durationSec: number;
  panStart: number;
  panEnd: number;
  airLowHz: number;
  airPeakHz: number;
  airGain: number;
  leafLowHz: number;
  leafPeakHz: number;
  leafGain: number;
  bambooResonanceHz: number;
  bambooResonanceGain: number;
  nextMinIntervalSec: number;
  nextMaxIntervalSec: number;
}

export function isDaytimeHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 5.5 && h < 18.5;
}

export function isNightHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 19.5 || h < 5.0;
}

/**
 * Computes continuous ambient mixer gains & filter frequencies from current season,
 * game hour, and indoor/Shoji enclosure state.
 */
export function computeAmbienceMix(
  season: Season,
  gameHour: number,
  isIndoors: boolean,
  shojiOpen: boolean,
): AmbientMixProfile {
  const h = ((gameHour % 24) + 24) % 24;
  const daytime = isDaytimeHour(h);
  const night = isNightHour(h);
  const muffled = isIndoors && !shojiOpen;

  let windGain = 0.13;
  let windFreqHz = 500;
  let bambooLeafGain = 0.055;
  let waterGain = 0.24;
  let cicadaBedGain = 0.0;
  let cricketBedGain = 0.0;
  let cueMinIntervalSec = 4.5;
  let cueMaxIntervalSec = 10.5;

  if (season === 'spring') {
    windGain = daytime ? 0.13 : 0.11;
    windFreqHz = 470;
    bambooLeafGain = daytime ? 0.062 : 0.048;
    waterGain = night ? 0.26 : 0.23;
    cueMinIntervalSec = daytime ? 3.5 : 7.0;
    cueMaxIntervalSec = daytime ? 8.5 : 14.0;
  } else if (season === 'summer') {
    windGain = daytime ? 0.11 : 0.10;
    windFreqHz = 440;
    bambooLeafGain = daytime ? 0.056 : 0.045;
    waterGain = daytime ? 0.20 : 0.25;
    if (h >= 7.5 && h < 18.5) {
      // Midday warmth peaks cicada drone bed
      const noonBell = Math.sin(Math.max(0, Math.min(1, (h - 7.5) / 11.0)) * Math.PI);
      cicadaBedGain = 0.025 + noonBell * 0.05;
      cueMinIntervalSec = 3.0;
      cueMaxIntervalSec = 7.5;
    } else if (h >= 18.5 || h < 5.2) {
      cricketBedGain = 0.045;
      cueMinIntervalSec = 3.8;
      cueMaxIntervalSec = 8.5;
    }
  } else if (season === 'autumn') {
    windGain = daytime ? 0.16 : 0.14;
    windFreqHz = 560;
    bambooLeafGain = daytime ? 0.078 : 0.062;
    waterGain = 0.23;
    if (h >= 17.5 || h < 5.5) {
      cricketBedGain = 0.055;
      cueMinIntervalSec = 3.6;
      cueMaxIntervalSec = 8.2;
    } else {
      cueMinIntervalSec = 4.5;
      cueMaxIntervalSec = 10.0;
    }
  } else {
    // Winter: crisper mountain wind & quieter nocturnal water focus
    windGain = daytime ? 0.22 : 0.19;
    windFreqHz = 650;
    bambooLeafGain = daytime ? 0.074 : 0.060;
    waterGain = 0.22;
    cueMinIntervalSec = 5.0;
    cueMaxIntervalSec = 11.5;
  }

  return {
    windGain,
    windFreqHz,
    bambooLeafGain,
    waterGain,
    outdoorCutoffHz: muffled ? 410 : 11500,
    indoorGain: isIndoors ? (shojiOpen ? 0.08 : 0.18) : 0.015,
    cicadaBedGain,
    cricketBedGain,
    cueMinIntervalSec,
    cueMaxIntervalSec,
  };
}

/**
 * Computes seasonal and time-of-day activity window for bamboo forest songbirds.
 * Morning dawn chorus and late-afternoon golden hour feature more frequent chirps;
 * deep night silences daytime birds so crickets & owls take the stage.
 */
export function computeBambooBirdWindow(season: Season, gameHour: number): BambooBirdWindow {
  const h = ((gameHour % 24) + 24) % 24;
  if (h < 5.2 || h >= 19.2) {
    return {
      active: false,
      minIntervalSec: 8.0,
      maxIntervalSec: 15.0,
      gainScale: 0,
    };
  }

  const isDawnChorus = h >= 5.2 && h < 10.2;
  const isEveningReturn = h >= 15.5 && h < 18.6;
  const liveliness = isDawnChorus ? 0.85 : isEveningReturn ? 0.95 : 1.15;

  if (season === 'spring') {
    return {
      active: true,
      minIntervalSec: 2.3 * liveliness,
      maxIntervalSec: 5.8 * liveliness,
      gainScale: 1.0,
    };
  }
  if (season === 'summer') {
    return {
      active: true,
      minIntervalSec: 2.8 * liveliness,
      maxIntervalSec: 6.6 * liveliness,
      gainScale: 0.9,
    };
  }
  if (season === 'autumn') {
    return {
      active: true,
      minIntervalSec: 3.4 * liveliness,
      maxIntervalSec: 7.8 * liveliness,
      gainScale: 0.82,
    };
  }
  // Winter: sparse clear chirps in bamboo canopy
  return {
    active: true,
    minIntervalSec: 5.2 * liveliness,
    maxIntervalSec: 10.8 * liveliness,
    gainScale: 0.68,
  };
}

/**
 * Builds a randomized, species-varied bamboo forest bird phrase with stereo pan
 * and natural pitch glides / vibrato.
 */
export function buildBambooBirdPhrase(
  season: Season,
  gameHour: number,
  rng: () => number = Math.random,
): BambooBirdPhrase | null {
  const windowInfo = computeBambooBirdWindow(season, gameHour);
  if (!windowInfo.active) return null;

  const rSpecies = Math.max(0, Math.min(0.999999, rng()));
  let species: BambooBirdSpecies;
  if (season === 'spring') {
    species =
      rSpecies < 0.34
        ? 'uguisu'
        : rSpecies < 0.64
          ? 'bamboo_tit'
          : rSpecies < 0.84
            ? 'mountain_thrush'
            : 'distant_sparrow';
  } else if (season === 'summer') {
    species =
      rSpecies < 0.36
        ? 'bamboo_tit'
        : rSpecies < 0.66
          ? 'distant_sparrow'
          : rSpecies < 0.88
            ? 'mountain_thrush'
            : 'uguisu';
  } else if (season === 'autumn') {
    species =
      rSpecies < 0.42
        ? 'distant_sparrow'
        : rSpecies < 0.76
          ? 'bamboo_tit'
          : 'mountain_thrush';
  } else {
    species = rSpecies < 0.58 ? 'distant_sparrow' : 'bamboo_tit';
  }

  const pan = (rng() * 2 - 1) * 0.82;
  const distAtten = (0.72 + rng() * 0.4) * windowInfo.gainScale;
  const notes: BambooBirdNote[] = [];

  if (species === 'uguisu') {
    // Japanese bush warbler: gentle sustained "hooo..." followed by crisp rising "hokekyo!"
    const base = 1650 + rng() * 280;
    notes.push(
      {
        delay: 0.0,
        f0: base * 0.96,
        f1: base * 1.02,
        dur: 0.32 + rng() * 0.1,
        peakAmp: 0.048 * distAtten,
        vibratoHz: 6.5,
        vibratoDepthHz: 14,
        breathRatio: 0.16,
      },
      {
        delay: 0.42,
        f0: base * 1.28,
        f1: base * 1.46,
        dur: 0.11,
        peakAmp: 0.056 * distAtten,
      },
      {
        delay: 0.56,
        f0: base * 1.62,
        f1: base * 1.24,
        dur: 0.19,
        peakAmp: 0.062 * distAtten,
        vibratoHz: 18,
        vibratoDepthHz: 32,
      },
    );
    if (rng() < 0.55) {
      notes.push({
        delay: 0.8,
        f0: base * 1.45,
        f1: base * 1.12,
        dur: 0.15,
        peakAmp: 0.044 * distAtten,
      });
    }
  } else if (species === 'bamboo_tit') {
    // Crisp high-pitched double or triple chickadee / titmouse call in upper bamboo
    const base = 3150 + rng() * 750;
    const count = rng() < 0.45 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const t = i * (0.14 + rng() * 0.04);
      notes.push({
        delay: t,
        f0: base * (1 + i * 0.06),
        f1: base * (0.82 + rng() * 0.08),
        dur: 0.075 + rng() * 0.03,
        peakAmp: (0.046 - i * 0.004) * distAtten,
      });
    }
  } else if (species === 'mountain_thrush') {
    // Clear flute-like two- or three-phrase woodland whistle
    const base = 1980 + rng() * 440;
    notes.push(
      {
        delay: 0.0,
        f0: base,
        f1: base * 1.22,
        dur: 0.18,
        peakAmp: 0.052 * distAtten,
        vibratoHz: 8,
        vibratoDepthHz: 18,
        breathRatio: 0.12,
      },
      {
        delay: 0.25,
        f0: base * 1.32,
        f1: base * 1.08,
        dur: 0.24,
        peakAmp: 0.056 * distAtten,
        vibratoHz: 7.5,
        vibratoDepthHz: 16,
        breathRatio: 0.12,
      },
    );
  } else {
    // Distant sparrow cluster: quick soft conversational chirps
    const base = 2550 + rng() * 680;
    const count = 2 + Math.floor(rng() * 3);
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      const up = rng() < 0.5;
      notes.push({
        delay: cursor,
        f0: base * (0.94 + rng() * 0.12),
        f1: base * (up ? 1.18 : 0.86),
        dur: 0.055 + rng() * 0.03,
        peakAmp: 0.036 * distAtten,
      });
      cursor += 0.09 + rng() * 0.08;
    }
  }

  return {
    species,
    pan,
    notes,
    minIntervalSec: windowInfo.minIntervalSec,
    maxIntervalSec: windowInfo.maxIntervalSec,
  };
}

/**
 * Builds parameters for an organic sweeping bamboo-grove breeze gust
 * combining airy low mountain wind, bamboo-leaf canopy rustle, and subtle culm resonance.
 */
export function buildBambooBreezeGust(
  season: Season,
  gameHour: number,
  rng: () => number = Math.random,
): BambooBreezeGustProfile {
  const daytime = isDaytimeHour(gameHour);
  const dir = rng() < 0.5 ? 1 : -1;
  const panStart = dir * (-0.35 - rng() * 0.45);
  const panEnd = -panStart * (0.75 + rng() * 0.25);

  const seasonalStrength =
    season === 'winter'
      ? 1.25
      : season === 'autumn'
        ? 1.12
        : season === 'spring'
          ? 0.92
          : 0.84;
  const timeScale = daytime ? 1.0 : 0.88;
  const strength = seasonalStrength * timeScale * (0.82 + rng() * 0.36);

  const durationSec = 2.4 + rng() * 1.8;
  const airLowHz = season === 'winter' ? 320 : 250 + rng() * 60;
  const airPeakHz = airLowHz * (1.85 + rng() * 0.55);
  const leafLowHz = season === 'autumn' ? 1750 : 1480 + rng() * 280;
  const leafPeakHz = leafLowHz * (1.55 + rng() * 0.35);

  return {
    durationSec,
    panStart: Math.max(-0.9, Math.min(0.9, panStart)),
    panEnd: Math.max(-0.9, Math.min(0.9, panEnd)),
    airLowHz,
    airPeakHz,
    airGain: Math.min(0.14, 0.058 * strength),
    leafLowHz,
    leafPeakHz,
    leafGain: Math.min(0.09, 0.044 * strength),
    bambooResonanceHz: 310 + rng() * 115,
    bambooResonanceGain: Math.min(0.032, 0.015 * strength),
    nextMinIntervalSec: season === 'winter' ? 3.8 : season === 'autumn' ? 4.2 : 4.8,
    nextMaxIntervalSec: season === 'winter' ? 8.2 : season === 'autumn' ? 9.4 : 11.2,
  };
}

/**
 * Selects a seasonal & time-appropriate random environmental audio event.
 */
export function pickRandomAmbienceCue(
  season: Season,
  gameHour: number,
  roll = Math.random(),
): AmbientCueKind | null {
  const r = Math.max(0, Math.min(0.999999, roll));
  const h = ((gameHour % 24) + 24) % 24;
  const daytime = isDaytimeHour(h);
  const night = isNightHour(h);

  if (season === 'spring') {
    if (daytime) return r < 0.85 ? 'spring_bird' : 'autumn_rustle';
    return r < 0.45 ? 'night_owl' : 'night_cricket';
  }

  if (season === 'summer') {
    if (h >= 7.0 && h < 18.5) return r < 0.82 ? 'summer_cicada' : 'spring_bird';
    return night ? (r < 0.85 ? 'night_cricket' : 'night_owl') : 'night_cricket';
  }

  if (season === 'autumn') {
    if (daytime) return r < 0.6 ? 'autumn_rustle' : 'spring_bird';
    return r < 0.78 ? 'night_cricket' : 'night_owl';
  }

  // Winter
  if (night) return r < 0.65 ? 'winter_gust' : 'night_owl';
  return 'winter_gust';
}
