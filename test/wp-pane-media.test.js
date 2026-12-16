// استخراج جلد صوت از تب «صوت» صفحهٔ مطلب (lib/wp-site.js ← _extractPaneMedia().cover).
// سایت زنده از اینجا در دسترس نیست؛ قاعده‌ها عمومی‌اند و با نمونه HTML سنجیده می‌شوند.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { _extractPaneMedia, _extractPaneCover } = require('../lib/wp-site');

const MP3 = 'https://dastgheibqoba.info/wp-content/uploads/a1.mp3';

test('پلی‌لیست وردپرس: image.src و جلد هر تراک', () => {
    const json = JSON.stringify({ type: 'audio', tracks: [
        { src: MP3, title: 'الف', image: { src: 'https://cdn.example.com/c/one.jpg', width: 300 }, thumb: { src: 'https://x/wp-includes/images/media/audio.png' } },
        { src: 'https://dastgheibqoba.info/wp-content/uploads/a2.mp3', title: 'ب', image: { src: 'https://x/wp-includes/images/media/audio.png' }, thumb: { src: 'https://cdn.example.com/c/two-150.jpg' } },
        { src: 'https://dastgheibqoba.info/wp-content/uploads/a3.mp3', title: 'ج' },
    ] });
    const out = _extractPaneMedia(`<div class="wp-playlist"><script type="application/json" class="wp-playlist-script">${json}</script></div>`, '');
    assert.equal(out.cover, 'https://cdn.example.com/c/one.jpg');
    assert.deepEqual(out.audio.map(t => t.cover), ['https://cdn.example.com/c/one.jpg', 'https://cdn.example.com/c/two-150.jpg', '']);
});

test('آیکن پیش‌فرض وردپرس در پلی‌لیست نادیده گرفته می‌شود', () => {
    const json = JSON.stringify({ tracks: [{ src: MP3, image: { src: 'https://dastgheibqoba.info/wp-includes/images/media/audio.png' }, thumb: { src: '/wp-includes/images/media/audio.png' } }] });
    const out = _extractPaneMedia(`<script class="wp-playlist-script" type="application/json">${json}</script>`, '');
    assert.equal(out.cover, '');
    assert.equal(out.audio[0].cover, '');
});

test('تصویر تنبل (data-lazy-src / data-src / srcset)', () => {
    let out = _extractPaneMedia(`<div class="player"><img src="data:image/gif;base64,R0lGOD" data-lazy-src="https://s.example.com/u/cover.webp" width="400" height="400"><audio src="${MP3}"></audio></div>`, '');
    assert.equal(out.cover, 'https://s.example.com/u/cover.webp');
    assert.equal(out.audio.length, 1);
    assert.equal(out.audio[0].cover, '');
    out = _extractPaneMedia(`<img src="https://s.example.com/u/c-150.jpg" srcset="https://s.example.com/u/c-300.jpg 300w, https://s.example.com/u/c-900.jpg 900w, https://s.example.com/u/c-600.jpg 600w">`, '');
    assert.equal(out.cover, 'https://s.example.com/u/c-900.jpg');
    out = _extractPaneMedia(`<img data-src="//s.example.com/u/lazy.png" src="data:image/svg+xml;base64,AAA">`, '');
    assert.equal(out.cover, 'https://s.example.com/u/lazy.png');
});

test('background-image و صفت‌های data-cover/poster', () => {
    let out = _extractPaneMedia(`<div class="cv" style="background-image:url('https://s.example.com/u/bg.jpg');width:200px"></div>`, '');
    assert.equal(out.cover, 'https://s.example.com/u/bg.jpg');
    out = _extractPaneMedia(`<div style="background: #000 url(&quot;https://s.example.com/u/bg2.jpg&quot;) center"></div>`, '');
    assert.equal(out.cover, 'https://s.example.com/u/bg2.jpg');
    out = _extractPaneMedia(`<div data-thumb="https://s.example.com/u/t.jpg"><img src="https://s.example.com/u/other.jpg"></div>`, '');
    assert.equal(out.cover, 'https://s.example.com/u/t.jpg');   // صفت مقدم بر <img>
    out = _extractPaneMedia(`<audio poster="https://s.example.com/u/p.jpg" src="${MP3}"></audio>`, '');
    assert.equal(out.cover, 'https://s.example.com/u/p.jpg');
});

test('فقط آیکن/ایموجی/لوگو/آواتار/ریز → خالی', () => {
    const html = [
        '<img class="emoji" src="https://s.w.org/images/core/emoji/14/72x72/1f3a7.png" width="72" height="72">',
        '<img src="https://s.example.com/u/logo.png" width="200">',
        '<img src="https://secure.gravatar.com/avatar/abc?s=96" width="96" height="96">',
        '<img src="https://s.example.com/u/icon-play.png">',
        '<img src="https://s.example.com/u/wave.svg">',
        '<img src="data:image/png;base64,AAAA">',
        '<img src="https://s.example.com/u/dot.jpg" width="16" height="16">',
        '<img src="/wp-includes/images/media/audio.png">',
        '<img src="ftp://s.example.com/u/c.jpg">',
        '<img src="javascript:alert(1)">',
        `<audio src="${MP3}"></audio>`,
    ].join('');
    const out = _extractPaneMedia(html, '');
    assert.equal(out.cover, '');
    assert.equal(out.audio.length, 1);
    assert.equal(_extractPaneCover(''), '');
});

test('ویدیو تب فیلم روی جلد اثر ندارد و جلد همیشه رشته است', () => {
    const out = _extractPaneMedia('', '<img src="https://s.example.com/u/video-thumb.jpg">');
    assert.equal(out.cover, '');
    assert.equal(typeof out.cover, 'string');
});

test('GET /api/audio-cover: میزبان بیگانه و غیر https → 400', async () => {
    const { startServer } = require('./helpers');
    const srv = await startServer();
    try {
        for (const u of ['https://evil.example.com/a.mp3', 'http://dastgheibqoba.info/a.mp3', 'https://dastgheibqoba.info.evil.com/a.mp3',
            'https://user@dastgheibqoba.info/a.mp3', 'ftp://dastgheibqoba.info/a.mp3', 'not a url', '']) {
            const r = await fetch(srv.baseUrl + '/api/audio-cover?u=' + encodeURIComponent(u));
            assert.equal(r.status, 400, u);
        }
        assert.equal((await fetch(srv.baseUrl + '/api/audio-cover')).status, 400);
    } finally { await srv.stop(); }
});
