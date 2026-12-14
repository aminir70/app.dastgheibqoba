// ====================================================
// صفحهٔ اصلی (طراحی تازه): تاریخ روز، «ادامهٔ مطالعه» و ماژول «تازه‌ها»
// (بقیهٔ خانه — اسلایدر، استوری، میانبرها، بنرها — در app.js و کتابخانهٔ خانه در books.js است)
// ====================================================

// ----------------------------------------------------
// خط تاریخ: جلالی (با همان کمک‌تابع‌های تقویم) + قمری (Intl، با تنظیم hijri_offset از پنل)
// ----------------------------------------------------
const _HX_WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

function _hxHijriText(offsetDays) {
    try {
        const d = new Date();
        d.setDate(d.getDate() + (offsetDays || 0));
        const f = new Intl.DateTimeFormat('fa-IR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
        // مرورگری که تقویم قمری ندارد بی‌صدا به تقویم دیگری برمی‌گردد؛ آن را نشان نمی‌دهیم
        if (!/islamic/.test(f.resolvedOptions().calendar || '')) return '';
        const parts = {};
        f.formatToParts(d).forEach(p => { parts[p.type] = p.value; });
        if (!parts.day || !parts.month || !parts.year) return '';
        return parts.day + ' ' + parts.month + ' ' + parts.year;
    } catch (e) { return ''; }
}

// میلادی → جلالی با تقویم خود مرورگر (Intl)؛ اگر نبود، کمک‌تابع تقویم برنامه.
// (کمک‌تابع قدیمی _gregToJal در بعضی روزها یک روز اختلاف دارد؛ برای تاریخ روز و برچسب فهرست‌ها از Intl استفاده می‌شود)
let _hxPersianFmt;
function _hxGregToJal(gy, gm, gd) {
    try {
        if (_hxPersianFmt === undefined) {
            const f = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
            _hxPersianFmt = /persian/.test(f.resolvedOptions().calendar || '') ? f : null;
        }
        if (_hxPersianFmt) {
            const p = {};
            _hxPersianFmt.formatToParts(new Date(gy, gm - 1, gd, 12)).forEach(x => { p[x.type] = x.value; });
            const jy = +p.year, jm = +p.month, jd = +p.day;
            if (jy && jm && jd) return [jy, jm, jd];
        }
    } catch (e) { _hxPersianFmt = null; }
    return _gregToJal(gy, gm, gd);
}
function _hxJalToday() { const n = new Date(); return _hxGregToJal(n.getFullYear(), n.getMonth() + 1, n.getDate()); }

function renderHomeDateLine() {
    const jEl = document.getElementById('home-date-jalali');
    const hEl = document.getElementById('home-date-hijri');
    const sEl = document.getElementById('home-date-sep');
    if (!jEl) return;
    try {
        const [jy, jm, jd] = _hxJalToday();
        jEl.textContent = _HX_WEEKDAYS[new Date().getDay()] + ' ' + toFa(jd) + ' ' + _jalMonthNames[jm - 1] + ' ' + toFa(jy);
    } catch (e) { jEl.textContent = ''; }
    let off = parseInt((window._siteSettings || {}).hijri_offset, 10);
    if (isNaN(off)) off = 0;
    off = Math.max(-2, Math.min(2, off));
    const h = _hxHijriText(off);
    if (hEl) { hEl.textContent = h; hEl.classList.toggle('hidden', !h); }
    if (sEl) sEl.classList.toggle('hidden', !h);
}

// ----------------------------------------------------
// ادامهٔ مطالعه: آخرین کتاب دیتابیسی که خوانده شده (کلیدهای book_<id>_last_read / book_<id>_page در localStorage؛
// کتاب‌خوان هر بار باز شدن و ورق زدن آن‌ها را به‌روز می‌کند)
// ----------------------------------------------------
function _hxLastReadBook() {
    let best = null;
    try {
        const books = (typeof allBooks !== 'undefined' && Array.isArray(allBooks)) ? allBooks : [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) || '';
            const m = /^book_(\d+)_last_read$/.exec(k);
            if (!m) continue;
            const t = parseInt(localStorage.getItem(k), 10);
            if (!t) continue;
            const id = +m[1];
            const book = books.find(b => +b.id === id);
            if (!book || book.book_type === 'pdf') continue;   // PDF در تب جدید باز می‌شود و صفحه‌ای ثبت نمی‌شود
            if (!best || t > best.t) best = { book, t };
        }
    } catch (e) { return null; }
    return best && best.book;
}

function renderContinueReading() {
    const box = document.getElementById('home-continue');
    if (!box) return;
    const book = _hxLastReadBook();
    if (!book) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    let saved = 0;
    try { saved = parseInt(localStorage.getItem('book_' + book.id + '_page') || '0', 10); } catch (e) {}
    if (isNaN(saved) || saved < 0) saved = 0;
    const total = parseInt(book.page_count, 10) || 0;
    if (total && saved > total - 1) saved = total - 1;
    const pageNo = saved + 1;
    const pct = total ? Math.max(1, Math.min(100, Math.round(pageNo / total * 100))) : 0;
    const cover = book.cover
        ? `<img src="${safeUrl(book.cover)}" alt="" loading="lazy" data-error="uiHideSelf">`
        : '';
    box.innerHTML = `<button type="button" class="hx-cont"${act('click', 'openContinueReading', +book.id)} aria-label="ادامهٔ مطالعهٔ ${escHtml(book.title || '')}">
        <span class="hx-cont-cover">${cover}</span>
        <span class="hx-cont-t">
            <small><i class="fas fa-book-open"></i> ادامهٔ مطالعه</small>
            <b>${escHtml(book.title || '')}</b>
            ${total ? `<span class="hx-bar"><i style="width:${pct}%"></i></span>` : ''}
            <span class="hx-cont-meta"><span>صفحهٔ ${toFa(pageNo)}${total ? ' از ' + toFa(total) : ''}</span>${total ? `<span>${toFa(pct)}٪</span>` : ''}</span>
        </span>
        <span class="hx-cont-go" aria-hidden="true"><i class="fas fa-chevron-left"></i></span>
    </button>`;
    box.classList.remove('hidden');
}

// صفحهٔ ذخیره‌شدهٔ همان کتاب را خود openBook برمی‌گرداند
function openContinueReading(bookId) { openBook(bookId); }

// ----------------------------------------------------
// «تازه‌ها»: یک کارت با تب (مطالب | صوت | ویدیو | تصاویر)
// داده‌ها را loaderهای موجود می‌دهند (freshSet): fetchLatestLectures، loadHomeLatestMedia
// ----------------------------------------------------
const _FRESH_KINDS = ['posts', 'audio', 'video', 'image'];
const _FRESH_META = {
    posts: { label: 'مطالب', all: 'همهٔ مطالب' },
    audio: { label: 'صوت', all: 'همهٔ صوت‌ها' },
    video: { label: 'ویدیو', all: 'همهٔ ویدیوها' },
    image: { label: 'تصاویر', all: 'همهٔ تصاویر' }
};
const _FRESH_LS = 'home_fresh_tab';
const _fresh = {
    posts: { s: 'idle', items: [] }, audio: { s: 'idle', items: [] },
    video: { s: 'idle', items: [] }, image: { s: 'idle', items: [] },
    sel: null, userPicked: false
};

function _hxStoredTab() { try { return localStorage.getItem(_FRESH_LS) || ''; } catch (e) { return ''; } }

// شروع بارگذاری یک یا چند منبع (نمایش اسکلت)
function freshBegin(kinds) {
    (kinds || _FRESH_KINDS).forEach(k => { if (_fresh[k]) _fresh[k].s = 'loading'; });
    renderFresh();
}
// items: آرایه (حتی خالی) = موفق؛ null = خطا
function freshSet(kind, items) {
    const f = _fresh[kind];
    if (!f) return;
    if (Array.isArray(items)) { f.s = 'ok'; f.items = items; } else { f.s = 'err'; f.items = []; }
    renderFresh();
}

function _hxJalParts(v) {
    if (!v) return null;
    const s = String(v);
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(s);
    if (m) return [+m[1], +m[2], +m[3]];
    const d = /^\d{4}-\d{2}-\d{2} \d/.test(s) ? new Date(s.replace(' ', 'T') + 'Z') : new Date(s);
    if (isNaN(d.getTime())) return null;
    return _hxGregToJal(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
function _hxDateLabel(v) {
    const p = _hxJalParts(v);
    if (!p || !p[1] || p[1] > 12) return '';
    let cur = 0;
    try { cur = _hxJalToday()[0]; } catch (e) {}
    return toFa(p[2]) + ' ' + _jalMonthNames[p[1] - 1] + (cur && p[0] !== cur ? ' ' + toFa(p[0]) : '');
}
function _hxIsNew(v) {
    if (!v) return false;
    const s = String(v);
    const d = /^\d{4}-\d{2}-\d{2} \d/.test(s) ? new Date(s.replace(' ', 'T') + 'Z') : new Date(s);
    const t = d.getTime();
    return !isNaN(t) && (Date.now() - t) < 7 * 86400000 && t <= Date.now() + 86400000;
}
function _hxDur(sec) {
    sec = parseInt(sec, 10);
    if (!sec || sec < 1) return '';
    return sec >= 60 ? toFa(Math.max(1, Math.round(sec / 60))) + ' دقیقه' : toFa(sec) + ' ثانیه';
}
function _hxMeta(parts) {
    return parts.filter(Boolean).map(p => `<span>${p}</span>`).join('');
}
const _HX_GRADS = ['g0', 'g1', 'g2'];

function _hxRow(i, thumbHtml, title, metaHtml, mainAct, btnCls, btnIcon, btnLabel) {
    return `<div class="hx-row">
        <button type="button" class="hx-row-main"${mainAct} aria-label="${escHtml(title)}">
            <span class="hx-th ${_HX_GRADS[i % 3]}">${thumbHtml}</span>
            <span class="hx-tx"><span class="hx-title">${escHtml(title)}</span><span class="hx-meta">${metaHtml}</span></span>
        </button>
        <button type="button" class="hx-act ${btnCls}"${mainAct} aria-label="${escHtml(btnLabel)}"><i class="fas ${btnIcon}"></i></button>
    </div>`;
}
function _hxThumb(src, iconCls, errFallback) {
    const img = src ? `<img src="${safeUrl(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-error="uiHideSelf">` : '';
    return `<i class="fas ${iconCls}"></i>${img}`;
}

function _hxPostTitle(p) {
    const raw = String((p && p.title && p.title.rendered) || '').replace(/<[^>]*>/g, '');
    return wpDecodeName(raw).trim() || 'بدون عنوان';
}

function _hxListHtml(kind) {
    const items = _fresh[kind].items;
    if (kind === 'posts') {
        return '<div class="hx-list">' + items.slice(0, 6).map((p, i) => {
            const emb = p._embedded && p._embedded['wp:featuredmedia'] && p._embedded['wp:featuredmedia'][0];
            const title = _hxPostTitle(p);
            const meta = _hxMeta([i === 0 && _hxIsNew(p.date) ? '<em class="hx-pill">تازه</em>' : '', _hxDateLabel(p.date)]);
            return _hxRow(i, _hxThumb(emb && emb.source_url, 'fa-file-alt'), title, meta,
                act('click', 'openHomePost', +p.id), 'ghost', 'fa-chevron-left', 'خواندن: ' + title);
        }).join('') + '</div>';
    }
    if (kind === 'audio') {
        return '<div class="hx-list">' + items.slice(0, 6).map((t, i) => {
            const title = String(t.title || '').trim() || 'بدون عنوان';
            const meta = _hxMeta([i === 0 && _hxIsNew(t.created_at) ? '<em class="hx-pill">تازه</em>' : '',
                _hxDateLabel(t.publish_date || t.created_at), _hxDur(t.duration), t.artist ? escHtml(t.artist) : '']);
            return _hxRow(i, _hxThumb(t.cover, 'fa-headphones'), title, meta,
                act('click', 'openHomeAudio', i), i === 0 ? 'play' : 'ghost', 'fa-play', 'پخش: ' + title);
        }).join('') + '</div>';
    }
    if (kind === 'video') {
        return '<div class="hx-list">' + items.slice(0, 6).map((v, i) => {
            const title = String(v.title || '').trim() || 'بدون عنوان';
            const meta = _hxMeta([i === 0 && _hxIsNew(v.created_at) ? '<em class="hx-pill">تازه</em>' : '',
                _hxDateLabel(v.publish_date || v.created_at)]);
            return _hxRow(i, _hxThumb(v.thumbnail || v._catCover, 'fa-video'), title, meta,
                act('click', 'openHomeVideo', i), i === 0 ? 'play' : 'ghost', 'fa-play', 'پخش ویدیو: ' + title);
        }).join('') + '</div>';
    }
    return '<div class="hx-imgs">' + items.slice(0, 8).map((ph, i) =>
        `<button type="button" class="hx-img"${act('click', 'openHomeImage', i)} aria-label="${escHtml(ph.title || 'نمایش تصویر')}"><i class="fas fa-image"></i><img src="${safeUrl(ph.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-error="uiHideSelf"></button>`
    ).join('') + '</div>';
}

function _hxGoAllAttr(kind) { return act('click', 'freshGoAll', act.s(kind)); }

function renderFresh() {
    const sec = document.getElementById('home-fresh-section');
    const tabs = document.getElementById('home-fresh-tabs');
    const body = document.getElementById('home-fresh-body');
    const more = document.getElementById('home-fresh-more');
    if (!sec || !tabs || !body || !more) return;
    const visible = _FRESH_KINDS.filter(k => _fresh[k].items.length > 0);
    const pending = _FRESH_KINDS.some(k => _fresh[k].s === 'idle' || _fresh[k].s === 'loading');
    const failed = _FRESH_KINDS.some(k => _fresh[k].s === 'err');

    // تب ذخیره‌شده هنوز در راه است: تا رسیدنش اسکلت می‌ماند (تا تب اول و بعد دوم نپرد)
    const stored = _hxStoredTab();
    const waitStored = !_fresh.userPicked && stored && _fresh[stored] && !_fresh[stored].items.length &&
        (_fresh[stored].s === 'idle' || _fresh[stored].s === 'loading');

    if (!visible.length || waitStored) {
        tabs.classList.add('hidden'); tabs.innerHTML = '';
        more.classList.add('hidden'); more.innerHTML = '';
        if (pending || waitStored) {
            sec.classList.remove('hidden');
            if (!body.querySelector('.hx-skel-row')) {
                body.innerHTML = '<div class="hx-skel-row"><i></i><span><b></b><b></b></span></div>'.repeat(3);
            }
        } else if (failed) {
            sec.classList.remove('hidden');
            body.innerHTML = loadErrorHtml(['freshReload'], 'دریافت تازه‌ها ممکن نشد', 'hx-err');
        } else {
            sec.classList.add('hidden');
            body.innerHTML = '';
        }
        return;
    }

    sec.classList.remove('hidden');
    // انتخاب تب: انتخاب خود کاربر، وگرنه آخرین تب ذخیره‌شده، وگرنه «مطالب»، وگرنه اولین تب دارای داده
    let sel = _fresh.sel;
    if (!(_fresh.userPicked && visible.includes(sel))) {
        sel = visible.includes(stored) ? stored : (visible.includes('posts') ? 'posts' : visible[0]);
    }
    _fresh.sel = sel;

    tabs.classList.remove('hidden');
    tabs.innerHTML = visible.map(k => {
        const on = k === sel;
        return `<button type="button" role="tab" id="fresh-tab-${k}" aria-selected="${on}" aria-controls="home-fresh-body" class="hx-tab${on ? ' on' : ''}"${act('click', 'freshSelectTab', act.s(k))}>${_FRESH_META[k].label}</button>`;
    }).join('');
    body.setAttribute('role', 'tabpanel');
    body.setAttribute('aria-labelledby', 'fresh-tab-' + sel);
    body.innerHTML = _hxListHtml(sel);
    more.classList.remove('hidden');
    more.innerHTML = `<button type="button" class="hx-morebtn"${_hxGoAllAttr(sel)}>${_FRESH_META[sel].all} <i class="fas fa-chevron-left"></i></button>`;
}

function freshSelectTab(kind) {
    if (!_fresh[kind] || !_fresh[kind].items.length) return;
    _fresh.sel = kind;
    _fresh.userPicked = true;
    try { localStorage.setItem(_FRESH_LS, kind); } catch (e) {}
    renderFresh();
}

function freshGoAll(kind) {
    if (kind === 'posts') navToScreen('lectures');
    else if (kind === 'audio') navToMediaTab('audio');
    else if (kind === 'video') navToMediaTab('video');
    else if (kind === 'image') navToMediaTab('photo');
}

// مطلب (سخنرانی) از کارت «تازه‌ها»: همان باز کردن «آخرین مطالب» قدیمی
function openHomePost(id) { openLatestPost(id); }

// دکمهٔ «تلاش دوباره» خطای ماژول
function freshReload() {
    freshBegin();
    try { fetchLatestLectures(); } catch (e) { freshSet('posts', null); }
    try { loadHomeLatestMedia(); } catch (e) {}
}

// تاریخ روز با تغییر روز/برگشت به برنامه تازه شود
document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { renderHomeDateLine(); } catch (e) {} } });
