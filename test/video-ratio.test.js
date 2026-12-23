'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/video-ratio');

function tkhd(w, h, { v1 = false, rot = false } = {}) {
  const head = Buffer.alloc(v1 ? 52 : 40); head[0] = v1 ? 1 : 0;
  const mx = Buffer.alloc(36);
  if (rot) { mx.writeInt32BE(65536, 4); mx.writeInt32BE(-65536, 12); } else { mx.writeInt32BE(65536, 0); mx.writeInt32BE(65536, 16); }
  const wh = Buffer.alloc(8); wh.writeUInt32BE(w * 65536, 0); wh.writeUInt32BE(h * 65536, 4);
  return Buffer.concat([Buffer.from([0, 0, 0, 92]), Buffer.from('tkhd'), head, mx, wh]);
}

test('tkhd: نسخهٔ ۰ و ۱، چرخش، رد شدن از تراک صوت', () => {
  assert.equal(R.ratioFromMp4(Buffer.concat([tkhd(0, 0), tkhd(1080, 1440)])), 0.75);
  assert.equal(R.ratioFromMp4(tkhd(1080, 1920, { v1: true })), 0.5625);
  assert.equal(R.ratioFromMp4(tkhd(1920, 1080, { rot: true })), 0.5625);
  assert.equal(R.ratioFromMp4(Buffer.from('xxtkhd')), null);
});

test('hashOf فقط آپارات', () => {
  for (const u of ['https://www.aparat.com/video/video/embed/videohash/abc12/vt/frame', 'https://www.aparat.com/v/abc12', 'https://www.aparat.com/embed/abc12?x=1', 'https://www.aparat.com/video/video/embed/vt/frame/showvideo/yes/videohash/abc12']) assert.equal(R.hashOf(u), 'abc12', u);
  assert.equal(R.hashOf('https://evil.com/?aparat.com/v/abc'), null);
  assert.equal(R.hashOf('https://youtube.com/embed/abc'), null);
});

test('detectRatio: از HLS، و اگر نبود از MP4؛ خطا → null', async () => {
  const E = 'https://www.aparat.com/v/abc12';
  const page = 'var options = {"multiSRC":[[{"src":"https:\\/\\/c.aparat.com\\/a.m3u8?t=1\\u0026b=2","type":"application/vnd.apple.mpegurl"}],[{"src":"https:\\/\\/c.aparat.com\\/a-360p.mp4?s=1","type":"video/mp4"}]]};';
  assert.deepEqual(R.findSources(page), { hls: ['https://c.aparat.com/a.m3u8?t=1&b=2'], mp4: ['https://c.aparat.com/a-360p.mp4?s=1'] });
  const get = hls => async u => {
    if (/m3u8/.test(u)) { if (!hls) throw new Error('403'); return Buffer.from('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=360x640\nx'); }
    if (/mp4/.test(u)) return tkhd(360, 480);
    return Buffer.from(page);
  };
  assert.equal(await R.detectRatio(E, get(true)), 0.5625);
  assert.equal(await R.detectRatio(E, get(false)), 0.75);
  assert.equal(await R.detectRatio(E, async () => { throw new Error('503'); }), null);
});

test('parseAspect', () => {
  assert.equal(R.parseAspect('0.75'), 0.75);
  for (const v of ['', undefined, '9', 'abc', '-1']) assert.equal(R.parseAspect(v), null);
});
