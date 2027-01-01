// ====================================================
// Escape برای درج امن داده در HTML
// هر داده‌ای که از سرور/کاربر می‌آید و با innerHTML درج می‌شود
// باید از اینجا رد شود. escAttr برای مقدار داخل "..." است.
// ====================================================
function escHtml(v) {
    if (v === null || v === undefined) return '';
    return String(v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
// URL امن برای href/src — فقط http(s) یا مسیر داخلی
function safeUrl(v) {
    const u = String(v == null ? '' : v).trim().replace(/[\u0000-\u0020]/g, '');
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return escHtml(u);
    if (u.charAt(0) === '/' && u.charAt(1) !== '/') return escHtml(u);
    return '';
}
window.escHtml = escHtml;
window.safeUrl = safeUrl;

// نام دسته‌های وردپرس entity-دار می‌آید (&amp; …). وقتی نام داخل صفت رویداد درون‌خطی (onclick) می‌رفت مرورگر
// یک‌بار decode می‌کرد؛ حالا که با act() می‌رود همین decode را خودمان می‌کنیم تا عنوان‌ها یکسان بماند.
function wpDecodeName(s) {
    var t = document.createElement('textarea');
    t.innerHTML = String(s == null ? '' : s);
    return t.value;
}
window.wpDecodeName = wpDecodeName;

// بلوک خطای دریافت با دکمهٔ «تلاش دوباره». retry آرایهٔ ['نام‌تابع', ...آرگومان‌ها] است
// (همان loader با همان آرگومان‌ها؛ نوع آرگومان‌ها حفظ می‌شود: رشته → act.s(v)، عدد → Number(v))؛
// extraCls برای کلاس‌های چیدمان والد.
function loadErrorHtml(retry, message, extraCls) {
    return '<div class="' + (extraCls ? extraCls + ' ' : '') + 'flex flex-col items-center justify-center py-12 text-gray-400">' +
        '<i class="fas fa-wifi text-4xl mb-3 opacity-50"></i>' +
        '<p class="text-sm font-bold">' + escHtml(message || 'دریافت اطلاعات ممکن نشد') + '</p>' +
        '<button type="button"' + window.act.apply(null, ['click'].concat(retry)) + ' class="mt-4 bg-brand-50 text-brand-600 px-5 py-2 rounded-full text-xs font-bold shadow-sm">تلاش دوباره</button></div>';
}
window.loadErrorHtml = loadErrorHtml;

// ====================================================
// بررسی بارگذاری استایل‌ها هنگام لود
//
// قبلاً `typeof tailwind === 'undefined'` بررسی می‌شد؛ ولی Tailwind از CDN
// حذف شده و به CSS از پیش کامپایل‌شده تبدیل شده، پس آن global هیچ‌وقت وجود
// ندارد و پیام «خطا در بارگذاری» همیشه نمایش داده می‌شد. حالا خودِ CSS بررسی
// می‌شود و فقط وقتی splash هنوز روی صفحه است پیام داده می‌شود.
// ====================================================
window.addEventListener('load', () => {
    const splash = document.getElementById('loading-screen');
    if (!splash || splash.classList.contains('hidden') || splash.style.display === 'none' || splash.style.opacity === '0') return;
    // اگر tailwind.dist.css لود شده باشد، کلاس‌های utility اثر دارند
    const probe = document.createElement('div');
    probe.className = 'hidden';
    probe.style.position = 'absolute';
    document.body.appendChild(probe);
    const cssLoaded = getComputedStyle(probe).display === 'none';
    probe.remove();
    if (cssLoaded) return;
    const txt = document.getElementById('loading-text');
    const spn = document.getElementById('loading-spinner');
    if (txt) txt.innerHTML = '<span style="color:#ef4444;font-size:16px;">❌ خطا در بارگذاری</span><br><br>لطفاً صفحه را رفرش کنید.';
    if (spn) spn.style.display = 'none';
});

// ====================================================
// تبدیل اعداد انگلیسی به فارسی
// ====================================================
function toFa(n) { return String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }
// ====================================================
// هایلایت کلمه‌های جستجو داخل یک عنصر (نتایج جستجو، متن سخنرانی)
// هر کلمهٔ عبارت جدا هایلایت می‌شود و فرق ی/ي، ک/ك، ة/ه، اعراب و نیم‌فاصله مهم نیست
// (همان نرمال‌سازی سرور). متن اصلی دست نمی‌خورد؛ فقط دور هر یافته <mark> می‌آید.
// خروجی: اولین mark (برای اسکرول) یا null.
// ====================================================
function _hlNormalize(s) {
    // مثل _normFa ولی با نگاشت هر کاراکتر نرمال‌شده به جای آن در متن اصلی
    let out = '', map = [], lastSpace = true;
    for (let i = 0; i < s.length; i++) {
        let c = s[i];
        if (/[ً-ْٰـ]/.test(c)) continue;        // اعراب و کشیده
        if (c === 'ي' || c === 'ى') c = 'ی';
        else if (c === 'ك') c = 'ک';
        else if (c === 'ة') c = 'ه';
        else if (c === 'أ' || c === 'إ' || c === 'آ' || c === 'ٱ') c = 'ا';
        else if (c === '‌' || /\s/.test(c)) c = ' ';
        else c = c.toLowerCase().charAt(0);
        if (c === ' ') { if (lastSpace) continue; lastSpace = true; } else lastSpace = false;
        out += c; map.push(i);
    }
    return { text: out, map };
}
// متن ساده و نرمال‌شده برای «پیدا کردن» (بدون HTML؛ ی/ي، ک/ك، ة/ه، آ/ا، اعراب و تشدید، کشیده، نیم‌فاصله و رقم یکی می‌شوند)
function plainText(html) {
    return String(html == null ? '' : html)
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<\/?(p|br|div|li|ul|ol|h[1-6]|tr|td|th|table|blockquote|hr|section)\b[^>]*>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/gi, ' ').replace(/&zwnj;/gi, '\u200c').replace(/&quot;/gi, '"').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
}
function findNorm(s) {
    return String(s == null ? '' : s).toLowerCase()
        .replace(/[\u064b-\u0655\u0670\u0640]/g, '')
        .replace(/[\u064a\u0649]/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/\u0629/g, '\u0647').replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
        .replace(/[\u06f0-\u06f9\u0660-\u0669]/g, d => String(d.charCodeAt(0) & 15))
        .replace(/[\u200c\s]+/g, ' ').trim();
}
// جستجو در صفحه‌های یک کتاب ({name, text}): اول صفحه‌هایی که عبارت در عنوانشان است، بعد در متن؛ اگر عبارت کامل
// هیچ‌جا نبود، صفحه‌هایی که همهٔ کلمه‌ها را دارند. متن نرمال‌شده روی خود صفحه نگه داشته می‌شود (جستجوی بعدی سریع).
function searchPages(pages, query) {
    const q = findNorm(query);
    if (!q) return [];
    pages.forEach(p => { if (!p._sn) p._sn = { n: findNorm(p.name), t: findNorm(plainText(p.text)) }; });
    const inName = pages.filter(p => p._sn.n.includes(q));
    const inText = pages.filter(p => !p._sn.n.includes(q) && p._sn.t.includes(q));
    if (inName.length || inText.length) return inName.concat(inText);
    const words = q.split(' ').filter(w => w.length > 1);
    if (words.length < 2) return [];
    return pages.filter(p => words.every(w => p._sn.n.includes(w) || p._sn.t.includes(w)));
}
// تکه‌ای از متن (با اعراب اصلی) دور اولین یافته؛ اگر در متن نبود، ابتدای متن
function searchSnippet(html, query, len) {
    const src = plainText(html).replace(/\s+/g, ' ').trim();
    const { text, map } = _hlNormalize(src);
    const q = _hlNormalize(String(query)).text.trim();
    let at = q ? text.indexOf(q) : -1;
    if (at < 0) for (const w of q.split(' ')) { if (w.length > 1 && (at = text.indexOf(w)) >= 0) break; }
    let a = at > 0 ? Math.max(0, map[at] - 40) : 0;
    if (a) { const sp = src.indexOf(' ', a); if (sp >= 0 && sp < map[at]) a = sp + 1; }   // از وسط کلمه شروع نشود
    const b = a + (len || 140);
    return (a ? '… ' : '') + src.slice(a, b) + (b < src.length ? ' …' : '');
}
// opts.phrase: خود عبارت یک‌جا (نه کلمه‌به‌کلمه)
function highlightQueryIn(root, query, opts) {
    if (!root || !query) return null;
    opts = opts || {};
    const qn = _hlNormalize(String(query)).text.trim();
    const words = [...new Set((opts.phrase ? [qn] : qn.split(' ')).filter(w => w.length > 1))]
        .sort((a, b) => b.length - a.length);
    if (!words.length) return null;
    const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
        const par = n.parentElement;
        if (!par || par.closest('mark, script, style, textarea')) continue;
        if (n.nodeValue && n.nodeValue.trim()) nodes.push(n);
    }
    let first = null, total = 0;
    const MAX = opts.max || 300;
    for (const node of nodes) {
        if (total >= MAX) break;
        const orig = node.nodeValue;
        const { text, map } = _hlNormalize(orig);
        re.lastIndex = 0;
        const ranges = [];
        let m;
        while ((m = re.exec(text)) && total + ranges.length < MAX) {
            const os = map[m.index];
            let oe = map[m.index + m[0].length - 1] + 1;
            while (oe < orig.length && /[ً-ْٰـ]/.test(orig[oe])) oe++;   // اعرابِ آخر کلمه
            ranges.push([os, oe]);
            if (m[0].length === 0) re.lastIndex++;
        }
        if (!ranges.length) continue;
        const frag = document.createDocumentFragment();
        let pos = 0;
        for (const [os, oe] of ranges) {
            if (os > pos) frag.appendChild(document.createTextNode(orig.slice(pos, os)));
            const mark = document.createElement('mark');
            mark.className = 'search-hl';
            mark.style.cssText = 'background:#fde047;color:#1f2937;border-radius:3px;padding:0 2px;';
            mark.textContent = orig.slice(os, oe);
            frag.appendChild(mark);
            if (!first) first = mark;
            pos = oe;
        }
        if (pos < orig.length) frag.appendChild(document.createTextNode(orig.slice(pos)));
        node.parentNode.replaceChild(frag, node);
        total += ranges.length;
    }
    if (first && opts.scroll) setTimeout(() => { try { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }, opts.delay || 300);
    return first;
}

function convertDOMNumbers(el) {
    if (!el) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        if (/[0-9]/.test(node.nodeValue)) node.nodeValue = toFa(node.nodeValue);
    }
}

// ====================================================
// Toast
// ====================================================
function showToast(msg){const t=document.getElementById('toast');t.textContent=msg;t.style.opacity='1';t.style.pointerEvents='auto';t.style.transform='translate(-50%, -20px)';setTimeout(()=>{t.style.opacity='0';t.style.pointerEvents='none';t.style.transform='translate(-50%, 0)';},2500);}

// ====================================================
// مودال تصویر
// ====================================================
function openImageModal(src) {
    const modal = document.getElementById('image-modal');
    const img = document.getElementById('fullscreen-image');
    img.src = src;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    setTimeout(() => img.classList.remove('scale-95'), 10);
}

function closeImageModal() {
    const modal = document.getElementById('image-modal');
    const img = document.getElementById('fullscreen-image');
    img.classList.add('scale-95');
    setTimeout(() => {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        img.src = '';
    }, 300);
}

// ====================================================
// ====================================================
// لینک‌های خارجی — باز کردن در تب جدید
// ====================================================
function openWebView(url) {
    if (!url) return;
    window.open(url, '_blank');
}
function closeWebView() {}
function webviewGoBack() {}
function webviewReload() {
}

function webviewOpenExternal() {}
function webviewCopyUrl() {
    if (false) {
        showToast('لینک کپی شد');
    }
}

// ====================================================
// رهگیری سراسری لینک‌ها → باز کردن در مرورگر داخلی
// ====================================================
document.addEventListener('click', function(e) {
    const anchor = e.target.closest('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    // لینک‌های خالی و هش → بذار عادی عمل کنه (غیر http(s) هم پایین‌تر همین‌طور)
    if (!href || href.startsWith('#')) return;
    // لینک‌های دانلود مستقیم فایل → بذار دانلود بشه
    if (anchor.hasAttribute('download')) return;
    if (/\.(mp3|mp4|m4a|wav|ogg|mkv|webm|pdf|zip|rar|apk)(\?|$)/i.test(href)) return;
    // لینک‌های داخلی اپ (بدون http) → بذار عادی عمل کنه
    if (!href.startsWith('http://') && !href.startsWith('https://')) return;
    // لینک‌های به خود اپ → بذار عادی عمل کنه
    try {
        const linkHost = new URL(href).hostname;
        if (linkHost === window.location.hostname) return;
    } catch(ex) { return; }
    // اگه داخل iframe هست رهگیری نکن
    if (anchor.closest('iframe')) return;
    // اگه داخل پنل ادمین هست رهگیری نکن
    if (document.getElementById('admin-panel')) return;

    e.preventDefault();
    e.stopPropagation();
    openWebView(href);
}, true);

// ====================================================
// تزریق استایل به iframe
// ====================================================
function injectCSSIntoWebView() {
    const iframe = document.getElementById('audio-webview');
    if(!iframe) return;
    try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
        if (iframeDoc) {
            const style = iframeDoc.createElement('style');
            style.innerHTML = `
                header, footer, #masthead, #colophon,
                .site-header, .site-footer,
                .elementor-location-header, .elementor-location-footer,
                .main-header, .main-footer, nav.main-navigation
                { display: none !important; }
                body { padding-top: 0 !important; margin-top: 0 !important; }
            `;
            iframeDoc.head.appendChild(style);
        }
    } catch (e) {
        console.warn("CORS limitation for iframe styling.");
    }
}

function injectCSSIntoPaymentWebView() {
    const iframe = document.getElementById('payment-iframe');
    if (!iframe) return;
    try {
        const doc = iframe.contentDocument || iframe.contentWindow.document;
        if (doc) {
            const s = doc.createElement('style');
            s.innerHTML = `header,footer,#masthead,#colophon,.site-header,.site-footer,.elementor-location-header,.elementor-location-footer,.main-header,.main-footer,nav.main-navigation,.sidebar,.widget-area,#secondary{display:none!important;}body{padding-top:0!important;margin-top:0!important;}`;
            doc.head.appendChild(s);
        }
    } catch(e) {}
}

// ====================================================
// موتور استخراج رسانه (مشترک بین سخنرانی، رسانه، اخبار)
// ====================================================
// صوت/ویدیوی تب‌های «صوت» و «فیلم» صفحهٔ مطلب (قالب جدید سایت). این‌ها در
// REST وردپرس نیستند؛ سرور اپ خود صفحه را می‌خواند (/api/wp-post-media).
function fetchPageMedia(postId) {
    return fetch('/api/wp-post-media/' + encodeURIComponent(postId))
        .then(r => r.ok ? r.json() : null)
        .catch(() => null);
}
// فقط چیزی که در متن مطلب پیدا نشده از تب‌ها اضافه می‌شود (مطالب قدیمی دست نمی‌خورند)
function mergePageMedia(media, pm) {
    if (!pm || !pm.found) return media;
    // جلد تب صوت صفحه (جایگزین دوم؛ جلد اصلی ID3 خود فایل است) و جلد هر تراک
    if (pm.cover && !media.pageCover) media.pageCover = String(pm.cover);
    const _cvBySrc = {};
    (pm.audio || []).forEach(t => { if (t && t.cover) _cvBySrc[String(t.src).replace(/&amp;/g, '&')] = String(t.cover); });
    (media.audioTracks || []).forEach(t => { if (!t.thumb) t.thumb = _cvBySrc[String(t.src).replace(/&amp;/g, '&')] || ''; });
    if (!media.iframes.length && !media.videos.length) {
        media.iframes = (pm.aparat || []).map(h => `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(h)}/vt/frame`)
            .concat((pm.iframes || []).map(u => safeUrl(u)).filter(Boolean));
        media.videos = (pm.videos || []).map(u => safeUrl(u)).filter(Boolean);
    }
    if (!media.audioTracks.length && pm.audio && pm.audio.length) {
        media.audioTracks = pm.audio
            .map(t => ({ src: safeUrl(t.src), title: escHtml(t.title || ''), duration: escHtml(t.duration || ''), thumb: t.cover ? String(t.cover) : '' }))
            .filter(t => t.src);
        media.audios = media.audioTracks.map(t => t.src);
    }
    return media;
}

function extractMediaFromPost(post) {
    const postString = JSON.stringify(post).replace(/\\u002F/g, '/').replace(/\\+\//g, '/');

    let videos = [];
    let audioTracks = []; // [{src, title, duration, thumb}]
    let iframes = [];
    let images = [];

    const aparatRegex = /aparat\.com\/(?:video\/video\/embed\/videohash\/|embed\/(?:videohash\/)?|v\/)([a-zA-Z0-9]+)/gi;
    let amatch;
    const aparatHashes = new Set();
    while ((amatch = aparatRegex.exec(postString)) !== null) {
        if (!aparatHashes.has(amatch[1])) {
            aparatHashes.add(amatch[1]);
            iframes.push(`https://www.aparat.com/video/video/embed/videohash/${amatch[1]}/vt/frame`);
        }
    }

    // --- regex برای ویدیوهای مستقیم (نه mp3/صوت) ---
    const videoRegex = /https?:\/\/[^\s"'<>\\]+\.(mp4|mkv|webm)(?:\?[^\s"'<>\\]*)?/gi;
    (postString.match(videoRegex) || []).forEach(url => videos.push(url.replace(/\\+$/, '')));

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = post.content.rendered;

    // ۱. استخراج گالری/پلی‌لیست صوتی وردپرس (مهم‌ترین منبع)
    const seenSrcs = new Set();
    const addTrack = (src, title='', duration='', thumb='') => {
        const clean = src.trim();
        if (!clean) return;
        const existing = audioTracks.find(t => t.src === clean);
        if (existing) {
            if (!existing.title && title) existing.title = title;
            if (!existing.duration && duration) existing.duration = duration;
            return;
        }
        seenSrcs.add(clean);
        audioTracks.push({ src: clean, title, duration, thumb });
    };

    // روش ۱الف: regex روی HTML خام (مطمئن‌ترین روش)
    const rawHtml = post.content ? (post.content.rendered || '') : '';
    const playlistRegex = /<script[^>]+class=["'][^"']*wp-playlist-script[^"']*["'][^>]*>([\s\S]*?)<\/script>/gi;
    let plMatch;
    while ((plMatch = playlistRegex.exec(rawHtml)) !== null) {
        try {
            const jsonText = plMatch[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
            const data = JSON.parse(jsonText);
            if (data.tracks && Array.isArray(data.tracks)) {
                data.tracks.forEach(t => {
                    if (t.src) addTrack(
                        t.src,
                        t.title || '',
                        (t.meta && t.meta.length_formatted) || '',
                        (t.thumb && t.thumb.src) || ''
                    );
                });
            }
        } catch(e) {}
    }

    // روش ۱ب: querySelectorAll (فال‌بک برای مرورگرهایی که اسکریپت را در DOM نگه می‌دارند)
    tempDiv.querySelectorAll('script.wp-playlist-script').forEach(script => {
        try {
            const data = JSON.parse(script.textContent);
            if (data.tracks && Array.isArray(data.tracks)) {
                data.tracks.forEach(t => {
                    if (t.src) addTrack(
                        t.src,
                        t.title || '',
                        (t.meta && t.meta.length_formatted) || '',
                        (t.thumb && t.thumb.src) || ''
                    );
                });
            }
        } catch(e) {}
    });

    // ۲. استخراج از ضمیمه‌های WP REST API
    if (post._embedded && post._embedded['wp:attachment']) {
        post._embedded['wp:attachment'].forEach(group => {
            const items = Array.isArray(group) ? group : [group];
            items.forEach(att => {
                if (att.mime_type && att.mime_type.startsWith('audio/') && att.source_url) {
                    const title = (att.title && att.title.rendered) ? att.title.rendered : '';
                    addTrack(att.source_url, title);
                }
            });
        });
    }

    // ۳. استخراج از تگ <audio> مستقیم در HTML
    tempDiv.querySelectorAll('audio').forEach(el => {
        const src = el.getAttribute('src');
        if (src) addTrack(src);
        el.querySelectorAll('source').forEach(s => { if (s.getAttribute('src')) addTrack(s.getAttribute('src')); });
    });

    // ۴. لینک‌های دانلود فایل صوتی — عنوان لینک هم گرفته می‌شود
    tempDiv.querySelectorAll('a[href]').forEach(a => {
        const href = a.getAttribute('href') || '';
        if (href.match(/\.(mp3|m4a|wav|ogg)(\?|$)/i)) {
            const raw = a.textContent.trim();
            const title = /^(دانلود|دریافت|download|صوت|فایل|audio|mp3)$/i.test(raw) ? '' : raw;
            addTrack(href, title);
        }
    });

    // ۵. regex روی JSON string (فال‌بک)
    const audioRegex = /https?:\/\/[^\s"'<>\\]+\.(mp3|m4a|wav|ogg)(?:\?[^\s"'<>\\]*)?/gi;
    (postString.match(audioRegex) || []).forEach(url => addTrack(url.replace(/\\+$/, '')));

    // ۶. اگر تراک‌ها عنوان ندارند، از <li> های محتوا تطابق بده
    const noTitle = audioTracks.filter(t => !t.title);
    if (noTitle.length > 1) {
        const liTexts = Array.from(tempDiv.querySelectorAll('li'))
            .map(li => li.textContent.trim())
            .filter(t => t.length > 3 && t.length < 200 && !/^(دانلود|دریافت|بازگشت|download)$/i.test(t));
        if (liTexts.length === noTitle.length) {
            noTitle.forEach((tr, i) => { tr.title = liTexts[i]; });
            // حذف از cleanHtml چون توی پلیر نشون داده می‌شه
            tempDiv.querySelectorAll('li').forEach(li => {
                if (liTexts.includes(li.textContent.trim())) li.remove();
            });
            tempDiv.querySelectorAll('ul, ol').forEach(el => { if (!el.textContent.trim()) el.remove(); });
        }
    }

    // استخراج iframe آپارات از DOM
    tempDiv.querySelectorAll('iframe').forEach(ifr => {
        const src = ifr.getAttribute('src') || '';
        if (src.includes('aparat.com')) {
            const hm = src.match(/aparat\.com\/(?:video\/video\/embed\/videohash\/|embed\/(?:videohash\/)?|v\/)([a-zA-Z0-9]+)/i);
            if (hm && !aparatHashes.has(hm[1])) {
                aparatHashes.add(hm[1]);
                iframes.push(`https://www.aparat.com/video/video/embed/videohash/${hm[1]}/vt/frame`);
            }
        } else if (src && !src.includes('aparat.com')) {
            iframes.push(src);
        }
    });

    tempDiv.querySelectorAll('img').forEach(img => {
        if(img.src && !img.src.includes('emoji')) images.push(img.src);
    });

    const removeSelectors = [
        '.wp-playlist', '.wp-playlist-script', '.wp-playlist-current-item',
        '.wp-playlist-tracks', '.wp-playlist-item', '.wp-playlist-caption',
        '.wp-playlist-next', '.wp-playlist-prev', '.wp-playlist-playing',
        'audio', 'video', 'iframe', 'img',
        '.mejs-container', '.mejs-controls', '.mejs-time', '.mejs-layers',
        '.mejs-captions-button', '.mejs-volume-button', '.mejs-speed-button',
        '.wp-audio-shortcode', '.wp-video-shortcode',
        '.audio-player', '[class*="audio-player"]', '[class*="sound-player"]',
        '.app-player', '.app-player-header', '.app-waveform-wrap', '.app-waveform',
        '.app-time-row', '.app-time-tot', '.app-time-cur', '.app-controls',
        '.app-playlist', '.app-playlist-hd',
        'figure.wp-block-audio', 'figure.wp-block-video', 'figure.wp-block-embed',
        'figure.wp-block-image', 'figure.wp-block-gallery'
    ];
    tempDiv.querySelectorAll(removeSelectors.join(', ')).forEach(el => el.remove());

    tempDiv.querySelectorAll('a').forEach(a => {
        const href = (a.getAttribute('href') || '').toLowerCase();
        if(href.match(/\.(mp3|mp4|m4a|wav|ogg|mkv|webm)(\?|$)/)) a.remove();
    });

    let cleanHtml = tempDiv.innerHTML;
    cleanHtml = cleanHtml.replace(/\b(Play|Stop|Pause|Mute|Unmute|00:00)\b/gi, '');
    cleanHtml = cleanHtml.replace(/پخش|توقف|لیست پخش|صدا/g, '');
    cleanHtml = cleanHtml.replace(/متن تفسیر/g, '');
    cleanHtml = cleanHtml.replace(/صوت جلسه[:\s]*/g, '');
    cleanHtml = cleanHtml.replace(/فیلم جلسه[:\s]*/g, '');
    cleanHtml = cleanHtml.replace(/دریافت فایل صوتی/g, '');
    cleanHtml = cleanHtml.replace(/در حال بارگذاری\.*/gi, '');
    cleanHtml = cleanHtml.replace(/انتخاب آهنگ[.‌‍\s]*/g, '');
    cleanHtml = cleanHtml.replace(/Select\s+Track[.‌\s]*/gi, '');
    // پاک کردن نمایشگر زمان و سرعت پلیر وردپرس (اعداد انگلیسی و فارسی)
    cleanHtml = cleanHtml.replace(/[0-9۰-۹]+:[0-9۰-۹]{2}(\s*[\/]\s*[0-9۰-۹]+:[0-9۰-۹]{2})?/g, '');
    cleanHtml = cleanHtml.replace(/\b\d+[xX×]\b/g, '');

    tempDiv.innerHTML = cleanHtml;

    tempDiv.querySelectorAll('p, div, span, h1, h2, h3, h4, h5, h6, strong, b, em').forEach(el => {
        if (el.innerHTML.trim() === '' || el.innerHTML === '&nbsp;' || el.textContent.trim() === '') el.remove();
    });

    // آیا محتوا پلی‌لیست صوتی وردپرس دارد؟ (وردپرس گاهی اسکریپت تراک‌ها را در REST حذف می‌کند
    // و فقط یک <audio> باقی می‌ماند — در این حالت باید بقیه تراک‌ها از media endpoint گرفته شوند)
    const hasAudioPlaylist = /wp-playlist-script|class=["'][^"']*wp-playlist[^"']*["']/i.test(rawHtml);

    return {
        iframes:     [...new Set(iframes)],
        videos:      [...new Set(videos)],
        audioTracks, // [{src, title, duration, thumb}]
        audios:      audioTracks.map(t => t.src), // backward compat
        images:      [...new Set(images)],
        cleanHtml:   tempDiv.innerHTML,
        hasAudioPlaylist
    };
}

// لینک‌های داخل محتوای WP را در مرورگر/تب جدید باز کن
// (در حالت standalone PWA لینک بدون target باز نمی‌شود)
function _fixContentLinks(container) {
    if (!container) return;
    container.querySelectorAll('a[href]').forEach(a => {
        const href = a.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
        }
    });
}

// گرفتن تراک‌های صوتی پیوست‌شده به یک پست از media endpoint وردپرس
async function _fetchPostAudioTracks(postId) {
    try {
        const mr = await wpFetch(`media?parent=${postId}&media_type=audio&per_page=50&orderby=date&order=asc`);
        if (!mr.ok) return [];
        const items = await mr.json();
        if (!Array.isArray(items)) return [];
        return items.map(item => ({
            src: item.source_url || '',
            title: (item.title && item.title.rendered) ? item.title.rendered : '',
            duration: (item.media_details && item.media_details.length_formatted) || '',
            thumb: ''
        })).filter(t => t.src);
    } catch(e) { return []; }
}

// ادغام دو لیست تراک با حذف تکراری بر اساس src (ترتیب لیست اول حفظ می‌شود)
function _mergeAudioTracks(base, extra) {
    const out = base.slice();
    const seen = new Set(base.map(t => t.src));
    (extra || []).forEach(t => {
        if (t.src && !seen.has(t.src)) { seen.add(t.src); out.push(t); }
    });
    return out;
}
