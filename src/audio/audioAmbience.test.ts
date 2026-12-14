import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBambooBirdPhrase,
  buildBambooBreezeGust,
  computeAmbienceMix,
  computeBambooBirdWindow,
  pickRandomAmbienceCue,
} from './audioAmbience.ts';

function makeSeededRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const v = values[idx % values.length];
    idx += 1;
    return v;
  };
}

test('spring daytime schedules songbirds while summer midday boosts cicada mix and cues', () => {
  const springDay = computeAmbienceMix('spring', 10.0, false, false);
  const summerDay = computeAmbienceMix('summer', 13.0, false, false);
  const winterDay = computeAmbienceMix('winter', 13.0, false, false);

  assert.equal(springDay.cicadaBedGain, 0);
  assert.ok(summerDay.cicadaBedGain > 0.05, 'summer midday activates cicada bed layer');
  assert.ok(winterDay.windGain > summerDay.windGain, 'winter increases mountain wind presence');
  assert.ok(springDay.bambooLeafGain > 0.04, 'bamboo canopy leaf bed stays active');

  assert.equal(pickRandomAmbienceCue('spring', 9.0, 0.2), 'spring_bird');
  assert.equal(pickRandomAmbienceCue('summer', 13.5, 0.2), 'summer_cicada');
  assert.equal(pickRandomAmbienceCue('summer', 22.0, 0.2), 'night_cricket');
  assert.equal(pickRandomAmbienceCue('winter', 14.0, 0.5), 'winter_gust');
});

test('indoor closed shoji muffles outdoor cutoff regardless of season', () => {
  const outdoors = computeAmbienceMix('summer', 12.0, false, false);
  const indoorsOpen = computeAmbienceMix('summer', 12.0, true, true);
  const indoorsClosed = computeAmbienceMix('summer', 12.0, true, false);

  assert.equal(outdoors.outdoorCutoffHz, 11500);
  assert.equal(indoorsOpen.outdoorCutoffHz, 11500);
  assert.equal(indoorsClosed.outdoorCutoffHz, 410);
  assert.ok(indoorsClosed.indoorGain > outdoors.indoorGain);
});

test('bamboo forest birds sing actively from dawn through twilight and rest at night', () => {
  const dawnSpring = computeBambooBirdWindow('spring', 7.5);
  const noonSummer = computeBambooBirdWindow('summer', 12.5);
  const deepNight = computeBambooBirdWindow('spring', 23.0);
  const earlyPreDawn = computeBambooBirdWindow('autumn', 3.5);

  assert.equal(dawnSpring.active, true);
  assert.equal(noonSummer.active, true);
  assert.ok(dawnSpring.minIntervalSec < noonSummer.minIntervalSec);
  assert.equal(deepNight.active, false);
  assert.equal(earlyPreDawn.active, false);
  assert.equal(buildBambooBirdPhrase('spring', 22.5), null);
});

test('buildBambooBirdPhrase generates varied species, valid stereo pan, and organic note shapes', () => {
  const uguisu = buildBambooBirdPhrase('spring', 8.0, makeSeededRng([0.1, 0.2, 0.8, 0.5, 0.4, 0.3]));
  const tit = buildBambooBirdPhrase('summer', 11.0, makeSeededRng([0.15, 0.8, 0.6, 0.3, 0.4]));
  const sparrow = buildBambooBirdPhrase('autumn', 15.0, makeSeededRng([0.1, 0.9, 0.5, 0.7, 0.4]));
  const thrush = buildBambooBirdPhrase('spring', 16.5, makeSeededRng([0.75, 0.3, 0.6, 0.5]));

  assert.ok(uguisu && uguisu.species === 'uguisu');
  assert.ok(tit && tit.species === 'bamboo_tit');
  assert.ok(sparrow && sparrow.species === 'distant_sparrow');
  assert.ok(thrush && thrush.species === 'mountain_thrush');

  for (const phrase of [uguisu, tit, sparrow, thrush]) {
    assert.ok(phrase);
    assert.ok(phrase.pan >= -0.9 && phrase.pan <= 0.9);
    assert.ok(phrase.notes.length >= 2);
    for (const note of phrase.notes) {
      assert.ok(note.f0 > 400 && note.f1 > 400);
      assert.ok(note.dur > 0.03 && note.peakAmp > 0 && note.peakAmp < 0.2);
    }
  }
});

test('buildBambooBreezeGust builds sweeping dual-band wind profiles across seasons', () => {
  const springBreeze = buildBambooBreezeGust('spring', 10.0, makeSeededRng([0.2, 0.7, 0.5, 0.4, 0.6]));
  const winterBreeze = buildBambooBreezeGust('winter', 15.0, makeSeededRng([0.8, 0.4, 0.5, 0.7, 0.6]));

  assert.ok(springBreeze.durationSec >= 2.2 && springBreeze.durationSec <= 4.5);
  assert.ok(springBreeze.panStart * springBreeze.panEnd < 0, 'breeze sweeps across stereo field');
  assert.ok(springBreeze.airPeakHz > springBreeze.airLowHz);
  assert.ok(springBreeze.leafPeakHz > springBreeze.leafLowHz);
  assert.ok(springBreeze.bambooResonanceGain > 0);
  assert.ok(winterBreeze.airGain > springBreeze.airGain);
});

