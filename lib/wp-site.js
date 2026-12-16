'use strict';
const zlib = require('zlib');

const _wpCache = new Map();
const WP_CACHE_TTL_MS = 5 * 60 * 1000;    // 5 دقیقه — دوره تازگی
const WP_CACHE_STALE_MS = 24 * 60 * 60 * 1000; // 24 ساعت — دوره stale (وقتی WP دسترسی ندارد)
const WP_CACHE_MAX_ENTRIES = 200;
function _wpCacheGet(key) {
    const e = _wpCache.get(key);
    if (!e) return null;
    // پاک کردن کامل تنها بعد از ۲۴ ساعت
    if (Date.now() - e.t > WP_CACHE_STALE_MS) { _wpCache.delete(key); return null; }
    return { body: e.body, stale: Date.now() - e.t > WP_CACHE_TTL_MS };
}
function _wpCacheSet(key, body) {
    // delete قبل از set تا کلید تازه‌شده به انتهای ترتیب درج برود؛
    // بدون آن، حذفِ «قدیمی‌ترین» پرتکرارترین کلید را بیرون می‌انداخت.
    _wpCache.delete(key);
    while (_wpCache.size >= WP_CACHE_MAX_ENTRIES) {
        const oldest = _wpCache.keys().next().value;
        if (oldest === undefined) break;
        _wpCache.delete(oldest);
    }
    _wpCache.set(key, { body, t: Date.now() });
}
const {request: _httpsReq} = require('https');
// ====================================================
// صوت/ویدیوی تب‌های «صوت» و «فیلم» صفحهٔ مطلب
// قالب سایت (کلاس‌های mde-*) صوت و ویدیو را در تب‌های جدا روی خود صفحه می‌سازد
// و این‌ها در content.rendered رابط REST وردپرس نیستند. اینجا خود صفحهٔ مطلب
// گرفته می‌شود و فقط محتوای [data-mde-pane="audio"|"video"] بررسی می‌شود.
// ====================================================
const WP_SITE_HOST = 'dastgheibqoba.info';
const _pageMediaCache = new Map();               // id → {t, data}
const PAGE_MEDIA_TTL_MS = 6 * 60 * 60 * 1000;    // نتیجهٔ دارای رسانه
const PAGE_MEDIA_EMPTY_TTL_MS = 30 * 60 * 1000;  // بدون رسانه (شاید بعداً اضافه شود)

function _fetchSitePage(url, redirectsLeft, cb0) {
    let called = false;
    const cb = (e, v) => { if (!called) { called = true; cb0(e, v); } };
    let u;
    try { u = new URL(url); } catch (e) { return cb(new Error('bad url')); }
    const host = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || (host !== WP_SITE_HOST && host !== 'www.' + WP_SITE_HOST)) return cb(new Error('host not allowed'));
    const pr = _httpsReq(u, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml',
            'Accept-Language': 'fa,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate',
        },
        timeout: 15000
    }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location) {
            r.resume();
            if (redirectsLeft <= 0) return cb(new Error('too many redirects'));
            return _fetchSitePage(new URL(r.headers.location, u).toString(), redirectsLeft - 1, cb);
        }
        if (r.statusCode !== 200) { r.resume(); return cb(new Error('status ' + r.statusCode)); }
        const enc = r.headers['content-encoding'] || '';
        const stream = enc === 'gzip' ? r.pipe(zlib.createGunzip()) : enc === 'deflate' ? r.pipe(zlib.createInflate()) : r;
        const chunks = []; let size = 0, done = false;
        stream.on('data', c => {
            size += c.length;
            if (size > 4 * 1024 * 1024 && !done) { done = true; pr.destroy(); cb(new Error('too large')); return; }
            chunks.push(c);
        });
        stream.on('end', () => { if (!done) { done = true; cb(null, Buffer.concat(chunks).toString('utf8')); } });
        stream.on('error', e => { if (!done) { done = true; cb(e); } });
    });
    pr.on('timeout', () => { pr.destroy(new Error('timeout')); });
    pr.on('error', e => cb(e));
    pr.end();
}

// HTML داخلِ <div data-mde-pane="name"> با شمردن divهای تودرتو
function _mdePaneHtml(html, name) {
    const open = new RegExp('<div\\b[^>]*data-mde-pane=["\']' + name + '["\'][^>]*>', 'i').exec(html);
    if (!open) return '';
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = open.index + open[0].length;
    let depth = 1, m;
    while ((m = tagRe.exec(html))) {
        depth += m[0][1] === '/' ? -1 : 1;
        if (depth === 0) return html.slice(open.index + open[0].length, m.index);
    }
    return html.slice(open.index + open[0].length, open.index + 200000);
}

function _decodeHtmlUrls(s) {
    return s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#0?38;|&amp;/g, '&')
            .replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
}

// ---- جلد صوت تب «صوت» (cover) ----
// آدرس تصویر قابل‌قبول: http(s) (یا //host و /path که به https سایت وصل می‌شوند)، نه آیکن پیش‌فرض
// وردپرس، نه data:/svg، نه فایل صوت/ویدیو/صفحه.
function _coverUrl(raw) {
    let u = String(raw == null ? '' : raw).trim().replace(/[\u0000-\u0020]/g, '');
    if (!u || /^data:/i.test(u)) return '';
    if (u.startsWith('//')) u = 'https:' + u;
    else if (u[0] === '/') u = 'https://' + WP_SITE_HOST + u;
    if (!/^https?:\/\//i.test(u)) return '';
    const path = u.replace(/[?#].*$/, '');
    if (/\/wp-includes\/images\/media\//i.test(path)) return '';
    if (/\.(?:svg|mp3|m4a|ogg|wav|aac|mp4|webm|mkv|php|html?|js|css|json)$/i.test(path)) return '';
    return u;
}
// بزرگ‌ترین آدرس srcset («url 300w, url 600w» یا «url 1x, url 2x»)
function _largestSrcset(v) {
    let best = '', bestW = -1;
    String(v || '').split(',').forEach(part => {
        const m = part.trim().match(/^(\S+)(?:\s+(\d+(?:\.\d+)?)([wx]))?$/);
        if (!m) return;
        const w = m[2] ? parseFloat(m[2]) * (m[3] === 'x' ? 1000 : 1) : 0;
        if (w > bestW) { bestW = w; best = m[1]; }
    });
    return best;
}
function _attrOf(tag, name) {
    const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(tag);
    return m ? (m[1] != null ? m[1] : m[2]) : '';
}
// نخستین <img> «واقعی»: نه ایموجی/آیکن/آواتار/لوگو/گراواتار/svg/data:؛ نه ریز (عرض یا ارتفاع < ۶۴)
function _firstContentImg(html) {
    const imgRe = /<img\b[^>]*>/gi; let m;
    while ((m = imgRe.exec(html))) {
        const tag = m[0];
        const w = parseInt(_attrOf(tag, 'width'), 10), h = parseInt(_attrOf(tag, 'height'), 10);
        if ((w > 0 && w < 64) || (h > 0 && h < 64)) continue;
        const srcset = _attrOf(tag, 'data-srcset') || _attrOf(tag, 'data-lazy-srcset') || _attrOf(tag, 'srcset');
        const cands = [_largestSrcset(srcset), _attrOf(tag, 'data-lazy-src'), _attrOf(tag, 'data-src'), _attrOf(tag, 'data-original'), _attrOf(tag, 'src')];
        const src = cands.map(_coverUrl).find(Boolean);
        if (!src) continue;
        if (/emoji|icon|avatar|logo|gravatar|sprite|spinner|loading|pixel/i.test(src + ' ' + _attrOf(tag, 'class') + ' ' + _attrOf(tag, 'id'))) continue;
        return src;
    }
    return '';
}
// جلد تب صوت: پلی‌لیست وردپرس ← صفت‌های data-cover/… ← background-image ← نخستین <img>
function _extractPaneCover(html) {
    html = _decodeHtmlUrls(html || '');
    if (!html) return '';
    const plRe = /<script[^>]*wp-playlist-script[^>]*>([\s\S]*?)<\/script>/gi; let pm;
    while ((pm = plRe.exec(html))) {
        try {
            for (const t of (JSON.parse(pm[1]).tracks || [])) {
                const c = _coverUrl(t && t.image && t.image.src) || _coverUrl(t && t.thumb && t.thumb.src);
                if (c) return c;
            }
        } catch (e) {}
    }
    const atRe = /[\s"'](?:data-cover|data-image|data-poster|data-thumb|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi; let am;
    while ((am = atRe.exec(html))) { const c = _coverUrl(am[1] != null ? am[1] : am[2]); if (c) return c; }
    const bgRe = /background(?:-image)?\s*:[^;{}]*?url\(\s*["']?([^"')]+?)["']?\s*\)/gi; let bm;
    while ((bm = bgRe.exec(html))) { const c = _coverUrl(bm[1]); if (c) return c; }
    return _firstContentImg(html);
}

function _extractPaneMedia(audioHtml, videoHtml) {
    const out = { audio: [], aparat: [], videos: [], iframes: [], cover: '' };
    const addAudio = (src, title, duration, cover) => {
        // شورت‌کد صوت وردپرس به آدرس «?_=1» اضافه می‌کند؛ همان فایل است
        src = (src || '').trim().replace(/[?&]_=\d+$/, '');
        if (!/^https?:\/\//i.test(src)) return;
        if (/^https?:\/\//i.test(title || '')) title = '';   // متن لینک خودِ آدرس است
        const prev = out.audio.find(t => t.src === src);
        if (prev) {
            if (!prev.title && title) prev.title = title;
            if (!prev.duration && duration) prev.duration = duration;
            if (!prev.cover && cover) prev.cover = cover;
            return;
        }
        out.audio.push({ src, title: title || '', duration: duration || '', cover: cover || '' });
    };
    const scan = (raw) => {
        const html = _decodeHtmlUrls(raw);
        // پلی‌لیست وردپرس (عنوان و مدت تراک‌ها را هم دارد)
        const plRe = /<script[^>]*wp-playlist-script[^>]*>([\s\S]*?)<\/script>/gi; let pm;
        while ((pm = plRe.exec(html))) {
            try { (JSON.parse(pm[1]).tracks || []).forEach(t => addAudio(t.src, t.title, t.meta && t.meta.length_formatted,
                _coverUrl(t.image && t.image.src) || _coverUrl(t.thumb && t.thumb.src))); } catch (e) {}
        }
        // لینک دانلود با متن (به‌عنوان عنوان تراک)
        const aRe = /<a\b[^>]*href=["']([^"']+\.(?:mp3|m4a|ogg|wav|aac)(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi; let am;
        while ((am = aRe.exec(html))) {
            const t = am[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
            addAudio(am[1], /^(دانلود|دریافت|download|صوت|فایل|audio|mp3)$/i.test(t) ? '' : t.slice(0, 200));
        }
        (html.match(/https?:\/\/[^\s"'<>()]+?\.(?:mp3|m4a|ogg|wav|aac)(?:\?[^\s"'<>()]*)?/gi) || []).forEach(u => addAudio(u));
        const apRe = /aparat\.com\/(?:video\/video\/embed\/videohash\/|embed\/(?:videohash\/)?|v\/)([a-zA-Z0-9]+)/gi; let ap;
        while ((ap = apRe.exec(html))) if (!out.aparat.includes(ap[1])) out.aparat.push(ap[1]);
        (html.match(/https?:\/\/[^\s"'<>()]+?\.(?:mp4|webm|mkv)(?:\?[^\s"'<>()]*)?/gi) || []).forEach(u => { if (!out.videos.includes(u)) out.videos.push(u); });
        // iframe دیگر (یوتیوب و ...) — در صفحه ممکن است lazy باشد
        const ifRe = /<iframe\b[^>]*?(?:data-lazy-src|data-src|src)=["'](https:\/\/[^"']+)["']/gi; let im;
        while ((im = ifRe.exec(html))) {
            const src = im[1];
            if (!/aparat\.com/i.test(src) && !out.iframes.includes(src)) out.iframes.push(src);
        }
    };
    scan(audioHtml);
    scan(videoHtml);
    out.cover = _extractPaneCover(audioHtml);
    // ویدیوی mp4 داخل تب صوت معمولاً نیست؛ ولی صوتِ داخل تب فیلم هم صوت حساب می‌شود
    return out;
}

module.exports = {
    _wpCacheGet, _wpCacheSet, _httpsReq,
    WP_SITE_HOST, _pageMediaCache, PAGE_MEDIA_TTL_MS, PAGE_MEDIA_EMPTY_TTL_MS,
    _fetchSitePage, _mdePaneHtml, _extractPaneMedia, _extractPaneCover,
};
