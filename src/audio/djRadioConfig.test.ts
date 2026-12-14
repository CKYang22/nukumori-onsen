import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DJ_TRACK_PROFILES,
  VINYL_FILTER_CUTOFF_HZ,
  VINYL_FILTER_WARM_GAIN_DB,
  computeRadioFilterParams,
  getDjTrackProfile,
  normalizeTrackIndex,
} from './djRadioConfig.ts';
import {
  DEFAULT_YOUTUBE_TITLE,
  DEFAULT_YOUTUBE_VIDEO_ID,
  parseYouTubeVideoId,
  resolveDjTrackMeta,
} from '../shared/protocol.ts';

test('defines DJ38SUN YouTube track 0 plus 4 healing Lo-Fi tracks with distinct titles and beds', () => {
  assert.equal(DJ_TRACK_PROFILES.length, 5);
  assert.equal(DJ_TRACK_PROFILES[0].title, DEFAULT_YOUTUBE_TITLE);
  assert.equal(DJ_TRACK_PROFILES[1].title, '《竹林夜雨 · Lo-Fi》');
  assert.equal(DJ_TRACK_PROFILES[2].title, '《汤烟月影 · Jazz》');
  assert.equal(DJ_TRACK_PROFILES[3].title, '《山风松涛 · Ambient》');
  assert.equal(DJ_TRACK_PROFILES[4].title, '《落樱微醺 · Chill》');

  assert.ok(DJ_TRACK_PROFILES[0].bpm >= 128);
  assert.ok(DJ_TRACK_PROFILES[1].rainBedGain > 0);
  assert.ok(DJ_TRACK_PROFILES[3].breezeBedGain > 0);
  assert.ok(DJ_TRACK_PROFILES[4].crackleRate > 0.3);
});

test('normalizeTrackIndex wraps negative and overflowing track indices cleanly across 5 tracks', () => {
  assert.equal(normalizeTrackIndex(0), 0);
  assert.equal(normalizeTrackIndex(5), 0);
  assert.equal(normalizeTrackIndex(-1), 4);
  assert.equal(normalizeTrackIndex(NaN), 0);
  assert.equal(getDjTrackProfile(6).index, 1);
});

test('vinyl warm filter lowers cutoff to 1850 Hz and raises warm shelf & crackle activity', () => {
  const clean = computeRadioFilterParams(2, false);
  const vinyl = computeRadioFilterParams(2, true);

  assert.ok(clean.cutoffHz > 5000);
  assert.equal(vinyl.cutoffHz, VINYL_FILTER_CUTOFF_HZ);
  assert.equal(vinyl.warmBoostDb, VINYL_FILTER_WARM_GAIN_DB);
  assert.ok(vinyl.crackleActivity >= 0.55);
});

test('parseYouTubeVideoId extracts 11-char IDs from watch, short, shorts, live, embed, and raw IDs', () => {
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=jRy9nGRGJ4k'), DEFAULT_YOUTUBE_VIDEO_ID);
  assert.equal(parseYouTubeVideoId('https://youtu.be/jRy9nGRGJ4k?si=abc123'), DEFAULT_YOUTUBE_VIDEO_ID);
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://music.youtube.com/watch?v=5qap5aO4i9A&list=RD'), '5qap5aO4i9A');
  assert.equal(parseYouTubeVideoId('jRy9nGRGJ4k'), DEFAULT_YOUTUBE_VIDEO_ID);
  assert.equal(parseYouTubeVideoId('https://example.com/watch?v=jRy9nGRGJ4k'), null);
  assert.equal(parseYouTubeVideoId('not-a-valid-id'), null);
});

test('resolveDjTrackMeta marks track 0 and custom YouTube URLs as EDM YouTube sources', () => {
  const track0 = resolveDjTrackMeta({
    occupiedById: 'p-1',
    occupiedByName: '旅人',
    trackIndex: 0,
    vinylFilter: false,
    isPlaying: true,
  });
  assert.equal(track0.isYouTube, true);
  assert.equal(track0.isEdm, true);
  assert.equal(track0.activeVideoId, DEFAULT_YOUTUBE_VIDEO_ID);

  const lofi = resolveDjTrackMeta({
    occupiedById: 'p-1',
    occupiedByName: '旅人',
    trackIndex: 1,
    vinylFilter: false,
    isPlaying: true,
  });
  assert.equal(lofi.isYouTube, false);
  assert.equal(lofi.isEdm, false);
  assert.equal(lofi.activeVideoId, null);

  const custom = resolveDjTrackMeta({
    occupiedById: 'p-1',
    occupiedByName: '旅人',
    trackIndex: 2,
    customVideoId: '5qap5aO4i9A',
    customTitle: '🔥 自定义电音 · YouTube',
    vinylFilter: false,
    isPlaying: true,
  });
  assert.equal(custom.isYouTube, true);
  assert.equal(custom.isEdm, true);
  assert.equal(custom.activeVideoId, '5qap5aO4i9A');
});
