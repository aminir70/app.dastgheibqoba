'use strict';
// نسبت تصویر (عرض ÷ ارتفاع) ویدیوهای استوری آپارات.
// پلیر آپارات همیشه یک کادر ۱۶:۹ می‌سازد و ویدیوی عمودی را وسط آن می‌گذارد؛ برای «تمام‌صفحه بدون برش» کلاینت باید
// نسبت واقعی ویدیو را بداند. از داخل ایفریم (دامنهٔ دیگر) خواندنی نیست، پس سرور یک‌بار صفحهٔ embed را می‌گیرد، لینک
// HLS/MP4 آن را پیدا می‌کند و RESOLUTION یا ابعاد tkhd را می‌خواند و در video_items.aspect_auto می‌گذارد.
// نشد → ستون خالی می‌ماند و کلاینت پیش‌فرض خودش را به کار می‌برد. مقدار دستی ادمین (aspect) همیشه مقدم است.
const { _validateProxyHost } = require('./proxy-fetch');

const RETRY_MS = 6 * 60 * 60 * 1000;
const UA = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/108.0.0.0 Mobile Safari/537.36', 'Accept-Language': 'fa,en;q=0.9' };

// حداکثر max بایت اول پاسخ؛ هر ریدایرکت دوباره بررسی می‌شود (SSRF)
async function _get(url, max, headers = {}, hops = 3) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !(await _validateProxyHost(u.hostname))) throw new Error('host');
    const r = await fetch(u, { headers: { ...UA, ...headers }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location') && hops > 0) {
        if (r.body) r.body.cancel().catch(() => {});
        return _get(new URL(r.headers.get('location'), u).href, max, headers, hops - 1);
    }
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    const parts = []; let n = 0;
    for await (const c of r.body) { parts.push(Buffer.from(c)); n += c.length; if (n >= max) break; }
    return Buffer.concat(parts).subarray(0, max);
}

// لینک‌های پخش داخل صفحه (HTML یا JSON با / و & گریزخورده)
function findSources(text) {
    const t = String(text).replace(/\\u0026/gi, '&').replace(/\\\//g, '/').replace(/&amp;/g, '&');
    const all = [...new Set(t.match(/https:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/gi) || [])];
    return { hls: all.filter(u => /\.m3u8/i.test(u)), mp4: all.filter(u => !/\.m3u8/i.test(u)) };
}
function ratioFromM3u8(text) {
    const m = /RESOLUTION=(\d+)x(\d+)/i.exec(String(text));
    return m && +m[1] && +m[2] ? +m[1] / +m[2] : null;
}
// ابعاد نمایش از جعبهٔ tkhd (با درنظرگرفتن چرخش ۹۰ درجه)؛ تراک صوت ابعاد صفر دارد
function ratioFromMp4(buf) {
    for (let i = buf.indexOf('tkhd'); i !== -1; i = buf.indexOf('tkhd', i + 4)) {
        const m = i + 4 + (buf[i + 4] === 1 ? 52 : 40);   // شروع ماتریس (۳۶ بایت)، بعدش عرض و ارتفاع 16.16
        if (m + 44 > buf.length) break;
        const w = buf.readUInt32BE(m + 36) / 65536, h = buf.readUInt32BE(m + 40) / 65536;
        if (w < 1 || h < 1) continue;
        const rotated = buf.readInt32BE(m) === 0 && buf.readInt32BE(m + 4) !== 0;
        return rotated ? h / w : w / h;
    }
    return null;
}
const hashOf = url => { const m = /^https?:\/\/(?:[\w-]+\.)*aparat\.com\/(?:.*?\/)?(?:videohash\/|v\/|embed\/(?!vt\/|videohash\/))([a-zA-Z0-9]+)/i.exec(String(url || '')); return m ? m[1] : null; };

async function detectRatio(embedUrl, get = _get) {
    const hash = hashOf(embedUrl);
    if (!hash) return null;
    for (const page of [`https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`, `https://www.aparat.com/api/fa/v1/video/video/show/videohash/${hash}`]) {
        let src;
        try { src = findSources((await get(page, 2 * 1024 * 1024)).toString('utf8')); } catch (e) { continue; }
        for (const u of src.hls.slice(0, 2)) {
            try { const r = ratioFromM3u8((await get(u, 256 * 1024)).toString('utf8')); if (r) return r; } catch (e) {}
        }
        for (const u of src.mp4.slice(0, 2)) {
            try { const r = ratioFromMp4(await get(u, 1024 * 1024, { Range: 'bytes=0-1048575' })); if (r) return r; } catch (e) {}
        }
    }
    return null;
}

const _tried = new Map();   // embed_url → زمان آخرین تلاش
let _busy = false;
// بعد از هر بار دادن فهرست استوری‌ها صدا زده می‌شود؛ یکی‌یکی و در پس‌زمینه
async function fillMissing(rows) {
    if (_busy || process.env.VIDEO_RATIO === '0') return;
    _busy = true;
    try {
        for (const v of rows) {
            if (v.aspect || v.aspect_auto || !hashOf(v.embed_url)) continue;
            if (Date.now() - (_tried.get(v.embed_url) || 0) < RETRY_MS) continue;
            _tried.set(v.embed_url, Date.now());
            const r = await detectRatio(v.embed_url).catch(() => null);
            if (r > 0.2 && r < 5) require('./db').mainDb.run('UPDATE video_items SET aspect_auto=? WHERE id=? AND embed_url=?', [Math.round(r * 1000) / 1000, v.id, v.embed_url], () => {});
        }
    } finally { _busy = false; }
}

// مقدار فرم ادمین: خالی = خودکار
function parseAspect(v) { const n = parseFloat(v); return n >= 0.3 && n <= 2 ? n : null; }

module.exports = { fillMissing, detectRatio, findSources, ratioFromM3u8, ratioFromMp4, hashOf, parseAspect };
