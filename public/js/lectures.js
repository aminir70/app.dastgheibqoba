// ====================================================
function _pnhLectures(fn){ pushBack(fn,'lectures'); }
// متغیرهای سخنرانی‌ها
// ====================================================
// همه درخواست‌های WP API از طریق سرور پروکسی می‌شوند (رفع CORS و مشکلات شبکه)
// اگر پروکسی سرور به WordPress دسترسی نداشت، مرورگر مستقیم متصل می‌شود
const _WP_DIRECT = 'https://dastgheibqoba.info/wp-json/wp/v2/';
async function wpFetch(path) {
    try {
        const res = await fetch('/api/wp?path=' + encodeURIComponent(path));
        if (res.ok) return res;
        // پروکسی خطا داد (سرور نمی‌تواند به WordPress وصل شود) — مستقیم از مرورگر امتحان کن
    } catch(e) { /* خطای شبکه — مستقیم امتحان */ }
    return fetch(_WP_DIRECT + path);
}
// ====================================================
// نسخهٔ محلی سرور (/api/lectures/*) + حافظهٔ گوشی
// سرور فهرست مطالب را از سایت کپی کرده (lib/wp-mirror.js)؛ پس فهرست‌ها بدون
// انتظار برای سایت می‌آیند. آخرین فهرست هر دسته روی گوشی هم می‌ماند: اول همان
// نشان داده می‌شود و اگر چیزی عوض شده بود، بی‌صدا به‌روز می‌شود.
// اگر نسخهٔ محلی آماده نباشد (503)، مثل قبل مستقیم از /api/wp خوانده می‌شود.
// ====================================================
// شکل فشردهٔ سرور {id,date,title,thumb} → شکل پاسخ وردپرس که بقیهٔ کد می‌شناسد
function _lecWp(p) {
    const o = { id: p.id, date: p.date, title: { rendered: p.title || '' } };
    if (p.thumb) o._embedded = { 'wp:featuredmedia': [{ source_url: p.thumb }] };
    return o;
}
async function lecLocal(path) {
    const r = await fetch('/api/lectures/' + path);
    if (!r.ok) throw new Error('local ' + r.status);
    return r.json();
}
const _LEC_LS = 'lec_v1:', _LEC_LS_MAX = 12;
function _lecCacheGet(key) {
    try { const v = localStorage.getItem(_LEC_LS + key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function _lecCacheSet(key, data) {
    const put = () => {
        localStorage.setItem(_LEC_LS + key, JSON.stringify(data));
        // فقط چند فهرست آخر بماند (قدیمی‌ترین بیرون)
        let idx = []; try { idx = JSON.parse(localStorage.getItem(_LEC_LS + '_idx') || '[]'); } catch (e) {}
        idx = idx.filter(k => k !== key); idx.push(key);
        while (idx.length > _LEC_LS_MAX) localStorage.removeItem(_LEC_LS + idx.shift());
        localStorage.setItem(_LEC_LS + '_idx', JSON.stringify(idx));
    };
    try { put(); } catch (e) {
        // حافظه پر است: همهٔ فهرست‌های ذخیره‌شده را پاک کن و یک‌بار دیگر
        try { Object.keys(localStorage).filter(k => k.startsWith(_LEC_LS)).forEach(k => localStorage.removeItem(k)); put(); } catch (e2) {}
    }
}
const _sameJson = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } };

// دسته‌های سایت: نسخهٔ محلی ← حافظهٔ گوشی ← مستقیم از سایت
async function getWPCategories() {
    try {
        const cats = await lecLocal('categories');
        if (Array.isArray(cats) && cats.length) { _lecCacheSet('cats', cats); return cats; }
    } catch (e) {}
    const cached = _lecCacheGet('cats');
    if (cached && cached.length) return cached;
    const res = await wpFetch('categories?per_page=100');
    if (!res.ok) throw new Error('API ERROR');
    return res.json();
}

let allWPCats = [];
let wpState = { view: 'main', mainCat: { id: null, name: '' }, currentCat: { id: null, name: '' } };
const TARGET_MAIN_CATS = ['تفسیر قرآن', 'محرم الحرام', 'مناسبت ها', 'رمضان المبارک'];
let cachedPosts = [];
let _lecPostsCache = { catId: null, posts: [] };


// ====================================================
// اجزای مشترک سخنرانی / اخبار / بیانیه‌ها (طراحی تازه؛ کلاس‌های md- و lc- در app.css)
// ====================================================
// عنوان مطلب وردپرس: تگ‌ها حذف، entityها decode — فقط متن ساده (هنگام درج escHtml بزنید)
function _wpTitle(p) {
    const raw = String((p && p.title && p.title.rendered) || '').replace(/<[^>]*>/g, '');
    return wpDecodeName(raw).trim() || 'بدون عنوان';
}
function _wpDate(d) {
    try { return toFa(new Date(d).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' })); }
    catch (e) { return ''; }
}
function _wpThumb(p) {
    const m = p && p._embedded && p._embedded['wp:featuredmedia'];
    return (m && m[0] && m[0].source_url) || '';
}
function _wpCoverHtml(p) {
    const cu = _wpThumb(p) ? safeUrl(_wpThumb(p)) : '';
    return cu ? `<img src="${cu}" alt="" loading="lazy"${act('error', '_mdImgErr', act.el, 'post')}>` : _mdPh('post');
}
// ردیف مطلب؛ fn = نام تابع بازکننده (شناسه را می‌گیرد)
function _wpPostRow(post, fn) {
    return `<button type="button" class="md-row lc-post"${act('click', fn, post.id)}>
        <span class="md-cv">${_wpCoverHtml(post)}</span>
        <span class="md-tx"><b class="md-t">${escHtml(_wpTitle(post))}</b><span class="md-d lc-date"><i class="far fa-calendar"></i>${escHtml(_wpDate(post.date))}</span></span>
        <i class="fas fa-chevron-left md-go"></i>
    </button>`;
}
// کارت شاخص (اولین مطلب دارای تصویر در فهرست اخبار)
function _wpFeatRow(post, fn) {
    return `<button type="button" class="lc-feat"${act('click', fn, post.id)}>
        <span class="lc-feat-cv">${_wpCoverHtml(post)}</span>
        <span class="lc-feat-tx"><b>${escHtml(_wpTitle(post))}</b><span class="md-d lc-date"><i class="far fa-calendar"></i>${escHtml(_wpDate(post.date))}</span></span>
    </button>`;
}
// فهرست مطالب با کارت شاخص اختیاری
function _wpPostsHtml(posts, fn, feat) {
    if (!Array.isArray(posts) || !posts.length) return _mdEmpty('fa-file-alt', 'هیچ نوشته‌ای یافت نشد', 'به‌زودی مطالب تازه اضافه می‌شود.');
    const first = feat && posts[0] && _wpThumb(posts[0]);
    return (first ? _wpFeatRow(posts[0], fn) : '') + posts.slice(first ? 1 : 0).map(p => _wpPostRow(p, fn)).join('');
}
// ردیف/کارت دسته؛ clickAttr = خروجی act('click', ...)
function _wpCatRow(c, clickAttr, kind) {
    const subs = allWPCats.filter(x => x.parent === c.id && x.count > 0).length;
    return _mdCatHtml({ click: clickAttr, name: wpDecodeName(c.name || 'بدون نام'), cover: '', kind: kind || 'lecture', subs: subs, count: c.count, unit: 'مطلب' });
}
function _wpSkel(n) {
    let h = '';
    for (let i = 0; i < (n || 5); i++) h += '<div class="md-sk"><i></i><span><b></b><b></b></span></div>';
    return `<div class="md-skel" role="status" aria-label="در حال دریافت اطلاعات">${h}</div>`;
}
function _wpSetSub(prefix, text) {
    const el = document.getElementById(prefix + '-header-sub');
    if (el) el.textContent = text || '';
}

// ---- تب‌های مطلب (متن | صوت | فیلم) ----
const _WP_PANES = [['text', 'fa-file-alt', 'متن'], ['audio', 'fa-headphones', 'صوت'], ['video', 'fa-video', 'فیلم']];
function _wpVideoHtml(m) {
    let h = '';
    m.iframes.forEach(src => { h += `<div class="lc-vp h_iframe-aparat_embed_frame"><iframe title="ویدیوی مطلب" scrolling="no" allowFullScreen="true" webkitallowfullscreen="true" mozallowfullscreen="true" src="${safeUrl(src)}"></iframe></div>`; });
    m.videos.forEach(src => { h += `<video controls src="${safeUrl(src)}" class="lc-video"></video>`; });
    return h;
}
function _wpTextHtml(media, post) {
    const featured = _wpThumb(post);
    const gal = (media.images || []).filter(src => src && src !== featured);
    let h = '';
    if (gal.length === 1) h += `<div class="lc-gal1"><img src="${escHtml(gal[0])}" alt="" loading="lazy" data-error="uiHideParent"></div>`;
    else if (gal.length > 1) h += `<div class="lc-gal">` + gal.map(src => `<a href="${safeUrl(src)}" target="_blank" rel="noopener" aria-label="نمایش تصویر"><img src="${escHtml(src)}" alt="" loading="lazy" data-error="uiHideParent"></a>`).join('') + `</div>`;
    return h + (media.cleanHtml || '');
}
function _wpTextLen(html) {
    const d = document.createElement('div'); d.innerHTML = html || '';
    return d.textContent.trim().length;
}
function _wpApplyPane(c, tabs, k, leaving) {
    if (leaving) {
        // پلیر ویدیو با رفتن به تب دیگر نمی‌ماند
        const prev = c.querySelector(':scope > .lc-pane.on');
        if (prev && prev.dataset.lcPane !== k) {
            prev.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) {} });
            prev.querySelectorAll('iframe').forEach(f => { const s = f.getAttribute('src'); f.setAttribute('src', s); });
        }
    }
    c.querySelectorAll(':scope > .lc-pane').forEach(p => p.classList.toggle('on', p.dataset.lcPane === k));
    if (tabs) tabs.querySelectorAll('.hx-tab').forEach(b => {
        const on = b.dataset.lcPane === k;
        b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
}
// تب‌ها را از روی بخش‌های پر می‌سازد. parts: {text (null = همان قبلی)، audio، video، n:{audio,video}}
// st (روی خود ظرف می‌ماند): {pane، auto، want، forceText}
function _wpMountPanes(c, tabs, parts, o) {
    o = o || {};
    const st = c._lc || (c._lc = { pane: null, auto: true, want: null, forceText: false });
    if (o.want) st.want = o.want;
    if (o.forceText) st.forceText = true;
    const keep = parts.text == null ? c.querySelector(':scope > .lc-pane-text') : null;
    if (keep) keep.remove();
    c.textContent = '';
    const present = [];
    _WP_PANES.forEach(([k]) => {
        let node = null;
        if (k === 'text' && keep) node = keep;
        else if (parts[k]) {
            node = document.createElement('div');
            node.className = 'lc-pane lc-pane-' + k; node.dataset.lcPane = k; node.setAttribute('role', 'tabpanel');
            node.innerHTML = parts[k];
        }
        if (node) { present.push(k); c.appendChild(node); }
    });
    if (o.pending) c.insertAdjacentHTML('beforeend', '<div class="lc-pending" role="status"><i></i>در حال دریافت صوت و ویدیو…</div>');
    else if (!present.length) c.insertAdjacentHTML('beforeend', _mdEmpty('fa-file-alt', 'متنی برای این مطلب ثبت نشده است'));
    // انتخاب تب
    const textLen = parts.text != null ? _wpTextLen(parts.text) : (keep ? keep.textContent.trim().length : 0);
    let pick = null;
    if (st.want && present.includes(st.want)) { pick = st.want; st.want = null; st.auto = false; }
    else if (!st.auto && st.pane && present.includes(st.pane)) pick = st.pane;
    else if (st.forceText && present.includes('text')) pick = 'text';
    else if (present.includes('text') && textLen >= 60) pick = 'text';
    else pick = present.find(k => k !== 'text') || present[0] || null;
    st.pane = pick;
    if (pick) _wpApplyPane(c, null, pick, false);
    if (tabs) {
        if (present.length > 1) {
            tabs.innerHTML = _WP_PANES.filter(([k]) => present.includes(k)).map(([k, ic, lbl]) => {
                const n = parts.n && parts.n[k] > 1 ? `<em>${toFa(parts.n[k])}</em>` : '';
                return `<button type="button" role="tab" id="${tabs.id}-${k}" aria-selected="${k === pick}" data-lc-pane="${k}" class="hx-tab${k === pick ? ' on' : ''}"${act('click', 'lcSetPane', k, act.el)}><i class="fas ${ic}"></i>${lbl}${n}</button>`;
            }).join('');
            tabs.classList.remove('hidden');
        } else { tabs.innerHTML = ''; tabs.classList.add('hidden'); }
    }
    return present;
}
function lcSetPane(k, btn) {
    const tabs = btn && btn.closest ? btn.closest('.lc-tabs') : null;
    const c = tabs ? document.getElementById(tabs.dataset.for) : null;
    if (!c) return;
    if (c._lc) { c._lc.pane = k; c._lc.auto = false; }
    _wpApplyPane(c, tabs, k, true);
}
// بعد از پایان دریافت صوت/ویدیو بدون تغییر: نشانگر انتظار برداشته شود
function _wpPendingDone(c) {
    const pend = c.querySelector('.lc-pending');
    if (pend) pend.remove();
    if (!c.querySelector(':scope > .lc-pane')) c.insertAdjacentHTML('beforeend', _mdEmpty('fa-file-alt', 'متنی برای این مطلب ثبت نشده است'));
}
// دسته‌های مطلب (از _embed) به‌صورت pill
function _wpCatPills(post, fallbackName) {
    let names = [];
    try {
        const terms = (post._embedded && post._embedded['wp:term']) || [];
        terms.forEach(g => (g || []).forEach(t => { if (t && t.taxonomy === 'category' && t.name) names.push(wpDecodeName(t.name)); }));
    } catch (e) {}
    if (!names.length && fallbackName) names = [fallbackName];
    return names.slice(0, 3).map(n => `<span class="lc-pill lc-pill-cat"><i class="fas fa-folder"></i>${escHtml(n)}</span>`).join('');
}
// تصویر شاخص (hero) یا پنهان
function _wpSetHero(el, url) {
    if (!el) return;
    if (url) { el.classList.remove('hidden'); const im = el.querySelector('img'); im.src = url; im.alt = ''; }
    else el.classList.add('hidden');
}

// ====================================================
// فهرست مطالب یک دسته
// ====================================================
const _LEC_PAGE = 30;
let _lecShown = _LEC_PAGE, _lecSortAsc = false;
function _lecSortedPosts() {
    if (!_lecSortAsc) return cachedPosts;
    return cachedPosts.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
}
function _renderLecturesList() {
    const postsView = document.getElementById('lectures-posts-view');
    if (!postsView) return;
    const all = _lecSortedPosts();
    if (!all.length) { postsView.innerHTML = _mdEmpty('fa-file-alt', 'هیچ نوشته‌ای در این بخش یافت نشد', 'به‌زودی مطالب تازه اضافه می‌شود.'); return; }
    const shown = all.slice(0, _lecShown);
    let h = shown.map(p => _wpPostRow(p, 'showWPSingleView')).join('');
    if (all.length > shown.length) h += `<button type="button" class="lc-more"${act('click', 'lcShowMore')}>نمایش بیشتر<em>${toFa(all.length - shown.length)} مطلب دیگر</em></button>`;
    postsView.innerHTML = h;
    _lcSetSh(wpState.currentCat.name, toFa(all.length) + ' مطلب', true);
}
function lcShowMore() { _lecShown += _LEC_PAGE; _renderLecturesList(); }
function lcToggleSort() {
    _lecSortAsc = !_lecSortAsc;
    _lecShown = _LEC_PAGE;
    _renderLecturesList();
}
// سربرگ بخش (md-sh): فقط در نمای زیردسته و فهرست مطالب
function _lcSetSh(title, count, sortable) {
    const sh = document.getElementById('lectures-sh');
    if (!sh) return;
    sh.classList.toggle('hidden', title == null);
    if (title == null) return;
    document.getElementById('lectures-sh-title').textContent = title;
    document.getElementById('lectures-sh-count').textContent = count || '';
    const chips = document.getElementById('lectures-sh-chips');
    if (chips) chips.classList.toggle('hidden', !sortable);
    const lb = document.getElementById('lectures-sort-label');
    if (lb) lb.textContent = _lecSortAsc ? 'قدیمی‌ترین' : 'جدیدترین';
}
function _lcHeader(title, sub) {
    document.getElementById('lectures-header-title').textContent = title;
    _wpSetSub('lectures', sub);
}

// ====================================================
// توابع سخنرانی‌ها (WP)
// ====================================================
// مطلبی که از بیرون (جستجو، «آخرین سخنرانی‌ها») باز شده: دفعهٔ بعد که خود تب
// سخنرانی‌ها باز شود، باید دسته‌ها را نشان دهد نه همان مطلب را
let _lecStandalone = false;
async function initWP(forceReset = false) {
    if (_lecStandalone) { _lecStandalone = false; forceReset = true; }
    if (allWPCats.length === 0) await fetchWPCategories();
    else if (forceReset || wpState.view === 'main') showWPMainCategories();
}

function setWPLoading(show) {
    const loading = document.getElementById('lectures-loading');
    if(!loading) return;
    if (show) { loading.classList.remove('hidden'); loading.classList.add('flex'); }
    else { loading.classList.add('hidden'); loading.classList.remove('flex'); }
}

async function fetchWPCategories() {
    const catView = document.getElementById('lectures-categories-view');
    // از حافظهٔ گوشی فوراً؛ بعد نسخهٔ تازه
    const cached = _lecCacheGet('cats');
    if (cached && cached.length && !allWPCats.length) { allWPCats = cached; showWPMainCategories(); }
    else setWPLoading(true);
    try {
        const cats = await getWPCategories();
        if (!Array.isArray(cats) || cats.length === 0) return;
        const changed = !_sameJson(cats, allWPCats);
        allWPCats = cats;
        if (changed && wpState.view === 'main' && _activeScreenName() === 'lectures') showWPMainCategories();
        else if (!cached) showWPMainCategories();
    } catch (e) {
        if (allWPCats.length) return;   // نسخهٔ حافظه نمایش داده شده — همان بماند
        catView.innerHTML = loadErrorHtml(['fetchWPCategories'], 'خطا در دریافت اطلاعات', 'col-span-2');
    } finally { setWPLoading(false); }
}


function renderCategoryGrid(cats, isMainView = false) {
    if (cats.length === 0) return _mdEmpty('fa-folder-open', 'هیچ موردی یافت نشد');
    return cats.map(c => {
        const catArgName = c.name ? wpDecodeName(c.name) : 'بدون نام';
        return _wpCatRow(c, act('click', 'handleCategoryClick', c.id, catArgName));
    }).join('');
}

function _lcShowOnly(view) {
    const ids = { main: 'lectures-categories-view', sub: 'lectures-categories-view', posts: 'lectures-posts-view', single: 'lectures-single-view' };
    ['lectures-categories-view', 'lectures-posts-view', 'lectures-single-view'].forEach(id => {
        const el = document.getElementById(id);
        const on = id === ids[view];
        el.classList.toggle('hidden', !on);
        if (id !== 'lectures-categories-view') el.classList.toggle('flex', on);
    });
}

function showWPMainCategories() {
    exitReadingMode();
    wpState.view = 'main';
    _lcHeader('سخنرانی‌ها', 'دسته‌ها و مطالب');
    _lcSetSh(null);
    _lcShowOnly('main');
    const catView = document.getElementById('lectures-categories-view');
    catView.className = 'md-cats md-grid lc-main';

    let mainCats = allWPCats.filter(c => TARGET_MAIN_CATS.includes(c.name.trim()));
    if (mainCats.length === 0) mainCats = allWPCats.filter(c => c.parent === 0 && c.count > 0);
    catView.innerHTML = renderCategoryGrid(mainCats, true);
}

function handleCategoryClick(catId, catName) {
    const children = allWPCats.filter(c => c.parent === catId && c.count > 0);
    if (wpState.view === 'main') wpState.mainCat = { id: catId, name: catName };
    if (children.length > 0) showWPSubCategories(catId, catName, children);
    else showWPPostsView(catId, catName);
}

function showWPSubCategories(parentId, parentName, children) {
    _pnhLectures(showWPMainCategories);
    exitReadingMode();
    wpState.view = 'sub';
    _lcHeader('سخنرانی‌ها', 'زیردسته‌ها');
    _lcSetSh(parentName, toFa(children.length) + ' دسته', false);
    _lcShowOnly('sub');
    const catView = document.getElementById('lectures-categories-view');
    catView.className = 'md-cats md-list';
    catView.innerHTML = renderCategoryGrid(children, false);
}

async function showWPPostsView(catId, catName) {
    const _prevView = wpState.view;
    const _prevMainCat = { ...wpState.mainCat };
    _pnhLectures(function() {
        withoutHistory(function() {
            if (_prevView === 'sub' && _prevMainCat.id) {
                const children = allWPCats.filter(c => c.parent === _prevMainCat.id && c.count > 0);
                showWPSubCategories(_prevMainCat.id, _prevMainCat.name, children);
            } else { showWPMainCategories(); }
        });
    });
    exitReadingMode();
    wpState.view = 'posts';
    wpState.currentCat = { id: catId, name: catName };
    _lcShowOnly('posts');
    const postsView = document.getElementById('lectures-posts-view');
    postsView.className = 'md-items md-list flex';
    _lcHeader('سخنرانی‌ها', _prevMainCat.id && _prevMainCat.name !== catName ? _prevMainCat.name : 'فهرست مطالب');
    _lcSetSh(catName, '', true);
    // برگشت (back) از متن: همان فهرستِ قبلاً گرفته‌شده — بدون دریافت دوباره
    if (_skipHistoryPush && _lecPostsCache.catId === catId && _lecPostsCache.posts.length) {
        cachedPosts = _lecPostsCache.posts;
        _renderLecturesList();
        return;
    }
    if (_lecPostsCache.catId !== catId) { _lecShown = _LEC_PAGE; _lecSortAsc = false; }
    postsView.innerHTML = '';

    const stillHere = () => wpState.view === 'posts' && wpState.currentCat.id === catId;
    const show = (posts) => {
        cachedPosts = posts;
        _lecPostsCache = { catId: catId, posts: posts };
        _renderLecturesList();
    };
    // ۱) آخرین فهرست ذخیره‌شده روی گوشی — فوری
    const cacheKey = 'cat:' + catId;
    const cached = _lecCacheGet(cacheKey);
    if (cached) show(cached.map(_lecWp));
    else setWPLoading(true);
    try {
        // ۲) نسخهٔ محلی سرور (یک درخواست سبک)
        let fresh = null;
        try { fresh = await lecLocal('posts?cat=' + catId); } catch (e) {}
        if (Array.isArray(fresh)) {
            _lecCacheSet(cacheKey, fresh);
            if (stillHere() && !_sameJson(fresh, cached)) show(fresh.map(_lecWp));
        } else if (!cached) {
            // ۳) نسخهٔ محلی آماده نیست — مثل قبل مستقیم از سایت، صفحه به صفحه
            let allPosts = [], page = 1;
            while (true) {
                const res = await wpFetch(`posts?categories=${catId}&_embed=1&per_page=100&page=${page}`);
                if (!res.ok) { if (page === 1) throw new Error('API ERROR'); break; }
                const batch = await res.json();
                if (!Array.isArray(batch) || batch.length === 0) break;
                allPosts = allPosts.concat(batch);
                if (batch.length < 100) break;
                page++;
            }
            if (stillHere()) show(allPosts);
        }
    } catch (e) {
        postsView.innerHTML = loadErrorHtml(['showWPPostsView', catId, act.s(catName)], 'خطا در دریافت نوشته‌ها');
    }
    setWPLoading(false);
}

function exitReadingMode() {
    const screen = document.getElementById('screen-lectures');
    if (screen) screen.classList.remove('reading-mode');
    const btnSet = document.getElementById('btn-lectures-settings');
    if (btnSet) btnSet.classList.add('hidden');
}

// ====================================================
// پلیر صوت مطلب (ظاهر .md-ap؛ شناسه‌های post-* را نوار «در حال پخش» و _paSyncUi می‌شناسند)
// ====================================================
function _paFmt(s) {
    if (!s || isNaN(s)) return '0:00';
    const m = Math.floor(s / 60), sec = Math.floor(s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
}
function _paProg(uid, a) {
    const p = document.getElementById('post-prog-' + uid), c = document.getElementById('post-ct-' + uid);
    if (p && a.duration) { const pct = (a.currentTime / a.duration) * 100; p.value = pct; p.style.setProperty('--p', pct + '%'); }
    if (c) c.textContent = toFa(_paFmt(a.currentTime));
}
function _paToggle(uid) {
    const audio = document.getElementById('post-audio-' + uid);
    if (!audio || !audio.src) return;
    if (!audio._paSetup) _paInitSingle(uid);
    const icon = document.getElementById('post-play-icon-' + uid);
    const cur = (window._paCur || {})[uid];
    if (audio.paused) {
        audio.play().catch(() => {});
        if (icon) icon.className = 'fas fa-pause';
        if (cur >= 0) { const ii = document.getElementById('post-item-icon-' + uid + '-' + cur); if (ii) ii.className = 'fas fa-pause'; }
    } else {
        audio.pause();
        if (icon) icon.className = 'fas fa-play';
        if (cur >= 0) { const ii = document.getElementById('post-item-icon-' + uid + '-' + cur); if (ii) ii.className = 'fas fa-play'; }
    }
}
function _paSeek(uid, val) {
    const a = document.getElementById('post-audio-' + uid);
    if (a && a.duration) a.currentTime = (val / 100) * a.duration;
    const p = document.getElementById('post-prog-' + uid);
    if (p) p.style.setProperty('--p', val + '%');
}
function _paSkip(uid, sec) {
    const a = document.getElementById('post-audio-' + uid);
    if (a) a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + sec));
}
function _paSpeed(uid, speed) {
    const a = document.getElementById('post-audio-' + uid);
    if (a) a.playbackRate = parseFloat(speed);
    document.querySelectorAll('[data-pa="' + uid + '"][data-speed]').forEach(btn => {
        const active = parseFloat(btn.dataset.speed) === parseFloat(speed);
        btn.classList.toggle('on', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}
function _paInitSingle(uid) {
    const a = document.getElementById('post-audio-' + uid);
    if (!a || a._paSetup) return; a._paSetup = true;
    a.addEventListener('timeupdate', () => _paProg(uid, a));
    a.addEventListener('loadedmetadata', () => { const d = document.getElementById('post-dt-' + uid); if (d && a.duration) d.textContent = toFa(_paFmt(a.duration)); });
    a.addEventListener('ended', () => { const i = document.getElementById('post-play-icon-' + uid); if (i) i.className = 'fas fa-play'; const p = document.getElementById('post-prog-' + uid); if (p) { p.value = 0; p.style.setProperty('--p', '0%'); } });
}
function _paItemState(uid, idx, on) {
    const ii = document.getElementById('post-item-icon-' + uid + '-' + idx); if (ii) ii.className = on ? 'fas fa-pause' : 'fas fa-play';
    const ib = document.getElementById('post-item-btn-' + uid + '-' + idx); if (ib) ib.classList.toggle('on', !!on);
}
function _paLoad(uid, idx) {
    const tracks = (window._paTr || {})[uid]; if (!tracks || !tracks[idx]) return;
    const tr = tracks[idx];
    const a = document.getElementById('post-audio-' + uid); if (!a) return;
    if (!window._paCur) window._paCur = {};
    const cur = window._paCur[uid];
    if (cur === idx) { _paToggle(uid); return; }
    if (cur >= 0) _paItemState(uid, cur, false);
    const wrap = document.getElementById('post-player-wrap-' + uid); if (wrap) wrap.classList.remove('hidden');
    const te = document.getElementById('post-cur-title-' + uid); if (te) te.textContent = tr.title || '';
    const ne = document.getElementById('post-cur-num-' + uid); if (ne) ne.textContent = toFa(idx + 1) + ' از ' + toFa(tracks.length);
    _paItemState(uid, idx, true);
    window._paCur[uid] = idx;
    _paCvTrack(uid, tr);
    if (!a._paSetup) {
        a._paSetup = true;
        a.addEventListener('timeupdate', () => _paProg(uid, a));
        a.addEventListener('loadedmetadata', () => { const d = document.getElementById('post-dt-' + uid); if (d && a.duration) d.textContent = toFa(_paFmt(a.duration)); });
        a.addEventListener('ended', () => {
            const c2 = (window._paCur || {})[uid], ts = (window._paTr || {})[uid];
            if (ts && c2 >= 0 && c2 < ts.length - 1) { _paLoad(uid, c2 + 1); return; }
            const pi2 = document.getElementById('post-play-icon-' + uid); if (pi2) pi2.className = 'fas fa-play';
            if (c2 >= 0) _paItemState(uid, c2, false);
        });
    }
    a.src = tr.src; a.play().catch(() => {});
    const pi = document.getElementById('post-play-icon-' + uid); if (pi) pi.className = 'fas fa-pause';
}
// آیکن‌های پلیر مطلب را با وضعیت واقعی عنصر یکی کن (نوار «در حال پخش» هم می‌تواند پخش/توقف کند)
function _paSyncUi(a) {
    if (!a || !a.id) return;
    const uid = a.id.replace('post-audio-', '');
    const playing = !a.paused && !a.ended;
    const pi = document.getElementById('post-play-icon-' + uid);
    if (pi) pi.className = playing ? 'fas fa-pause' : 'fas fa-play';
    const cur = (window._paCur || {})[uid];
    if (cur >= 0) {
        const ii = document.getElementById('post-item-icon-' + uid + '-' + cur);
        if (ii) ii.className = playing ? 'fas fa-pause' : 'fas fa-play';
    }
}
// از نوار «در حال پخش»: برگشت به مطلب سخنرانیِ در حال پخش — یک entry، back به صفحهٔ قبل
async function npOpenLecturePost(postId) {
    let post = cachedPosts.find(p => p.id === postId);
    if (!post) {
        try {
            const r = await wpFetch(`posts/${postId}?_embed=1`);
            if (r.ok) { post = await r.json(); cachedPosts = [post, ...cachedPosts]; }
        } catch (e) {}
    }
    if (!post) return;
    if (allWPCats.length === 0) getWPCategories().then(c => { if (Array.isArray(c)) allWPCats = c; }).catch(() => {});
    _lecStandalone = true;
    navToScreen('lectures', { init: false });
    withoutHistory(function() { wpState.currentCat = { id: null, name: '' }; showWPSingleView(postId); });
}
function _paInitAll(container) {
    (container || document).querySelectorAll('[data-pa-uid]').forEach(el => {
        const uid = el.dataset.paUid;
        if (!el.dataset.paTracks) return;
        try {
            const tr = JSON.parse(decodeURIComponent(el.dataset.paTracks));
            (window._paTr = window._paTr || {})[uid] = tr;
            (window._paCur = window._paCur || {})[uid] = -1;
        } catch(e) {}
    });
    // init single-track players immediately so loadedmetadata fires correctly
    (container || document).querySelectorAll('audio[id^="post-audio-"]').forEach(a => {
        const uid = a.id.replace('post-audio-', '');
        if (!(window._paTr || {})[uid]) _paInitSingle(uid);
    });
}
function _paCtrl(uid, src, duration) {
    let h = `<audio id="post-audio-${uid}"${src ? ' src="' + escHtml(src) + '"' : ''} class="hidden"></audio>`;
    h += `<div class="md-ap-prog" dir="ltr"><input type="range" id="post-prog-${uid}" aria-label="موقعیت پخش" value="0" min="0" max="100" step="0.1" class="md-range" ${act('input', '_paSeek', uid, act.value)}>`;
    h += `<div class="md-ap-times"><span id="post-ct-${uid}">۰:۰۰</span><span id="post-dt-${uid}">${duration ? toFa(duration) : '۰:۰۰'}</span></div></div>`;
    h += `<div class="md-ap-ctl lc-ctl" dir="ltr">`;
    h += `<button type="button" aria-label="۱۵ ثانیه عقب" title="۱۵ ثانیه عقب"${act('click', '_paSkip', uid, -15)} class="md-round md-skip"><i class="fas fa-undo"></i><span>۱۵</span></button>`;
    h += `<button type="button" aria-label="پخش یا توقف" id="post-play-btn-${uid}"${act('click', '_paToggle', uid)} class="md-play"><i id="post-play-icon-${uid}" class="fas fa-play"></i></button>`;
    h += `<button type="button" aria-label="۱۵ ثانیه جلو" title="۱۵ ثانیه جلو"${act('click', '_paSkip', uid, 15)} class="md-round md-skip"><i class="fas fa-redo"></i><span>۱۵</span></button>`;
    h += `</div><div class="md-ap-speed"><span>سرعت</span><div class="hx-tabs md-speeds" role="group" aria-label="سرعت پخش">`;
    for (const [s, lbl] of [[0.75, '۰.۷۵×'], [1, '۱×'], [1.25, '۱.۲۵×'], [1.5, '۱.۵×'], [2, '۲×']]) {
        h += `<button type="button"${act('click', '_paSpeed', uid, s)} data-pa="${uid}" data-speed="${s}" aria-pressed="${s === 1}" class="hx-tab${s === 1 ? ' on' : ''}">${lbl}</button>`;
    }
    h += `</div></div>`;
    return h;
}
// opts: {cover: نشانی تصویر شاخص مطلب، title: عنوان مطلب}؛ بدون تصویر → جای‌نگهدار پالتی _mdPh('audio')
// ---- جلد پلیر صوت مطلب ----
// ترتیب: جلد داخل خود فایل MP3 (ID3، از /api/audio-cover) ← جلد خود تراک/تب صوت صفحه ← تصویر شاخص مطلب ← جای‌نگهدار.
// وضعیت هر پلیر در window._paCv[uid] = {fb, chain, i}؛ آدرس جاری در window._paCover[uid] (نوار «در حال پخش» هم همین را می‌خواند).
function _paRawUrl(v) {
    v = String(v == null ? '' : v).trim().replace(/[\u0000-\u0020]/g, '');
    return v && safeUrl(v) ? v : '';
}
function _paIdCover(src) {
    const s = String(src || '').replace(/&amp;/g, '&').trim();
    return /^https?:\/\//i.test(s) ? '/api/audio-cover?u=' + encodeURIComponent(s) : '';
}
function _paCoverInner(url, uid) {
    if (!url) return _mdPh('audio');
    return `<img src="${safeUrl(url)}" alt="" data-pa-cv="${escHtml(uid)}" data-pa-src="${escHtml(url)}"${act('error', '_paCoverErr', act.el)}>`;
}
function _paUniq(a) { return a.filter((u, i) => u && a.indexOf(u) === i); }
function _paCvApply(uid) {
    const st = (window._paCv || {})[uid]; if (!st) return;
    const url = st.chain[st.i] || '';
    (window._paCover = window._paCover || {})[uid] = url;
    const el = document.getElementById('post-cover-' + uid);
    if (el) el.innerHTML = _paCoverInner(url, uid);
    if (typeof npRefresh === 'function') npRefresh();
}
// زنجیرهٔ جلد برای یک تراک
function _paCvTrack(uid, tr, noApply) {
    const st = (window._paCv || {})[uid]; if (!st) return;
    const own = _paRawUrl(tr && (tr.cover || tr.thumb));
    st.chain = _paUniq([_paIdCover(tr && tr.src), /\/wp-includes\/images\/media\//i.test(own) ? '' : own].concat(st.fb));
    st.i = 0;
    if (!noApply) _paCvApply(uid);
}
// آدرس جاری شکست خورد (img یا نوار در حال پخش): برو سراغ بعدی
function _paCvFail(uid, url) {
    const st = (window._paCv || {})[uid];
    if (!st || st.chain[st.i] !== url) return;
    st.i++;
    _paCvApply(uid);
}
function _paCoverErr(img) { _paCvFail(img.dataset.paCv, img.dataset.paSrc); }
// جلد صفحه دیرتر از متن می‌رسد (تب صوت): در همان پلیر بدون ساخت دوبارهٔ پنل
function _paApplyLateCover(root, pageCover) {
    const pc = _paRawUrl(pageCover); if (!pc || !root) return;
    root.querySelectorAll('[data-pa-cover]').forEach(el => {
        const uid = el.id.replace('post-cover-', '');
        const st = (window._paCv || {})[uid];
        if (!st || st.fb.includes(pc)) return;
        st.fb.unshift(pc);
        if (!st.chain.includes(pc)) st.chain.splice(st.chain.length ? 1 : 0, 0, pc);
        if (st.i >= 1) { st.i = st.chain.indexOf(pc); _paCvApply(uid); }
    });
}

function _buildAudioHtml(tracks, opts) {
    if (!tracks || tracks.length === 0) return '';
    opts = opts || {};
    const multi = tracks.length > 1;
    const uid = 'pa' + (Date.now() % 999999);
    if (!window._paCv) window._paCv = {};
    window._paCv[uid] = { fb: _paUniq([_paRawUrl(opts.pageCover), _paRawUrl(opts.cover)]), chain: [], i: 0 };
    _paCvTrack(uid, tracks[0], true);
    (window._paCover = window._paCover || {})[uid] = window._paCv[uid].chain[0] || '';   // نوار «در حال پخش»
    const coverHtml = `<div class="md-ap-cover" id="post-cover-${uid}" data-pa-cover>${_paCoverInner(window._paCv[uid].chain[0] || '', uid)}</div>`;
    const head = (titleHtml, subHtml, tools) => `<div class="md-ap-head">${coverHtml}<div class="md-ap-info">${titleHtml}${subHtml}${tools || ''}</div></div>`;
    let h = '';
    if (!multi) {
        const tr = tracks[0];
        const dl = `<div class="md-ap-tools"><a href="${safeUrl(tr.src)}" target="_blank" rel="noopener" download class="md-round" aria-label="دانلود فایل صوتی" title="دانلود"><i class="fas fa-download"></i></a></div>`;
        h += `<div class="md-ap lc-ap">${head(`<h3>${tr.title || 'فایل صوتی'}</h3>`, '<p>فایل صوتی</p>', dl)}${_paCtrl(uid, tr.src, tr.duration)}</div>`;
    } else {
        const tracksEnc = encodeURIComponent(JSON.stringify(tracks.map(t => ({ src: t.src, title: t.title || '', duration: t.duration || '', cover: t.thumb || '' }))));
        h += `<div data-pa-uid="${uid}" data-pa-tracks="${tracksEnc}" class="lc-multi">`;
        // پلیر مشترک (تا انتخاب قطعه پنهان)
        h += `<div id="post-player-wrap-${uid}" class="hidden md-ap lc-ap">${head(`<h3 id="post-cur-title-${uid}"></h3>`, `<p id="post-cur-num-${uid}"></p>`)}${_paCtrl(uid, '', '')}</div>`;
        h += `<div class="md-label"><i class="fas fa-headphones"></i>فایل‌های صوتی<em class="md-n">${toFa(tracks.length)}</em></div>`;
        h += `<div class="md-items md-list md-sq lc-trks">`;
        tracks.forEach((tr, i) => {
            h += `<div class="md-item md-audio" id="post-item-btn-${uid}-${i}">`;
            h += `<button type="button" class="md-it"${act('click', '_paLoad', uid, i)}><span class="md-cv"><span class="md-ph"><i id="post-item-icon-${uid}-${i}" class="fas fa-play"></i></span></span>`;
            h += `<span class="md-tx"><b class="md-t">${tr.title || toFa(i + 1)}</b>${tr.duration ? `<span class="md-d">${tr.duration}</span>` : ''}</span></button>`;
            h += `<a href="${safeUrl(tr.src)}" target="_blank" rel="noopener" download${act('click', 'uiNop')} data-stop class="md-fav" aria-label="دانلود" title="دانلود"><i class="fas fa-download"></i></a>`;
            h += `</div>`;
        });
        h += `</div></div>`;
    }
    return h;
}

// ====================================================
// متن کامل مطلب
// ====================================================
let _wpSingleTok = 0;
let _lecHl = null;   // {id, q}: کلمهٔ جستجویی که باید در متن همین مطلب هایلایت شود
async function showWPSingleView(postId) {
    let post = cachedPosts.find(p => p.id === postId);
    if (!post) return;
    const _tok = ++_wpSingleTok;
    // فقط برای همین بار و همین مطلب
    const _hlQuery = (_lecHl && _lecHl.id === postId) ? _lecHl.q : null;
    _lecHl = null;
    const _want = window._wpPanePref || null; window._wpPanePref = null;

    const _prevCatId = wpState.currentCat.id;
    const _prevCatName = wpState.currentCat.name;
    const _listTop = wpState.view === 'posts' ? document.getElementById('lectures-scroll').scrollTop : null;
    _pnhLectures(function() {
        withoutHistory(function() {
            if (_prevCatId) {
                showWPPostsView(_prevCatId, _prevCatName);
                // همان جای فهرست که بود (متن اسکرول مشترک را صفر کرده)
                if (_listTop != null) document.getElementById('lectures-scroll').scrollTop = _listTop;
            } else {
                showWPMainCategories();
            }
        });
    });

    wpState.view = 'single';
    window._wpSingleCtx = { screen: 'lectures', id: postId };   // نوار «در حال پخش» می‌داند صوت مال کدام مطلب است
    const screen = document.getElementById('screen-lectures');
    if (screen) screen.classList.add('reading-mode');
    const btnSet = document.getElementById('btn-lectures-settings');
    if (btnSet) btnSet.classList.remove('hidden');

    _lcSetSh(null);
    _lcShowOnly('single');

    const titleText = _wpTitle(post);
    _lcHeader(titleText, 'سخنرانی');
    if (typeof trackView === 'function') trackView('lectures', 'lecture', postId, titleText);
    document.getElementById('single-post-title').textContent = titleText;
    document.getElementById('single-post-date').textContent = _wpDate(post.date);
    document.getElementById('single-post-cats').innerHTML = _wpCatPills(post, _prevCatName);

    // مطلب قبلی فوراً پاک شود و صفحه از بالا شروع شود
    const _spc = document.getElementById('single-post-content');
    const tabs = document.getElementById('single-post-tabs');
    _spc._lc = null;
    _spc.innerHTML = '<div class="lc-pending" role="status"><i></i>در حال دریافت متن…</div>';
    tabs.classList.add('hidden'); tabs.innerHTML = '';
    _wpSetHero(document.getElementById('single-post-image'), _wpThumb(post));
    const _scroller = document.getElementById('lectures-scroll');
    if (_scroller) _scroller.scrollTop = 0;
    // پاسخی که دیر برسد و مال مطلب دیگری باشد کنار گذاشته می‌شود
    const stale = () => _tok !== _wpSingleTok || wpState.view !== 'single';

    // تب‌های صوت/فیلم صفحه — هم‌زمان با دریافت دوبارهٔ مطلب شروع می‌شود
    const pageMediaP = fetchPageMedia(postId);
    // Re-fetch individual post to get complete embedded data (esp. audio attachments)
    try {
        const r = await wpFetch(`posts/${postId}?_embed=1`);
        if (r.ok) {
            const fresh = await r.json();
            if (fresh && fresh.id === postId) {
                cachedPosts = cachedPosts.map(p => p.id === fresh.id ? fresh : p);
                post = fresh;
            }
        }
    } catch(e) {}
    if (stale()) return;

    const media = extractMediaFromPost(post);
    // صوت/ویدیوی بیشتر: پلی‌لیستی که وردپرس ناقص داده، و تب‌های «صوت»/«فیلم» صفحه
    const needExtra = (media.audioTracks.length === 0) || (media.hasAudioPlaylist && media.audioTracks.length < 2);
    const needPage = !media.audioTracks.length || (!media.iframes.length && !media.videos.length);

    const fixSingleTitle = (m) => { if (m.audioTracks.length === 1 && !m.audioTracks[0].title) m.audioTracks[0].title = escHtml(titleText); };
    const partsOf = (m, text) => {
        fixSingleTitle(m);
        return { text: text, audio: _buildAudioHtml(m.audioTracks, { cover: _wpThumb(post), pageCover: m.pageCover, title: titleText }), video: _wpVideoHtml(m), n: { audio: m.audioTracks.length, video: m.iframes.length + m.videos.length } };
    };
    const mediaSig = (m) => `${m.audioTracks.length}|${m.iframes.length}|${m.videos.length}`;
    const after = (root) => { _paInitAll(root); _fixContentLinks(root); convertDOMNumbers(root); };

    // ۱) متن را همین حالا نشان بده؛ صوت/ویدیوی تب‌ها بعداً از راه می‌رسد
    _wpMountPanes(_spc, tabs, partsOf(media, _wpTextHtml(media, post)), { pending: needExtra || needPage, want: _want, forceText: !!_hlQuery });
    _spc.style.fontSize = fontSize + 'px';
    after(_spc);
    if (_hlQuery) highlightQueryIn(_spc.querySelector('.lc-pane-text') || _spc, _hlQuery, { scroll: true, delay: 400 });

    const cp = _wpCatPills(post, _prevCatName);
    if (cp) document.getElementById('single-post-cats').innerHTML = cp;
    _wpSetHero(document.getElementById('single-post-image'), _wpThumb(post));

    // ۲) صوت/ویدیوی بیشتر (کندترین بخش — از خود سایت)
    if (!needExtra && !needPage) return;
    const before = mediaSig(media);
    const [extra, pm] = await Promise.all([
        needExtra ? _fetchPostAudioTracks(postId).catch(() => []) : Promise.resolve([]),
        needPage ? pageMediaP.catch(() => null) : Promise.resolve(null),
    ]);
    if (stale()) return;
    if (extra.length > media.audioTracks.length) media.audioTracks = _mergeAudioTracks(extra, media.audioTracks);
    if (needPage) mergePageMedia(media, pm);
    if (mediaSig(media) !== before) {
        _wpMountPanes(_spc, tabs, partsOf(media, null), { pending: false });
        after(_spc);
    } else {
        _paApplyLateCover(_spc, media.pageCover);
        _wpPendingDone(_spc);
    }
}

// دکمهٔ بازگشت هدر — همان مسیر دکمهٔ بک گوشی
function wpNavBack() { handleBackButton(); }

// ====================================================
// آخرین سخنرانی‌ها (صفحه اصلی)
// ====================================================
async function fetchLatestLectures() {
    // نتیجه به ماژول «تازه‌ها»ی خانه می‌رود (freshSet در home.js)؛ تب «مطالب»
    const render = (posts) => {
        window._latestPosts = Array.isArray(posts) ? posts : [];
        freshSet('posts', window._latestPosts);
    };
    const cached = _lecCacheGet('latest');
    if (cached && cached.length) render(cached.map(_lecWp));
    try {
        let fresh = null;
        try { fresh = await lecLocal('latest?n=10'); } catch (e) {}
        if (Array.isArray(fresh)) {
            _lecCacheSet('latest', fresh);
            if (!_sameJson(fresh, cached) || !(cached && cached.length)) render(fresh.map(_lecWp));
            return;
        }
        if (cached && cached.length) return;
        const res = await wpFetch('posts?per_page=10&_embed=1&orderby=date&order=desc');
        if (!res.ok) throw new Error();
        render(await res.json());
    } catch(e) {
        if (!(cached && cached.length)) freshSet('posts', null);
    }
}

function openLatestPost(postId) {
    const posts = window._latestPosts || [];
    const post = posts.find(p => p.id === postId);
    if (!post) return;
    if (allWPCats.length === 0) {
        getWPCategories().then(cats => { if (Array.isArray(cats)) allWPCats = cats; }).catch(() => {});
    }
    cachedPosts = posts;
    _lecStandalone = true;
    // سوئیچ به صفحه سخنرانی‌ها (بدون initWP) — یک entry: back مستقیم به صفحهٔ قبل
    navToScreen('lectures', { init: false });
    // نمایش پست بدون ثبت مجدد در تاریخچه
    withoutHistory(function() { showWPSingleView(postId); });
}

// ناوبری مستقیم برای لینک‌های داخلی بنر
async function openLectureCatById(catId) {
    if (allWPCats.length === 0) {
        try { allWPCats = await getWPCategories(); } catch(e) {}
    }
    const cat = allWPCats.find(c => c.id === catId);
    if (cat) handleCategoryClick(cat.id, cat.name);
}

// از نتیجهٔ جستجو: مطلب (شکل فشرده) را مستقیم نشان بده — یک entry: back به صفحهٔ قبل
function openLectureFromSearch(p) {
    if (!p) return;
    const post = _lecWp(p);
    _lecHl = { id: post.id, q: window._gsQ || '' };
    cachedPosts = [post, ...cachedPosts.filter(x => x.id !== post.id)];
    if (allWPCats.length === 0) getWPCategories().then(c => { if (Array.isArray(c)) allWPCats = c; }).catch(() => {});
    _lecStandalone = true;
    navToScreen('lectures', { init: false });
    withoutHistory(function() { wpState.currentCat = { id: null, name: '' }; showWPSingleView(post.id); });
}

async function openLecturePostById(postId) {
    try {
        let post = cachedPosts.find(p => p.id === postId);
        if (!post) {
            const r = await wpFetch(`posts/${postId}?_embed=1`);
            if (r.ok) { post = await r.json(); cachedPosts = [post, ...cachedPosts]; }
        }
        if (post) { wpState.view = 'posts'; showWPSingleView(postId); }
    } catch(e) {}
}

