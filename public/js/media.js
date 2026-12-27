// ====================================================
// متغیرهای رسانه
// ====================================================

// ====================================================
// علاقه‌مندی‌ها (Favorites)
// ====================================================
window._mfTmp = {}; // ذخیره موقت آیتم‌ها برای toggle

// JSON با بررسی وضعیت (پاسخ غیر OK خطا می‌دهد تا بلوک «تلاش دوباره» نشان داده شود)
async function _apiJson(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.json();
}
// آرگومان parentId برای عبارت retry (null یا عدد)
const _pidArg = (v) => v == null ? null : Number(v);

// ====================================================
// اجزای مشترک طراحی تازهٔ رسانه (کلاس‌های md- در app.css؛ دسکتاپ فقط desktop.css)
// ====================================================
const _MD_IC = { video: 'fa-video', audio: 'fa-headphones', photo: 'fa-images', lecture: 'fa-layer-group', post: 'fa-file-alt', book: 'fa-book' };
// جای‌نگهدار هم‌رنگ پالت برای جلد/بندانگشتیِ بدون تصویر (یا خراب)
function _mdPh(kind) { return '<span class="md-ph" aria-hidden="true"><i class="fas ' + (_MD_IC[kind] || 'fa-video') + '"></i></span>'; }
// کنش error تصویر: تصویر را با جای‌نگهدار عوض می‌کند
function _mdImgErr(img, kind) {
    img.removeAttribute('data-error');
    const ov = img.parentElement && img.parentElement.querySelector('.md-pl');
    if (ov) ov.remove();
    const t = document.createElement('template');
    t.innerHTML = _mdPh(kind);
    img.replaceWith(t.content.firstChild);
}
function _mdFavIcon(on) { return on ? '<i class="fas fa-heart"></i>' : '<i class="far fa-heart"></i>'; }
function _mdFavBtn(type, id) {
    const on = _isFav(type, id);
    return `<button type="button" class="mf-btn md-fav${on ? ' on' : ''}" data-ftype="${type}" data-fid="${escHtml(id)}" aria-pressed="${on}" aria-label="${on ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}"${act('click', 'toggleMediaFav', type, act.s(id))} data-stop>${_mdFavIcon(on)}</button>`;
}
function _mdEmpty(icon, text, sub, cls) {
    return `<div class="md-empty${cls ? ' ' + cls : ''}"><span class="md-empty-ic"><i class="fas ${icon}"></i></span><b>${escHtml(text)}</b>${sub ? `<p>${escHtml(sub)}</p>` : ''}</div>`;
}
// ردیف/کارت دسته (ویدیو، صوت، آلبوم عکس). o: {click, name, cover, kind, subs, count, unit}
// چیدمان (ردیف / کارت دوستونه / بزرگ) فقط با کلاس md-list|md-grid|md-large روی ظرف تعیین می‌شود.
function _mdCatHtml(o) {
    const cu = o.cover ? safeUrl(o.cover) : '';
    const cover = cu ? `<img src="${cu}" alt="" loading="lazy"${act('error', '_mdImgErr', act.el, o.kind)}>` : _mdPh(o.kind);
    const folder = Number(o.subs) > 0;
    const meta = folder ? `${toFa(o.subs)} زیردسته` : `${toFa(Number(o.count) || 0)} ${o.unit}`;
    return `<button type="button" class="md-row md-cat"${o.click}>
        <span class="md-cv">${cover}${folder ? '<em class="md-fold"><i class="fas fa-folder"></i></em>' : ''}</span>
        <span class="md-tx"><b class="md-t">${escHtml(o.name)}</b><span class="md-n">${meta}</span></span>
        <i class="fas fa-chevron-left md-go"></i>
    </button>`;
}
function _mdVideoThumb(v) {
    const thumb = v.thumbnail || v._catCover || '';
    if (!thumb) return _mdPh('video');
    return `<img src="${safeUrl(thumb)}" alt="" loading="lazy"${act('error', '_videoImgErr', act.el, act.s(v._catCover || ''))}><em class="md-pl"><i class="fas fa-play"></i></em>`;
}
function _mdDur(sec) { return Number(sec) > 0 ? `<em class="md-dur">${formatAudioTime(Number(sec))}</em>` : ''; }
// ردیف ویدیو. o: {click (پیش‌فرض playVideoItem)، sub (متن زیر عنوان)، noFav}
function _mdVideoItem(v, o) {
    o = o || {};
    const click = act('click', o.click || 'playVideoItem', v.id);
    const desc = (_mediaViewMode === 'large' && v.description && !o.sub) ? `<span class="md-ds">${escHtml(v.description)}</span>` : '';
    return `<div class="md-item${o.active ? ' on' : ''}" data-vid="${Number(v.id)}">
        <button type="button" class="md-it"${click}>
            <span class="md-cv">${_mdVideoThumb(v)}${_mdDur(v.duration)}</span>
            <span class="md-tx"><b class="md-t">${escHtml(v.title)}</b>${desc}${o.sub ? `<span class="md-d">${escHtml(o.sub)}</span>` : ''}${v.publish_date ? `<span class="md-d">${escHtml(toFa(v.publish_date))}</span>` : ''}</span>
        </button>
        ${o.noFav ? '<i class="fas fa-chevron-left md-go"></i>' : _mdFavBtn('video', v.id)}
    </div>`;
}
// ردیف قطعهٔ صوتی. idx = اندیس در audioBrowseTracks (یا null)؛ o: {click، sub، noFav، active}
function _mdAudioItem(tr, idx, o) {
    o = o || {};
    const click = o.click ? act('click', o.click, tr.id) : act('click', 'selectAudioBrowseTrack', idx);
    const cu = safeUrl(tr.cover || tr._catCover || '');
    const cover = cu ? `<img src="${cu}" alt="" loading="lazy"${act('error', '_mdImgErr', act.el, 'audio')}>` : _mdPh('audio');
    return `<div class="md-item md-audio${o.active ? ' on' : ''}"${idx != null ? ` id="audio-track-item-${idx}"` : ''}>
        <button type="button" class="md-it"${click}${o.active ? ' aria-current="true"' : ''}>
            <span class="md-cv">${cover}${o.active ? '<em class="md-eq"><i class="fas fa-volume-up"></i></em>' : ''}</span>
            <span class="md-tx"><b class="md-t">${escHtml(tr.title)}</b>${tr.artist ? `<span class="md-d">${escHtml(tr.artist)}</span>` : ''}${o.sub ? `<span class="md-d">${escHtml(o.sub)}</span>` : ''}${tr.publish_date ? `<span class="md-d">${escHtml(toFa(tr.publish_date))}${Number(tr.duration) > 0 ? ' · ' + formatAudioTime(Number(tr.duration)) : ''}</span>` : ''}</span>
        </button>
        ${o.noFav ? '<i class="fas fa-chevron-left md-go"></i>' : _mdFavBtn('audio', tr.id)}
    </div>`;
}
function _mdPhotoHtml(ph, idx) {
    return `<button type="button" class="md-photo"${act('click', 'openGalleryImage', idx)} aria-label="نمایش تصویر ${toFa(idx + 1)}"><img src="${safeUrl(ph.image)}" alt="${escHtml(ph.title || '')}" loading="lazy"></button>`;
}

// پخش ویدیو: بعدی‌ها و اشتراک‌گذاری
let _vpCur = null;
function _renderVideoRelated(item) {
    const wrap = document.getElementById('video-related-wrap');
    const box = document.getElementById('video-related');
    if (!wrap || !box) return;
    const all = videoCachedItems || [];
    const at = all.findIndex(v => v.id === item.id);
    const next = (at >= 0 ? all.slice(at + 1).concat(all.slice(0, at)) : all.filter(v => v.id !== item.id)).slice(0, 10);
    if (!next.length) { wrap.classList.add('hidden'); box.innerHTML = ''; return; }
    next.forEach(v => { window._mfTmp['video_' + v.id] = window._mfTmp['video_' + v.id] || {id: v.id, title: v.title, description: v.description || '', thumbnail: v.thumbnail || '', _catCover: v._catCover || '', embed_url: v.embed_url || ''}; });
    box.innerHTML = next.map(v => _mdVideoItem(v, { sub: '' })).join('');
    wrap.classList.remove('hidden');
}
async function shareCurrentVideo() {
    if (!_vpCur) return;
    const url = _vpCur.embed_url || '';
    try {
        if (navigator.share) await navigator.share({ title: _vpCur.title, url: url });
        else { await navigator.clipboard.writeText(url); if (typeof showToast === 'function') showToast('لینک ویدیو کپی شد'); }
    } catch (e) {}
}


function _getFavs() {
    try { return JSON.parse(localStorage.getItem('_mediaFavs') || '{"audio":[],"video":[]}'); }
    catch(e) { return {audio:[], video:[]}; }
}
function _saveFavs(f) { try { localStorage.setItem('_mediaFavs', JSON.stringify(f)); } catch(e) {} }
function _isFav(type, id) {
    return _getFavs()[type].some(x => String(x.id) === String(id));
}

function toggleMediaFav(type, id) {
    const f = _getFavs();
    if (!f[type]) f[type] = [];
    const idx = f[type].findIndex(x => String(x.id) === String(id));
    if (idx >= 0) {
        f[type].splice(idx, 1);
    } else {
        const item = window._mfTmp[type + '_' + id];
        if (item) f[type].push(item);
    }
    _saveFavs(f);
    // آپدیت دکمه‌های قلب (لیست‌ها، پخش‌کننده)
    const now = _isFav(type, id);
    document.querySelectorAll(`.mf-btn[data-ftype="${type}"][data-fid="${id}"]`).forEach(btn => {
        btn.classList.toggle('on', now);
        btn.setAttribute('aria-pressed', now ? 'true' : 'false');
        btn.setAttribute('aria-label', now ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها');
        btn.innerHTML = _mdFavIcon(now);
    });
    // اگه تب علاقه‌مندی بازه، دوباره رندر کن
    const fv = document.getElementById('media-content-favorites');
    if (fv && !fv.classList.contains('hidden')) renderFavoritesTab();
}

function switchFavTab(tab) {
    const videoBtn = document.getElementById('fav-tab-video');
    const audioBtn = document.getElementById('fav-tab-audio');
    const vList = document.getElementById('fav-video-list');
    const aList = document.getElementById('fav-audio-list');
    const isV = tab === 'video';
    if (videoBtn) { videoBtn.classList.toggle('on', isV); videoBtn.setAttribute('aria-selected', isV ? 'true' : 'false'); }
    if (audioBtn) { audioBtn.classList.toggle('on', !isV); audioBtn.setAttribute('aria-selected', isV ? 'false' : 'true'); }
    if (vList) vList.classList.toggle('hidden', !isV);
    if (aList) aList.classList.toggle('hidden', isV);
    renderFavoritesTab();
}

function renderFavoritesTab() {
    const f = _getFavs();
    const vList = document.getElementById('fav-video-list');
    const aList = document.getElementById('fav-audio-list');
    const empty = (icon, text) => `<div class="md-empty fv-empty"><span class="md-empty-ic"><i class="fas ${icon}"></i></span><b>${text}</b><p>با زدن <i class="far fa-heart"></i> کنار هر مورد، آن را اینجا نگه دارید.</p></div>`;
    // تعداد هر نوع روی تب‌ها
    [['video', f.video], ['audio', f.audio]].forEach(([k, arr]) => {
        const n = document.getElementById('fav-n-' + k);
        if (n) n.textContent = arr && arr.length ? toFa(arr.length) : '';
    });

    if (vList && !vList.classList.contains('hidden')) {
        vList.className = 'md-items md-list';
        if (!f.video || f.video.length === 0) {
            vList.innerHTML = empty('fa-film', 'هنوز فیلمی اضافه نشده');
        } else {
            vList.innerHTML = f.video.map(v => _mdVideoItem(v, { click: 'playFavVideo' })).join('');
        }
    }

    if (aList && !aList.classList.contains('hidden')) {
        aList.className = 'md-items md-list md-sq';
        if (!f.audio || f.audio.length === 0) {
            aList.innerHTML = empty('fa-headphones', 'هنوز صوتی اضافه نشده');
        } else {
            aList.innerHTML = f.audio.map(tr => _mdAudioItem(tr, null, { click: 'playFavAudio' })).join('');
        }
    }
}

function playFavVideo(id) {
    const f = _getFavs();
    const item = (f.video || []).find(v => String(v.id) === String(id));
    if (!item) return;
    window._mfTmp['video_' + id] = item;
    videoCachedItems = [item];
    switchMediaTab('video');
    setTimeout(() => playVideoItem(item.id), 80);
}

function playFavAudio(id) {
    const f = _getFavs();
    const item = (f.audio || []).find(tr => String(tr.id) === String(id));
    if (!item) return;
    window._mfTmp['audio_' + id] = item;
    switchMediaTab('audio');
    setTimeout(() => setAudioTracksAndPlay([item], 0), 80);
}

// هنگام خطای بارگذاری تصویر: سعی می‌کند از catCover استفاده کند، سپس gradient
function _videoImgErr(img, catCover) {
    img.removeAttribute('data-error'); // قبلاً img.onerror = null: این کنش فقط یک‌بار اجرا شود
    if (catCover && img.src !== catCover && !img.src.endsWith(catCover)) {
        img.src = catCover;
        // onerror را بعد از پایان همین رویداد می‌گذاریم، وگرنه همین خطای فعلی هم به آن می‌رسد (و جلد دسته هرگز دیده نمی‌شد)
        setTimeout(function() { img.onerror = function() { img.onerror = null; _mdImgErr(img, 'video'); }; }, 0);
    } else {
        _mdImgErr(img, 'video');
    }
}

// گالری ویدیو محلی
let _videoCatsLoaded = false;
let videoCachedItems = [];

// گالری محلی عکس
let galleryCurrentPhotos = [];
let galleryCurrentIndex = 0;

// گالری صوت
let audioCurrentTracks = [];
let audioCurrentIndex = -1;
// audioCurrentTracks/Index = صفِ در حال پخش (نوار «در حال پخش» و دکمه‌های قبلی/بعدی)؛
// audioBrowseTracks = فهرستی که در صفحهٔ پلی‌لیست دیده می‌شود. با باز کردن دستهٔ دیگر، صوتِ در حال پخش قطع نمی‌شود.
let audioBrowseTracks = [];
window._audioOrigin = 'playlist';   // 'single' (صفحهٔ پخش تکی) | 'playlist' (تب صوت): نوار پخش برای برگشتن
let audioEl = null;
let _audioCatsLoaded = false;

// ====================================================
// حالت نمایش (view mode)
// ====================================================
let _mediaViewMode = localStorage.getItem('mediaViewMode') || 'list';

function _viewClasses(context, shape) {
    const m = _mediaViewMode;
    if (context === 'photos') return 'md-photos' + (m === 'large' ? ' md-photos-lg' : '');
    return (context === 'cats' ? 'md-cats ' : 'md-items ') + (m === 'grid' ? 'md-grid' : m === 'large' ? 'md-large' : 'md-list') + (shape === 'sq' ? ' md-sq' : '');
}

const _viewModeIcons = { grid: 'fa-th', list: 'fa-list', large: 'fa-th-large' };

function toggleViewModeDropdown() {
    const dd = document.getElementById('view-mode-dropdown');
    if (!dd) return;
    dd.classList.toggle('hidden');
}

function _closeViewModeDropdown() {
    const dd = document.getElementById('view-mode-dropdown');
    if (dd) dd.classList.add('hidden');
}

function _syncViewModeUi() {
    const iconEl = document.getElementById('view-mode-icon');
    if (iconEl) iconEl.className = 'fas ' + (_viewModeIcons[_mediaViewMode] || 'fa-th');
    document.querySelectorAll('.view-mode-option').forEach(btn => {
        const active = btn.dataset.mode === _mediaViewMode;
        btn.classList.toggle('on', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
}
function setMediaViewMode(mode) {
    _mediaViewMode = mode;
    try { localStorage.setItem('mediaViewMode', mode); } catch (e) {}
    _closeViewModeDropdown();
    _syncViewModeUi();
    // بازرندر بخش فعال
    const videoContent = document.getElementById('media-content-video');
    const audioContent = document.getElementById('media-content-audio');
    const photoContent = document.getElementById('media-content-photo');
    if (videoContent && videoContent.style.display !== 'none') {
        const vcv = document.getElementById('video-categories-view');
        const vlv = document.getElementById('video-list-view');
        if (vcv && !vcv.classList.contains('hidden')) { _videoCatsLoaded=false; const top=_videoNavStack[_videoNavStack.length-1]; withoutHistory(()=>loadVideoCategories(top?top.id:null,top?top.name:'')); }
        else if (vlv && !vlv.classList.contains('hidden') && _currentVideoCatId) withoutHistory(()=>loadVideoList(_currentVideoCatId, document.getElementById('video-cat-title').textContent, 0));
    } else if (audioContent && audioContent.style.display !== 'none') {
        const acv = document.getElementById('audio-categories-view');
        const apv = document.getElementById('audio-playlist-view');
        if (acv && !acv.classList.contains('hidden')) { _audioCatsLoaded=false; const top=_audioNavStack[_audioNavStack.length-1]; withoutHistory(()=>loadAudioCategories(top?top.id:null,top?top.name:'')); }
        else if (apv && !apv.classList.contains('hidden') && audioBrowseTracks.length) {
            renderAudioTrackList();
        }
    } else if (photoContent && photoContent.style.display !== 'none') {
        const gcv = document.getElementById('gallery-categories-view');
        const gpv = document.getElementById('gallery-photos-view');
        if (gcv && !gcv.classList.contains('hidden')) { _galleryCatsLoaded=false; const top=_galleryNavStack[_galleryNavStack.length-1]; loadGalleryCategories(top?top.id:null,top?top.name:''); }
        else if (gpv && !gpv.classList.contains('hidden') && galleryCurrentPhotos.length) _reRenderGalleryPhotos();
    }
}

function _initViewModeButtons() { _syncViewModeUi(); }

function _reRenderGalleryPhotos() {
    const grid = document.getElementById('gallery-photos-grid');
    if (!grid || !galleryCurrentPhotos.length) return;
    grid.className = _viewClasses('photos') + ' w-full';
    grid.innerHTML = galleryCurrentPhotos.map(_mdPhotoHtml).join('');
}

// ====================================================
// تب‌های رسانه
// ====================================================
function switchMediaTab(tab) {
    // تشخیص تب فعلی قبل از تغییر
    const _tabs = ['video', 'audio', 'photo', 'favorites'];
    const _prevTab = _tabs.find(t => {
        const c = document.getElementById('media-content-' + t);
        return c && c.style.display !== 'none';
    }) || 'video';

    _tabs.forEach(t => {
        const btn = document.getElementById('tab-media-' + t);
        const content = document.getElementById('media-content-' + t);
        if (!btn || !content) return;
        btn.classList.toggle('on', t === tab);
        btn.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        if(t === tab) {
            content.classList.remove('hidden');
            content.style.display = 'block';
        } else {
            content.classList.add('hidden');
            content.style.display = 'none';
        }
    });

    const vc = document.getElementById('wp-media-player-container');
    if(tab !== 'video' && vc) vc.innerHTML = '';

    // مخفی کردن نوار پلی‌لیست صوت وقتی از تب صوت خارج می‌شیم
    const _hb = document.getElementById('audio-playlist-header-bar');
    if (tab !== 'audio') {
        if (_hb) _hb.classList.add('hidden');
    } else if (_hb && _isShown('audio-playlist-view')) {
        _hb.classList.remove('hidden');   // برگشت به تب صوت وقتی پلی‌لیست باز بوده: نوار عنوانش هم برگردد
    }
    if (!_skipHistoryPush) {
        // عوض کردن تب هم یک صفحه است: back به تب قبلی برمی‌گردد
        if (tab !== _prevTab) pushBack(function() { switchMediaTab(_prevTab); }, 'media');
        if (tab === 'video') initVideoGallery();
        if (tab === 'photo') initGallery();
        if (tab === 'audio') initAudioGallery();
        if (tab === 'favorites') { switchFavTab('video'); }
    }
}

// بستن منوهای کشویی با کلیک خارج از آن‌ها
document.addEventListener('click', function(e) {
    if (!e.target.closest('#view-mode-trigger') && !e.target.closest('#view-mode-dropdown')) {
        _closeViewModeDropdown();
    }
    if (!e.target.closest('#video-sort-btn') && !e.target.closest('#video-sort-dropdown')) {
        const dd = document.getElementById('video-sort-dropdown');
        if (dd) dd.classList.add('hidden');
    }
    if (!e.target.closest('#audio-sort-btn') && !e.target.closest('#audio-sort-dropdown')) {
        const dd = document.getElementById('audio-sort-dropdown');
        if (dd) dd.classList.add('hidden');
    }
});

function setMediaLoading(show) {
    const loading = document.getElementById('media-loading');
    const scr = document.getElementById('screen-media');
    if(!loading) return;
    // در حال بارگذاری فقط اسکلت دیده می‌شود (محتوای قبلی با کلاس md-loading پنهان می‌شود)
    loading.classList.toggle('hidden', !show);
    if (scr) scr.classList.toggle('md-loading', !!show);
}

async function initMedia() { _initViewModeButtons(); switchMediaTab('video'); }

// ====================================================
// جستجو در رسانه
// ====================================================
let _mediaSearchTimer = null;

function toggleMediaSearch() {
    const bar = document.getElementById('media-search-bar');
    if (!bar) return;
    const isOpen = bar.style.display === 'flex';
    if (!isOpen) {
        bar.classList.remove('hidden');
        bar.style.display = 'flex';
        const btn = document.getElementById('media-search-toggle');
        if (btn) { btn.classList.add('md-on'); btn.setAttribute('aria-expanded', 'true'); }
        setTimeout(() => document.getElementById('media-search-input')?.focus(), 80);
    } else {
        clearMediaSearch();
    }
}

function clearMediaSearch() {
    const bar = document.getElementById('media-search-bar');
    const results = document.getElementById('media-search-results');
    const inp = document.getElementById('media-search-input');
    const btn = document.getElementById('media-search-toggle');
    if (bar) { bar.style.display = 'none'; bar.classList.add('hidden'); }
    if (inp) inp.value = '';
    if (results) { results.style.display = 'none'; results.classList.add('hidden'); results.innerHTML = ''; }
    if (btn) { btn.classList.remove('md-on'); btn.setAttribute('aria-expanded', 'false'); }
}

function onMediaSearchDebounced(q) {
    if (_mediaSearchTimer) clearTimeout(_mediaSearchTimer);
    const results = document.getElementById('media-search-results');
    if (!q.trim()) {
        if (results) { results.style.display = 'none'; results.classList.add('hidden'); results.innerHTML = ''; }
        return;
    }
    _mediaSearchTimer = setTimeout(() => performMediaSearch(q.trim()), 380);
}

async function performMediaSearch(q) {
    const results = document.getElementById('media-search-results');
    if (!results) return;
    results.classList.remove('hidden');
    results.style.display = 'flex';
    results.innerHTML = '<div class="md-skel w-full"><div class="md-sk"><i></i><span><b></b><b></b></span></div><div class="md-sk"><i></i><span><b></b><b></b></span></div><div class="md-sk"><i></i><span><b></b><b></b></span></div></div>';
    try {
        const safeJson = async (r) => {
            if (!r.ok) { throw new Error('HTTP ' + r.status); }
            return r.json();
        };
        const [audioRes, videoRes] = await Promise.all([
            fetch('/api/audio/search?q=' + encodeURIComponent(q)).then(safeJson).catch(e => { console.warn('audio search failed', e); return null; }),
            fetch('/api/videos/search?q=' + encodeURIComponent(q)).then(safeJson).catch(e => { console.warn('video search failed', e); return null; })
        ]);
        if (audioRes === null && videoRes === null) {
            results.innerHTML = loadErrorHtml(['performMediaSearch', act.s(q)], 'جستجو ممکن نشد', 'w-full');
            return;
        }
        const aItems = Array.isArray(audioRes) ? audioRes : [];
        const vItems = Array.isArray(videoRes) ? videoRes : [];
        if (!aItems.length && !vItems.length) {
            results.innerHTML = `<div class="md-empty w-full"><span class="md-empty-ic"><i class="fas fa-search"></i></span><b>نتیجه‌ای یافت نشد</b><p>برای «${escHtml(q)}» چیزی پیدا نشد.</p></div>`;
            return;
        }
        let html = '';
        if (vItems.length) {
            html += `<div class="md-label"><i class="fas fa-video"></i>فیلم<span class="md-n">${toFa(vItems.length)}</span></div><div class="md-items md-list">`;
            html += vItems.map(v => {
                const thumb = v.thumbnail || v._catCover || '';
                window._mfTmp['video_' + v.id] = {id:v.id,category_id:v.category_id,title:v.title,description:v.description||'',thumbnail:thumb,_catCover:v._catCover||'',embed_url:v.embed_url||''};
                return _mdVideoItem(v, { sub: v.cat_name, noFav: true });
            }).join('');
            html += '</div>';
        }
        if (aItems.length) {
            html += `<div class="md-label"><i class="fas fa-headphones"></i>صوت<span class="md-n">${toFa(aItems.length)}</span></div><div class="md-items md-list md-sq">`;
            html += aItems.map(tr => {
                const coverSrc = tr.cover || tr._catCover || '';
                window._mfTmp['audio_' + tr.id] = {id:tr.id,category_id:tr.category_id,title:tr.title,artist:tr.artist||'',cover:coverSrc,url:tr.url||''};
                return _mdAudioItem(tr, null, { click: 'openAudioTrackById', sub: tr.cat_name, noFav: true });
            }).join('');
            html += '</div>';
        }
        results.innerHTML = html;
    } catch(e) {
        results.innerHTML = loadErrorHtml(['performMediaSearch', act.s(q)], 'خطا در جستجو', 'w-full');
    }
}

// ====================================================
// پخش زنده
// ====================================================
function _applyLivePageContent(s) {
    const titleEl = document.getElementById('live-page-title');
    const descEl = document.getElementById('live-page-description');
    const title = (s && s.live_page_title || '').trim();
    const desc = (s && s.live_page_description || '').trim();
    if (titleEl) {
        if (title) { titleEl.textContent = title; titleEl.classList.remove('hidden'); }
        else { titleEl.textContent = ''; titleEl.classList.add('hidden'); }
    }
    if (descEl) {
        if (desc) { descEl.textContent = desc; descEl.classList.remove('hidden'); }
        else { descEl.textContent = ''; descEl.classList.add('hidden'); }
    }
}

async function initLiveScreen() {
    const c = document.getElementById('live-embed-container');
    if (!c) return;
    c.innerHTML = `<div class="flex flex-col items-center justify-center py-20 text-gray-500 gap-3"><i class="fas fa-satellite-dish text-4xl opacity-30 animate-pulse"></i><p class="text-sm font-bold opacity-50">در حال بارگذاری...</p></div>`;
    _applyLivePageContent(null);
    try {
        const s = await sharedJson('/api/settings');
        const embedRaw = (s.live_embed || '').trim();
        const active = s.live_active === '1';
        _applyLivePageContent(s);
        if (!active || !embedRaw) {
            c.innerHTML = `<div class="flex flex-col items-center justify-center py-20 text-gray-400 gap-3"><i class="fas fa-satellite-dish text-4xl opacity-30"></i><p class="text-sm font-bold opacity-40">در حال حاضر پخش زنده‌ای وجود ندارد</p></div>`;
            return;
        }

        let iframeSrc = '';
        if (/^https?:\/\//.test(embedRaw)) {
            iframeSrc = embedRaw;
        } else {
            const m = embedRaw.match(/src\s*=\s*["']([^"']+)["']/i);
            if (m && m[1] && m[1] !== 'undefined' && /^https?:\/\//.test(m[1])) iframeSrc = m[1];
        }

        if (!iframeSrc) {
            c.innerHTML = `<div class="flex flex-col items-center justify-center py-20 text-gray-400 gap-3 px-6 text-center"><i class="fas fa-exclamation-triangle text-3xl opacity-40 mb-1"></i><p class="text-sm font-bold opacity-60">کد امبد نامعتبر است</p><p class="text-xs opacity-40">آدرس پخش در کد یافت نشد. لطفاً کد را از آپارات دوباره دریافت کنید یا فقط آدرس iframe را وارد کنید.</p></div>`;
            return;
        }

        c.innerHTML = `<div class="h_iframe-aparat_embed_frame"><span style="display:block;padding-top:57%"></span><iframe scrolling="no" allowfullscreen="true" webkitallowfullscreen="true" mozallowfullscreen="true" src="${escHtml(iframeSrc)}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;"></iframe></div>`;
    } catch(e) {
        c.innerHTML = `<div class="flex flex-col items-center justify-center py-16 text-gray-400 gap-3"><i class="fas fa-exclamation-circle text-3xl opacity-40"></i><p class="text-sm opacity-50">خطا در بارگذاری پخش زنده</p></div>`;
    }
}

// ====================================================
// گالری ویدیو آپارات محلی
// ====================================================

let _videoNavStack = [];

async function initVideoGallery() {
    if (_videoCatsLoaded) return;
    _videoNavStack = [];
    await loadVideoCategories(null, '');
}

async function loadVideoCategories(parentId, parentName) {
    if (parentId === null && _videoNavStack.length === 0) {
        if (typeof _loadMediaTabBanner === 'function') _loadMediaTabBanner('video');
    } else {
        if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    }
    setMediaLoading(true);
    const view = document.getElementById('video-categories-view');
    const listView = document.getElementById('video-list-view');
    const playerView = document.getElementById('video-player-view');
    if(listView) listView.classList.add('hidden');
    if(playerView) playerView.classList.add('hidden');
    if(view) view.classList.remove('hidden');

    // Update breadcrumb/back
    const backBtn = document.getElementById('video-cats-back-btn');
    const titleEl = document.getElementById('video-cats-title');
    const hdr = document.getElementById('video-cats-header');
    if(backBtn) backBtn.style.display = _videoNavStack.length > 0 ? '' : 'none';
    if(titleEl) titleEl.textContent = parentName || 'گالری ویدیو';
    if(hdr) { if(_videoNavStack.length > 0 || parentName) { hdr.classList.remove('hidden'); hdr.classList.add('flex'); } else { hdr.classList.add('hidden'); hdr.classList.remove('flex'); } }
    // بنر ریلز فقط در صفحهٔ اصلی ویدیو (سطح ریشه)
    const _reelsBanner = document.getElementById('video-reels-banner');
    if(_reelsBanner) _reelsBanner.classList.toggle('hidden', _videoNavStack.length > 0);

    try {
        const url = parentId != null ? `/api/videos/categories?parent_id=${parentId}` : '/api/videos/categories';
        const cats = await sharedJson(url);
        _videoCatsLoaded = true;

        // اگر هنگام انتظار برای پاسخ، کاربر مستقیم به لیست/پخش‌کننده رفته (مثلاً ویدیو از صفحهٔ خانه)، دسته‌ها دوباره نمایان نشوند
        const _catsWereHidden = view.classList.contains('hidden');
        view.className = _viewClasses('cats') + ' w-full';
        if (_catsWereHidden) view.classList.add('hidden');
        if(cats && cats.length > 0) {
            view.innerHTML = cats.map(cat => _mdCatHtml({
                click: cat.sub_count > 0 ? act('click', 'videoNavToSub', cat.id, act.s(cat.name), cat.video_count) : act('click', 'loadVideoList', cat.id, act.s(cat.name), cat.video_count),
                name: cat.name, cover: cat.cover, kind: 'video', subs: cat.sub_count, count: cat.video_count, unit: 'ویدیو'
            })).join('');
            const _ownV = _ownItemsOf(_videoNavStack, parentId);
            if (_ownV > 0) view.insertAdjacentHTML('afterbegin', _ownItemsCardHtml('loadVideoList', parentId, parentName, _ownV, 'ویدیوهای همین دسته', 'ویدیو', 'play'));
        } else {
            view.innerHTML = _mdEmpty('fa-film', 'دسته‌بندی‌ای وجود ندارد', '', 'col-span-full');
        }
    } catch(e) {
        if(view) view.innerHTML = loadErrorHtml(['loadVideoCategories', _pidArg(parentId), act.s(parentName)], 'خطا در بارگذاری', 'col-span-full');
    } finally { setMediaLoading(false); }
}

// دسته‌ای که هم زیردسته دارد و هم خودش آیتم دارد: آیتم‌های خودِ دسته هم باید قابل‌دسترسی باشند
// (قبلاً با ورود به دسته فقط زیردسته‌ها دیده می‌شد). own = تعداد آیتم‌های مستقیم دسته از پشتهٔ ناوبری.
function _ownItemsOf(stack, parentId) {
    const top = stack[stack.length - 1];
    return (top && top.id == parentId) ? (Number(top.own) || 0) : 0;
}
function _ownItemsCardHtml(loader, catId, catName, own, label, unit, icon) {
    return `<button type="button"${act('click', loader, catId, act.s(catName), own)} class="md-row md-own col-span-full">
        <span class="md-own-ic"><i class="fas fa-${icon}"></i></span>
        <span class="md-tx"><b class="md-t">${label}</b><span class="md-n">${toFa(own)} ${unit}</span></span>
        <i class="fas fa-chevron-left md-go"></i>
    </button>`;
}

function videoNavToSub(catId, catName, own) {
    _videoNavStack.push({id: catId, name: catName, own: Number(own) || 0});
    pushBack(backToVideoCategories, 'media');
    _videoCatsLoaded = false;
    loadVideoCategories(catId, catName);
}

async function loadVideoList(categoryId, title, count) {
    if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    // فقط وقتی از دسته‌ها وارد لیست می‌شویم (بارگذاری دوبارهٔ همین لیست entry نمی‌خواهد)
    if (!_isShown('video-list-view')) pushBack(backToVideoCategories, 'media');
    _currentVideoCatId = categoryId;
    setMediaLoading(true);
    const catsView = document.getElementById('video-categories-view');
    const listView = document.getElementById('video-list-view');
    const playerView = document.getElementById('video-player-view');
    const list = document.getElementById('video-items-list');

    if(catsView) catsView.classList.add('hidden');
    const _reelsBannerHide = document.getElementById('video-reels-banner');
    if(_reelsBannerHide) _reelsBannerHide.classList.add('hidden');
    if(playerView) playerView.classList.add('hidden');
    if(listView) { listView.classList.remove('hidden'); listView.classList.add('flex'); }
    const _vCatsHdr = document.getElementById('video-cats-header');
    if(_vCatsHdr) { _vCatsHdr.classList.add('hidden'); _vCatsHdr.classList.remove('flex'); }
    document.getElementById('video-cat-title').textContent = title;
    document.getElementById('video-count-badge').textContent = count > 0 ? `${toFa(count)} ویدیو` : '';
    if(list) list.innerHTML = '';
    const _contBox = document.getElementById('video-continue');
    if (_contBox) _contBox.classList.add('hidden');

    try {
        const sortParam = _videoSort === 'date' ? '?sort=date' : '';
        const items = await _apiJson(`/api/videos/categories/${categoryId}/items${sortParam}`);
        videoCachedItems = items;

        if(items && items.length > 0) {
            document.getElementById('video-count-badge').textContent = `${toFa(items.length)} ویدیو`;
            _renderVideoItems();
        } else {
            list.innerHTML = _mdEmpty('fa-video', 'هیچ ویدیویی در این دسته وجود ندارد');
        }
    } catch(e) {
        if(list) list.innerHTML = loadErrorHtml(['loadVideoList', Number(categoryId), act.s(title), Number(count) || 0], 'خطا در بارگذاری');
    } finally { setMediaLoading(false); }
}

// آخرین ویدیوی دیده‌شدهٔ هر دسته، روی همین گوشی: [[categoryId, videoId], …] (جدیدترین اول، حداکثر ۱۰۰ دسته)
const _VIDEO_LAST_KEY = 'video_last_seen';
function _videoLastAll() {
    try { const a = JSON.parse(localStorage.getItem(_VIDEO_LAST_KEY) || '[]'); return Array.isArray(a) ? a.filter(Array.isArray) : []; } catch (e) { return []; }
}
function _videoLastGet(catId) {
    const e = _videoLastAll().find(x => Number(x[0]) === Number(catId));
    return e ? Number(e[1]) : null;
}
function _videoLastSet(item) {
    const cid = Number(item.category_id);
    if (!cid || !Number(item.id)) return;
    try { localStorage.setItem(_VIDEO_LAST_KEY, JSON.stringify([[cid, Number(item.id)]].concat(_videoLastAll().filter(x => Number(x[0]) !== cid)).slice(0, 100))); } catch (e) {}
}
// شناسهٔ ردیفی که در فهرست فعلی نشان‌دار می‌شود: آخرین ویدیوی همین دسته، یا (فهرست روز تقویم و …) همان ویدیوی پخش‌شده
function _videoMarkId() {
    const id = _currentVideoCatId != null ? _videoLastGet(_currentVideoCatId) : null;
    return id != null ? id : (_vpCur ? Number(_vpCur.id) : null);
}
// کارت «ادامه از آخرین بخش مشاهده‌شده» بالای فهرست یک دسته
function _renderVideoContinue() {
    const box = document.getElementById('video-continue');
    if (!box) return;
    const id = _currentVideoCatId != null ? _videoLastGet(_currentVideoCatId) : null;
    const items = videoCachedItems || [];
    const v = id != null && items.length > 1 ? items.find(x => Number(x.id) === id) : null;
    box.classList.toggle('hidden', !v);
    box.innerHTML = v ? `<button type="button"${act('click', 'playVideoItem', v.id)} class="md-row md-own w-full">
        <span class="md-own-ic"><i class="fas fa-play"></i></span>
        <span class="md-tx"><span class="md-d">ادامه از آخرین بخش مشاهده‌شده</span><b class="md-t">${escHtml(v.title)}</b></span>
        <i class="fas fa-chevron-left md-go"></i>
    </button>` : '';
}

// فهرست و پخش‌کننده یک اسکرول مشترک دارند و پخش‌کننده آن را صفر می‌کند؛ هنگام برگشت، فهرست به همان جا می‌رود
let _videoListTop = 0;
function _mediaScroller() { return document.querySelector('#screen-media .md-scroll'); }
// top: جای قبلی اسکرول (یا null). اگر آخرین ویدیوی پخش‌شده آنجا دیده نشود (از «ویدیوهای بعدی» جلو رفته، فهرست تازه
// گرفته شده، …) همان ویدیو وسط صفحه می‌آید؛ در هر حال نشان‌دار می‌شود.
function _restoreVideoList(top) {
    const sc = _mediaScroller(), list = document.getElementById('video-items-list');
    if (!sc || !list) return;
    // کارت «ادامه» ممکن است تازه پیدا شده یا بلندتر شده باشد؛ فهرست نباید به همان اندازه جابه‌جا شود
    const before = list.offsetTop;
    _renderVideoContinue();
    if (top != null) sc.scrollTop = top > before ? top + list.offsetTop - before : top;
    const mark = _videoMarkId();
    let row = null;
    list.querySelectorAll('.md-item').forEach(el => {
        const on = mark != null && Number(el.dataset.vid) === mark;
        el.classList.toggle('on', on);
        if (on) row = el;
    });
    if (!row) return;
    const r = row.getBoundingClientRect(), b = sc.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) sc.scrollTop += r.top - b.top - (b.height - r.height) / 2;
}

function playVideoItem(itemId) {
    const item = videoCachedItems.find(v => v.id === itemId);
    if(!item) return;

    const sc = _isShown('video-list-view') && _mediaScroller();
    if (sc) _videoListTop = sc.scrollTop;
    // back از پخش: به لیستی که از آن آمدیم (پخش ویدیوی دیگر از همین‌جا entry نمی‌سازد)
    if (!_isShown('video-player-view')) pushBack(_isShown('video-list-view') ? backToVideoList : backToVideoCategories, 'media');
    _openVideoPlayer(item);
}

// عوض‌کردن src یک ایفریم بارشده یک entry به تاریخچهٔ مرورگر اضافه می‌کند و «بازگشت» بعدی فقط همان را برمی‌گرداند (انگار کار
// نکرده). ایفریم تازه entry نمی‌سازد، پس هر بار عنصر عوض می‌شود.
function _setVideoFrame(url) {
    const old = document.getElementById('video-aparat-iframe');
    if (!old) return;
    const f = old.cloneNode(false);
    f.src = url || 'about:blank';
    old.replaceWith(f);
}

// فقط پخش‌کنندهٔ این ویدیو دیده شود و بالای صفحه باشد: هر چیز دیگر تب ویدیو (دسته‌ها، لیست،
// بنر ریلز، بنر/اسلایدر رسانه) مخفی می‌شود. از لیست، خانه، علاقه‌مندی، جستجو و تقویم صدا زده می‌شود.
function _openVideoPlayer(item) {
    if (typeof npPauseForVideo === 'function') npPauseForVideo();
    if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    setMediaLoading(false);   // چرخانِ «در حال دریافت» دسته‌ها (هنوز در راه است) بالای پخش‌کننده نماند
    const hide = id => { const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.classList.remove('flex'); } };
    ['video-categories-view', 'video-list-view', 'video-cats-header', 'video-reels-banner'].forEach(hide);
    const playerView = document.getElementById('video-player-view');
    if(playerView) { playerView.classList.remove('hidden'); playerView.classList.add('flex'); }

    _vpCur = item;
    _videoLastSet(item);
    document.getElementById('video-player-title').textContent = item.title;
    _setVideoFrame(item.embed_url);
    if (typeof trackView === 'function') trackView('media', 'video', item.id, item.title);

    // تاریخ، علاقه‌مندی و اشتراک‌گذاری زیر پخش‌کننده
    window._mfTmp['video_' + item.id] = window._mfTmp['video_' + item.id] || {id: item.id, category_id: item.category_id, title: item.title, description: item.description || '', thumbnail: item.thumbnail || '', _catCover: item._catCover || '', embed_url: item.embed_url || ''};
    const dateEl = document.getElementById('video-player-date');
    if (dateEl) dateEl.textContent = item.publish_date ? toFa(item.publish_date) : '';
    const actEl = document.getElementById('video-player-actions');
    if (actEl) actEl.innerHTML = _mdFavBtn('video', item.id) + `<button type="button" class="md-fav" aria-label="اشتراک‌گذاری" title="اشتراک‌گذاری"${act('click', 'shareCurrentVideo')}><i class="fas fa-share-alt"></i></button>`;

    const descEl = document.getElementById('video-player-desc');
    if(item.description && item.description.trim()) {
        descEl.textContent = item.description;
        descEl.classList.remove('hidden');
    } else {
        descEl.classList.add('hidden');
    }
    _renderVideoRelated(item);
    // اسکرول لیست/دسته‌های قبلی نباید پخش‌کننده را پایین نگه دارد
    const sc = playerView && playerView.closest('.overflow-y-auto');
    if (sc) sc.scrollTop = 0;
}

function _renderVideoItems(pairs) {
    const list = document.getElementById('video-items-list');
    if (!list) return;
    const items = pairs || videoCachedItems.map((v, i) => ({v, i}));
    list.className = _viewClasses('items') + ' w-full';
    _renderVideoContinue();
    const mark = _videoMarkId();
    if (!items.length) {
        list.innerHTML = _mdEmpty('fa-calendar-times', 'ویدیویی در این تاریخ وجود ندارد');
        return;
    }
    list.innerHTML = items.map(({v}) => {
        const thumb = v.thumbnail || v._catCover || '';
        window._mfTmp['video_' + v.id] = {id: v.id, category_id: v.category_id, title: v.title, description: v.description||'', thumbnail: thumb, _catCover: v._catCover||'', embed_url: v.embed_url||''};
        return _mdVideoItem(v, { active: mark != null && Number(v.id) === mark });
    }).join('');
}

function backToVideoCategories() {
    const listView = document.getElementById('video-list-view');
    const playerView = document.getElementById('video-player-view');
    const listVisible = listView && !listView.classList.contains('hidden');
    const playerVisible = playerView && !playerView.classList.contains('hidden');

    _videoCatsLoaded = false;
    const catsView = document.getElementById('video-categories-view');
    if(listView) { listView.classList.add('hidden'); listView.classList.remove('flex'); }
    if(playerView) { playerView.classList.add('hidden'); playerView.classList.remove('flex'); _setVideoFrame(''); }
    if(catsView) catsView.classList.remove('hidden');

    // اگر از list/player برمی‌گردیم، در همان سطح فعلی بمانیم (پاپ نکنیم)
    if (listVisible || playerVisible) {
        const top = _videoNavStack[_videoNavStack.length - 1];
        loadVideoCategories(top ? top.id : null, top ? top.name : '');
        return;
    }
    // از خود cats view: یک سطح بالا برو
    if(_videoNavStack.length > 0) {
        _videoNavStack.pop();
        const prev = _videoNavStack[_videoNavStack.length - 1];
        loadVideoCategories(prev ? prev.id : null, prev ? prev.name : '');
    } else {
        loadVideoCategories(null, '');
    }
}

function backToVideoList() {
    const listView = document.getElementById('video-list-view');
    const playerView = document.getElementById('video-player-view');
    if(playerView) { playerView.classList.add('hidden'); playerView.classList.remove('flex'); _setVideoFrame(''); }
    if(listView) { listView.classList.remove('hidden'); listView.classList.add('flex'); }
    _restoreVideoList(_videoListTop);
}

// ====================================================
// نمای ریلز ویدیو — اسکرول عمودی تمام‌صفحه مثل اینستاگرام
// همهٔ داده‌های DB قبل از درج escape می‌شوند و src ایفریم از safeUrl رد
// می‌شود؛ ایفریم هم با createElement ساخته می‌شود نه با رشتهٔ HTML.
// ====================================================
let _reelsObserver = null;

// جمع‌آوری همهٔ ویدیوها با پیمایش دسته‌ها و زیردسته‌ها
async function _fetchAllVideos() {
    const out = [], seen = new Set();
    async function walk(parentId) {
        const url = parentId != null ? `/api/videos/categories?parent_id=${encodeURIComponent(parentId)}` : '/api/videos/categories';
        let cats = [];
        try { cats = await fetch(url).then(r => r.json()); } catch(e) {}
        if (!Array.isArray(cats)) return;
        for (const c of cats) {
            if (c.sub_count > 0) await walk(c.id);
            try {
                const items = await fetch(`/api/videos/categories/${encodeURIComponent(c.id)}/items`).then(r => r.json());
                if (Array.isArray(items)) items.forEach(v => { if (!seen.has(v.id)) { seen.add(v.id); out.push(v); } });
            } catch(e) {}
        }
    }
    await walk(null);
    return out;
}

// ریلز همهٔ ویدیوها (از ابتدای صفحهٔ ویدیو)
let _reelsLoading = false;
async function openAllVideoReels() {
    if (_reelsLoading) return;
    _reelsLoading = true;
    if (typeof showToast === 'function') showToast('در حال بارگذاری ویدیوها…');
    let items = [];
    try { items = await _fetchAllVideos(); } catch(e) {}
    _reelsLoading = false;
    if (!Array.isArray(items) || !items.length) { if (typeof showToast === 'function') showToast('ویدیویی برای نمایش نیست', false); return; }
    _renderReels(items, 'ریلز ویدیوها');
}

// ریلز ویدیوهای دستهٔ جاری
function openVideoReels() {
    const items = (typeof videoCachedItems !== 'undefined' && Array.isArray(videoCachedItems)) ? videoCachedItems : [];
    if (!items.length) { if (typeof showToast === 'function') showToast('ویدیویی برای نمایش نیست', false); return; }
    const catTitle = document.getElementById('video-cat-title');
    _renderReels(items, catTitle ? catTitle.textContent : 'ریلز');
}

// نسبت تصویر استوری (عرض ÷ ارتفاع): انتخاب ادمین ← خوانده‌شده از آپارات ← ۳:۴.
// پیش‌فرض ۳:۴ است چون نه ۹:۱۶ و نه ۳:۴ با آن بریده نمی‌شود. مقدار خودکارِ افقی یعنی ویدیوی عمودی با حاشیهٔ آماده داخل
// فایل ۱۶:۹ ضبط شده؛ نادیده گرفته می‌شود تا کوچک نشود.
function _reelsAspect(v) {
    const m = Number(v.aspect), a = Number(v.aspect_auto);
    if (m > 0) return Math.min(m, 1.7778);
    return a >= 0.3 && a <= 1 ? a : 0.75;
}

function _renderReels(items, title, startId) {
    if (typeof npPauseForVideo === 'function') npPauseForVideo();
    const screen = document.getElementById('video-reels-screen');
    const container = document.getElementById('reels-container');
    if (!screen || !container) return;
    const titleEl = document.getElementById('reels-title');
    if (titleEl) titleEl.textContent = title || 'ریلز';
    items = items.slice();
    if (startId != null) {
        // شروع از آیتم انتخاب‌شده (بدون شافل)؛ آیتم‌های استوری کلید `_key` دارند (ویدیو و تصویر ممکن است شناسهٔ یکسان داشته باشند)
        const idx = items.findIndex(v => (v._key != null ? v._key : v.id) === startId);
        if (idx > 0) { const sel = items.splice(idx, 1)[0]; items.unshift(sel); }
    } else {
        // نمایش تصادفی (روی کپی تا ترتیب لیست عادی دست‌نخورده بماند)
        for (let k = items.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); const t = items[k]; items[k] = items[j]; items[j] = t; }
    }
    container.innerHTML = items.map((v, i) => {
        if (v._kind === 'photo') {
            // اسلاید تصویر (استوری): تمام‌صفحه با contain روی پس‌زمینهٔ سیاه؛ بدون پخش و ایفریم
            let d = '';
            try { if (typeof _hxDateLabel === 'function') d = _hxDateLabel(v.created_at); } catch (e) {}
            const dateP = d ? `<p class="text-white/60 text-[11px] mt-1">${escHtml(d)}</p>` : '';
            return `<div class="reels-slide reels-photo snap-start snap-always relative w-full bg-black overflow-hidden" style="height:100%" data-idx="${i}" data-kind="photo">
                <img src="${safeUrl(v.image || '')}" alt="${escHtml(v.title || '')}" class="absolute inset-0 w-full h-full object-contain" style="object-fit:contain" referrerpolicy="no-referrer">
                <div class="absolute bottom-0 inset-x-0 p-4 pb-10 bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
                    ${v.title ? `<h3 class="text-white font-bold text-sm leading-snug line-clamp-2">${escHtml(v.title)}</h3>` : ''}
                    ${dateP}
                </div>
            </div>`;
        }
        const thumb = safeUrl(v.thumbnail || v._catCover || '');
        const poster = thumb ? `<img src="${safeUrl(thumb)}" class="absolute inset-0 w-full h-full object-cover opacity-50">` : '';
        const embed = safeUrl(v.embed_url || '');
        const dateStr = v.publish_date ? `<p class="text-white/60 text-[11px] mt-1">${escHtml(toFa(v.publish_date))}</p>` : '';
        // عمودی → cover (پر صفحه)، افقی → contain (واید) — بر اساس فلگ ادمین
        const mountCls = (v.vertical == 1 || v.vertical === '1' || v.vertical === true) ? 'cover' : 'contain';
        const ar = mountCls === 'cover' ? ` style="--ar:${_reelsAspect(v)}"` : '';
        return `<div class="reels-slide snap-start snap-always relative w-full bg-black overflow-hidden" style="height:100%" data-idx="${i}" data-embed="${embed}">
            <div class="reels-mount ${mountCls} absolute inset-0 overflow-hidden"${ar}></div>
            <div class="reels-poster absolute inset-0 flex items-center justify-center bg-black cursor-pointer">
                ${poster}
                <div class="relative w-16 h-16 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/40 shadow-lg"><i class="fas fa-play text-white text-xl mr-[-2px]"></i></div>
            </div>
            <div class="absolute bottom-0 inset-x-0 p-4 pb-10 bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
                ${v.title ? `<h3 class="text-white font-bold text-sm leading-snug line-clamp-2">${escHtml(v.title)}</h3>` : ''}
                ${dateStr}
            </div>
        </div>`;
    }).join('');
    screen.classList.remove('hidden'); screen.classList.add('flex');
    container.scrollTop = 0;
    container.querySelectorAll('.reels-slide').forEach(slide => {
        slide.addEventListener('click', () => _reelsMount(slide, true));
    });
    _reelsSetupObserver(container);
    const first = container.querySelector('.reels-slide');
    if (first) _reelsMount(first, false);
}

function _reelsMount(slide, autoplay) {
    if (!slide || slide.dataset.mounted === '1' || slide.dataset.kind === 'photo') return;
    const mount = slide.querySelector('.reels-mount');
    const poster = slide.querySelector('.reels-poster');
    if (!mount) return;
    let src = safeUrl(slide.dataset.embed || '');
    if (!src) return;
    if (autoplay && /aparat\.com/.test(src) && !/[?&]autoplay/i.test(src)) {
        src += (src.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=true';
    }
    // ساخت المان به‌جای رشتهٔ HTML تا آدرس هیچ‌وقت به‌عنوان markup تفسیر نشود
    const ifr = document.createElement('iframe');
    ifr.src = src;
    ifr.setAttribute('allow', 'autoplay; fullscreen');
    ifr.setAttribute('allowfullscreen', '');
    ifr.setAttribute('scrolling', 'no');
    mount.replaceChildren(ifr);
    if (poster) poster.style.display = 'none';
    slide.dataset.mounted = '1';
}

function _reelsUnmount(slide) {
    if (!slide || slide.dataset.mounted !== '1') return;
    const mount = slide.querySelector('.reels-mount');
    const poster = slide.querySelector('.reels-poster');
    if (mount) mount.replaceChildren();
    if (poster) poster.style.display = '';
    slide.dataset.mounted = '0';
}

function _reelsSetupObserver(container) {
    if (_reelsObserver) { try { _reelsObserver.disconnect(); } catch(e) {} }
    if (typeof IntersectionObserver === 'undefined') return;
    _reelsObserver = new IntersectionObserver((entries) => {
        entries.forEach(en => {
            if (en.isIntersecting && en.intersectionRatio >= 0.6) _reelsMount(en.target, true);
            else if (en.intersectionRatio < 0.2) _reelsUnmount(en.target);
        });
    }, { root: container, threshold: [0, 0.2, 0.6, 0.9] });
    container.querySelectorAll('.reels-slide').forEach(s => _reelsObserver.observe(s));
}

function closeVideoReels() {
    const screen = document.getElementById('video-reels-screen');
    const container = document.getElementById('reels-container');
    if (_reelsObserver) { try { _reelsObserver.disconnect(); } catch(e) {} _reelsObserver = null; }
    if (container) container.innerHTML = '';
    if (screen) { screen.classList.add('hidden'); screen.classList.remove('flex'); }
}

// ====================================================
// گالری عکس محلی
// ====================================================
let _galleryCatsLoaded = false;
let _galleryNavStack = []; // stack for breadcrumb navigation
let _currentGalleryCatId = null;

async function initGallery() {
    if (typeof _loadMediaTabBanner === 'function') _loadMediaTabBanner('photo');
    if (_galleryCatsLoaded) return;
    _galleryNavStack = [];
    await loadGalleryCategories(null, '');
}

function _renderGalleryCatGrid(cats, view, onClickFn) {
    // آلبوم‌ها کارت‌های جلددار هستند؛ حالت «فهرستی» هم شبکهٔ دوستونه می‌گیرد، «بزرگ» تک‌ستونه
    view.className = 'md-cats ' + (_mediaViewMode === 'large' ? 'md-large' : 'md-grid') + ' md-sq w-full';
    view.innerHTML = cats.map(cat => _mdCatHtml({
        click: onClickFn(cat), name: cat.name, cover: cat.cover, kind: 'photo', subs: cat.sub_count, count: cat.photo_count, unit: 'تصویر'
    })).join('');
}

async function loadGalleryCategories(parentId, parentName) {
    if (parentId === null && _galleryNavStack.length === 0) {
        if (typeof _loadMediaTabBanner === 'function') _loadMediaTabBanner('photo');
    } else {
        if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    }
    setMediaLoading(true);
    const view = document.getElementById('gallery-categories-view');
    const photosView = document.getElementById('gallery-photos-view');
    if(photosView) { photosView.classList.add('hidden'); photosView.classList.remove('flex'); }
    if(view) view.classList.remove('hidden');

    // Update breadcrumb/back button
    const backBtn = document.getElementById('gallery-back-btn');
    const titleEl = document.getElementById('gallery-cat-list-title');
    const hdr = document.getElementById('gallery-cats-header');
    if(backBtn) { backBtn.style.display = _galleryNavStack.length > 0 ? '' : 'none'; }
    if(titleEl) titleEl.textContent = parentName || 'گالری عکس';
    if(hdr) { if(_galleryNavStack.length > 0 || parentName) { hdr.classList.remove('hidden'); hdr.classList.add('flex'); } else { hdr.classList.add('hidden'); hdr.classList.remove('flex'); } }

    try {
        const url = parentId != null ? `/api/gallery/categories?parent_id=${parentId}` : '/api/gallery/categories';
        const cats = await _apiJson(url);
        _galleryCatsLoaded = true;

        if(cats && cats.length > 0) {
            _renderGalleryCatGrid(cats, view, (cat) => {
                if(cat.sub_count > 0) return act('click', 'galleryNavToSub', cat.id, act.s(cat.name), cat.photo_count);
                return act('click', 'loadGalleryPhotos', cat.id, act.s(cat.name), cat.photo_count);
            });
            const _ownG = _ownItemsOf(_galleryNavStack, parentId);
            if (_ownG > 0) view.insertAdjacentHTML('afterbegin', _ownItemsCardHtml('loadGalleryPhotos', parentId, parentName, _ownG, 'عکس‌های همین دسته', 'تصویر', 'images'));
        } else if(parentId == null) {
            view.innerHTML = _mdEmpty('fa-images', 'دسته‌بندی‌ای وجود ندارد', '', 'col-span-full');
        } else {
            // داخل دسته هستیم ولی زیردسته ندارد — view را خالی کن
            view.innerHTML = '';
            view.className = 'w-full';
        }

        // اگر در داخل یک دسته هستیم، عکس‌های مستقیم آن دسته را هم نشان بده
        if(parentId != null) {
            try {
                const photosRes = await fetch(`/api/gallery/categories/${parentId}/photos`);
                const parentPhotos = await photosRes.json();
                if(parentPhotos && parentPhotos.length > 0) {
                    // wrapper با inline style تا در هر layout (grid/flex) درست نمایش بده
                    const wrapper = document.createElement('div');
                    wrapper.style.cssText = 'grid-column: 1 / -1; width: 100%;';
                    if(cats && cats.length > 0) {
                        const lbl = document.createElement('div');
                        lbl.className = 'md-label';
                        lbl.textContent = 'تصاویر این دسته';
                        wrapper.appendChild(lbl);
                    }
                    const grid = document.createElement('div');
                    grid.className = _viewClasses('photos') + ' w-full';
                    galleryCurrentPhotos = parentPhotos;
                    grid.innerHTML = parentPhotos.map(_mdPhotoHtml).join('');
                    wrapper.appendChild(grid);
                    view.appendChild(wrapper);
                }
            } catch(_e) {}
        }
    } catch(e) {
        if(view) view.innerHTML = loadErrorHtml(['loadGalleryCategories', _pidArg(parentId), act.s(parentName)], 'خطا در بارگذاری', 'col-span-full');
    } finally { setMediaLoading(false); }
}

function galleryNavToSub(catId, catName, own) {
    _galleryNavStack.push({id: catId, name: catName, own: Number(own) || 0});
    pushBack(backToGalleryCategories, 'media');
    _galleryCatsLoaded = false;
    loadGalleryCategories(catId, catName);
}

async function loadGalleryPhotos(categoryId, title, count) {
    if (!_isShown('gallery-photos-view')) pushBack(backToGalleryCategories, 'media');
    _currentGalleryCatId = categoryId;
    setMediaLoading(true);
    const catsView = document.getElementById('gallery-categories-view');
    const photosView = document.getElementById('gallery-photos-view');
    const grid = document.getElementById('gallery-photos-grid');

    if(catsView) catsView.classList.add('hidden');
    const _gCatsHdr = document.getElementById('gallery-cats-header');
    if(_gCatsHdr) { _gCatsHdr.classList.add('hidden'); _gCatsHdr.classList.remove('flex'); }
    if(photosView) { photosView.classList.remove('hidden'); photosView.classList.add('flex'); }
    document.getElementById('gallery-category-title').textContent = title;
    document.getElementById('gallery-photo-count').textContent = count > 0 ? `${toFa(count)} تصویر` : '';
    if(grid) grid.innerHTML = '';

    try {
        const photos = await _apiJson(`/api/gallery/categories/${categoryId}/photos`);
        galleryCurrentPhotos = photos;

        if(photos && photos.length > 0) {
            document.getElementById('gallery-photo-count').textContent = `${toFa(photos.length)} تصویر`;
            _reRenderGalleryPhotos();
        } else {
            grid.className = _viewClasses('photos') + ' w-full';
            grid.innerHTML = _mdEmpty('fa-image', 'هیچ تصویری در این دسته وجود ندارد', '', 'col-span-full');
        }
    } catch(e) {
        if(grid) { grid.className = _viewClasses('photos') + ' w-full'; grid.innerHTML = loadErrorHtml(['loadGalleryPhotos', Number(categoryId), act.s(title), Number(count) || 0], 'خطا در بارگذاری', 'col-span-full'); }
    } finally { setMediaLoading(false); }
}

function backToGalleryCategories() {
    const photosView = document.getElementById('gallery-photos-view');
    const photosVisible = photosView && !photosView.classList.contains('hidden');

    _galleryCatsLoaded = false;
    const catsView = document.getElementById('gallery-categories-view');
    if(photosView) { photosView.classList.add('hidden'); photosView.classList.remove('flex'); }
    if(catsView) catsView.classList.remove('hidden');

    // اگر از photos برمی‌گردیم، در همان سطح فعلی بمانیم (پاپ نکنیم)
    if (photosVisible) {
        const top = _galleryNavStack[_galleryNavStack.length - 1];
        loadGalleryCategories(top ? top.id : null, top ? top.name : '');
        return;
    }
    if(_galleryNavStack.length > 0) {
        _galleryNavStack.pop();
        const prev = _galleryNavStack[_galleryNavStack.length - 1];
        loadGalleryCategories(prev ? prev.id : null, prev ? prev.name : '');
    } else {
        loadGalleryCategories(null, '');
    }
}

// wrapper برای باز کردن از صفحه اصلی
function setGalleryAndOpen(photos, idx) {
    galleryCurrentPhotos = photos;
    openGalleryImage(idx);
}

// صفحهٔ پلی‌لیست (نمای صوت) را نشان بده، بدون دست زدن به فهرست‌ها
function _showAudioPlaylistUi(title) {
    window._audioDirectPlay = true; // جلوگیری از loadAudioCategories race condition
    setTimeout(() => { window._audioDirectPlay = false; }, 1000);
    const catsView = document.getElementById('audio-categories-view');
    const plView = document.getElementById('audio-playlist-view');
    if (catsView) catsView.classList.add('hidden');
    if (plView) { plView.classList.remove('hidden'); plView.classList.add('flex'); }
    const _catsHdr3 = document.getElementById('audio-cats-header');
    if(_catsHdr3) { _catsHdr3.classList.add('hidden'); _catsHdr3.classList.remove('flex'); }
    const _hb3 = document.getElementById('audio-playlist-header-bar');
    if(_hb3) _hb3.classList.remove('hidden');
    if (title != null) document.getElementById('audio-cat-title').textContent = title;
}

function setAudioTracksAndPlay(tracks, idx) {
    audioCurrentTracks = tracks;
    audioBrowseTracks = tracks;
    audioCurrentIndex = -1;
    _currentAudioCatId = null;   // فهرست موقت، دسته نیست
    window._audioOrigin = 'playlist';
    _showAudioPlaylistUi('آخرین صوت‌ها');
    document.getElementById('audio-track-count').textContent = toFa(tracks.length) + ' صوت';
    renderAudioTrackList();
    selectAudioTrack(idx, true);
}

// از نوار «در حال پخش»: برگشت به پلیر صوت تب رسانه (بدون شروع دوبارهٔ قطعه)
function npOpenAudioPlaylist() {
    if (!audioBrowseTracks.length) audioBrowseTracks = audioCurrentTracks;
    window._audioDirectPlay = true;
    setTimeout(() => { window._audioDirectPlay = false; }, 1000);
    if (_activeScreenName() !== 'media') {
        navToScreen('media', { init: false });                       // یک entry: back به صفحهٔ قبل
        noBackPush(() => switchMediaTab('audio'));
    } else {
        switchMediaTab('audio');                                      // اگر تب عوض شود خودش entry می‌گذارد
        if (!_isShown('audio-playlist-view')) pushBack(backToAudioCategories, 'media');
    }
    const t = document.getElementById('audio-cat-title');
    _showAudioPlaylistUi(t && t.textContent.trim() ? null : 'آخرین صوت‌ها');
    renderAudioTrackList();
    const sc = document.getElementById('audio-playlist-view');
    const scroller = sc && sc.closest('.overflow-y-auto');
    if (scroller) scroller.scrollTop = 0;
}

// ✕ نوار «در حال پخش»: صوت متوقف و از پلیر برداشته شود
function _audioUnload() {
    if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); }
    audioCurrentIndex = -1;
    updatePlayBtn(false);
    const card = document.getElementById('audio-player-card');
    if (card) card.classList.add('hidden');
    renderAudioTrackList();
}

// آیا موتور صوت رسانه چیزی بارگذاری‌شده (در حال پخش یا مکث) دارد که نباید با دیدن فهرست دیگری عوض شود؟
function _audioBusy() {
    return !!(audioEl && audioEl.getAttribute('src') && typeof _np !== 'undefined' && _np.cur && _np.cur.el === audioEl);
}

// کلیک روی یک قطعه در فهرست دیده‌شده: همین فهرست صف پخش می‌شود
function selectAudioBrowseTrack(idx) {
    if (idx < 0 || idx >= audioBrowseTracks.length) return;
    audioCurrentTracks = audioBrowseTracks;
    window._audioOrigin = 'playlist';
    selectAudioTrack(idx, true);
}

// باز کردن یک صوت در صفحهٔ جدا (بدون رفتن به بخش دسته‌بندی‌های صوت) — از «آخرین صوت‌ها» در صفحه اصلی
function openAudioSingleScreen(tracks, idx, resume) {
    window._audioOrigin = 'single';
    if (!resume) { audioCurrentTracks = tracks; audioBrowseTracks = tracks; audioCurrentIndex = -1; }
    const card = document.getElementById('audio-player-card');
    const slot = document.getElementById('audio-single-slot');
    if (card && slot) slot.appendChild(card);
    const screen = document.getElementById('audio-single-screen');
    if (screen) { screen.classList.remove('hidden'); screen.classList.add('flex'); }
    if (!resume) selectAudioTrack(idx, true);   // resume: از نوار «در حال پخش»؛ قطعهٔ جاری دست‌نخورده می‌ماند
}

function closeAudioSingleScreen() {
    const screen = document.getElementById('audio-single-screen');
    if (screen) { screen.classList.add('hidden'); screen.classList.remove('flex'); }
    const card = document.getElementById('audio-player-card');
    const plView = document.getElementById('audio-playlist-view');
    const tracksList = document.getElementById('audio-tracks-list');
    if (card && plView && tracksList) plView.insertBefore(card, tracksList);
}

function openGalleryImage(index) {
    if(!galleryCurrentPhotos || galleryCurrentPhotos.length === 0) return;
    galleryCurrentIndex = index;
    const modal = document.getElementById('image-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    updateModalImage();
    updateModalDots();
}

function updateModalImage() {
    const ph = galleryCurrentPhotos[galleryCurrentIndex];
    if(!ph) return;
    const img = document.getElementById('fullscreen-image');
    const titleEl = document.getElementById('modal-image-title');
    img.src = ph.image;
    if(titleEl) titleEl.textContent = ph.title || '';

    const prevBtn = document.getElementById('modal-prev-btn');
    const nextBtn = document.getElementById('modal-next-btn');
    if(prevBtn) prevBtn.style.visibility = galleryCurrentIndex > 0 ? 'visible' : 'hidden';
    if(nextBtn) nextBtn.style.visibility = galleryCurrentIndex < galleryCurrentPhotos.length - 1 ? 'visible' : 'hidden';
}

function updateModalDots() {
    const dotsEl = document.getElementById('modal-dots');
    if(!dotsEl) return;
    const total = galleryCurrentPhotos.length;
    if(total <= 1) { dotsEl.innerHTML = ''; return; }
    const maxDots = 8;
    if(total <= maxDots) {
        dotsEl.innerHTML = galleryCurrentPhotos.map((_,i) =>
            `<div class="w-1.5 h-1.5 rounded-full transition-all ${i === galleryCurrentIndex ? 'bg-white w-4' : 'bg-white/40'}"></div>`
        ).join('');
    } else {
        dotsEl.innerHTML = `<span class="text-white/60 text-xs font-bold">${galleryCurrentIndex + 1} / ${total}</span>`;
    }
}

function navigateGallery(dir) {
    const newIdx = galleryCurrentIndex + dir;
    if(newIdx < 0 || newIdx >= galleryCurrentPhotos.length) return;
    galleryCurrentIndex = newIdx;
    updateModalImage();
    updateModalDots();
}

function handleModalBackdropClick(e) {
    if(e.target === document.getElementById('image-modal') || e.target === document.getElementById('modal-img-container')) {
        closeImageModal();
    }
}

function closeImageModal() {
    const modal = document.getElementById('image-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

// ====================================================
// Swipe gesture برای موبایل
// ====================================================
(function() {
    let _touchStartX = 0, _touchStartY = 0, _touchStartTime = 0;
    document.addEventListener('touchstart', function(e) {
        const modal = document.getElementById('image-modal');
        if(!modal || modal.classList.contains('hidden')) return;
        _touchStartX = e.touches[0].clientX;
        _touchStartY = e.touches[0].clientY;
        _touchStartTime = Date.now();
    }, { passive: true });
    document.addEventListener('touchend', function(e) {
        const modal = document.getElementById('image-modal');
        if(!modal || modal.classList.contains('hidden')) return;
        const dx = e.changedTouches[0].clientX - _touchStartX;
        const dy = e.changedTouches[0].clientY - _touchStartY;
        const dt = Date.now() - _touchStartTime;
        if(dt > 500 || Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < 40) return;
        if(dx < 0) navigateGallery(1);   // swipe left → next
        else        navigateGallery(-1);  // swipe right → prev
    }, { passive: true });
})();

async function downloadCurrentImage() {
    const ph = galleryCurrentPhotos[galleryCurrentIndex];
    if(!ph) return;
    try {
        const response = await fetch(ph.image);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ext = ph.image.split('.').pop().split('?')[0] || 'jpg';
        a.download = (ph.title || 'تصویر') + '.' + ext;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch(e) {
        const a = document.createElement('a');
        a.href = ph.image;
        a.target = '_blank';
        a.click();
    }
}

async function shareCurrentImage() {
    const ph = galleryCurrentPhotos[galleryCurrentIndex];
    if(!ph) return;
    const shareData = { title: ph.title || 'تصویر گالری', url: ph.image };
    try {
        if(navigator.share) {
            await navigator.share(shareData);
        } else {
            await navigator.clipboard.writeText(ph.image);
            if(typeof showToast === 'function') showToast('لینک تصویر کپی شد');
        }
    } catch(e) {}
}

// ====================================================
// گالری صوت محلی
// ====================================================

function getAudioEl() {
    if (!audioEl) {
        audioEl = new Audio();
        audioEl.addEventListener('timeupdate', onAudioTimeUpdate);
        audioEl.addEventListener('loadedmetadata', onAudioLoaded);
        audioEl.addEventListener('ended', onAudioEnded);
        audioEl.addEventListener('play', ()=>updatePlayBtn(true));
        audioEl.addEventListener('pause', ()=>updatePlayBtn(false));
        if (typeof npAttach === 'function') npAttach(audioEl);
    }
    return audioEl;
}

let _audioNavStack = [];

async function initAudioGallery() {
    if (_audioCatsLoaded) return;
    _audioNavStack = [];
    await loadAudioCategories(null, '');
}

async function loadAudioCategories(parentId, parentName) {
    if (parentId === null && _audioNavStack.length === 0) {
        if (typeof _loadMediaTabBanner === 'function') _loadMediaTabBanner('audio');
    } else {
        if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    }
    setMediaLoading(true);
    const view = document.getElementById('audio-categories-view');
    const plView = document.getElementById('audio-playlist-view');
    // فقط اگه مستقیماً از home باز نشده (race condition با setAudioTracksAndPlay)
    if(plView && !window._audioDirectPlay) {
        plView.classList.add('hidden'); plView.classList.remove('flex');
        const _hb = document.getElementById('audio-playlist-header-bar');
        if(_hb) _hb.classList.add('hidden');
    }
    if(view) view.classList.remove('hidden');

    // Update breadcrumb/back
    const backBtn = document.getElementById('audio-cats-back-btn');
    const titleEl = document.getElementById('audio-cats-title');
    const hdr = document.getElementById('audio-cats-header');
    if(backBtn) backBtn.style.display = _audioNavStack.length > 0 ? '' : 'none';
    if(titleEl) titleEl.textContent = parentName || 'گالری صوت';
    if(hdr) { if(_audioNavStack.length > 0 || parentName) { hdr.classList.remove('hidden'); hdr.classList.add('flex'); } else { hdr.classList.add('hidden'); hdr.classList.remove('flex'); } }

    try {
        const url = parentId != null ? `/api/audio/categories?parent_id=${parentId}` : '/api/audio/categories';
        const cats = await sharedJson(url);
        _audioCatsLoaded = true;

        const _acatsHidden = view.classList.contains('hidden');   // کاربر مستقیم به پلی‌لیست رفته؟ دسته‌ها نمایان نشوند
        view.className = _viewClasses('cats', 'sq') + ' w-full';
        if (_acatsHidden) view.classList.add('hidden');
        if(cats && cats.length > 0) {
            view.innerHTML = cats.map(cat => _mdCatHtml({
                click: cat.sub_count > 0 ? act('click', 'audioNavToSub', cat.id, act.s(cat.name), cat.track_count) : act('click', 'loadAudioPlaylist', cat.id, act.s(cat.name), cat.track_count),
                name: cat.name, cover: cat.cover, kind: 'audio', subs: cat.sub_count, count: cat.track_count, unit: 'صوت'
            })).join('');
            const _ownA = _ownItemsOf(_audioNavStack, parentId);
            if (_ownA > 0) view.insertAdjacentHTML('afterbegin', _ownItemsCardHtml('loadAudioPlaylist', parentId, parentName, _ownA, 'صوت‌های همین دسته', 'صوت', 'headphones'));
        } else {
            view.innerHTML = _mdEmpty('fa-headphones', 'دسته‌بندی صوتی وجود ندارد', '', 'col-span-full');
        }
    } catch(e) {
        if(view) view.innerHTML = loadErrorHtml(['loadAudioCategories', _pidArg(parentId), act.s(parentName)], 'خطا در بارگذاری', 'col-span-full');
    } finally { setMediaLoading(false); }
}

function audioNavToSub(catId, catName, own) {
    _audioNavStack.push({id: catId, name: catName, own: Number(own) || 0});
    pushBack(backToAudioCategories, 'media');
    _audioCatsLoaded = false;
    loadAudioCategories(catId, catName);
}

let _currentAudioCatId = null;
let _audioSort = 'order'; // order | date
let _currentVideoCatId = null;
let _videoSort = 'order'; // order | date

// ===== تقویم شمسی =====
const _jalMonthNames = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const _jalDayHdrs = ['ش','ی','د','س','چ','پ','ج'];
// حساب روزشمار تقویم جلالی (قاعدهٔ ۳۳ساله، همان که Intl/ICU استفاده می‌کند): همه‌چیز با «شمارهٔ روز» (روز از ۱۹۷۰/۱/۱ UTC)
// انجام می‌شود تا به ساعت‌ومنطقهٔ زمانی دستگاه وابسته نباشد. بازهٔ درست: حدود ۱۱۷۸ تا ۱۶۳۳ شمسی.
function _jalYearStart(jy) { return -492268 + 365 * (jy - 1) + Math.floor((8 * jy + 21) / 33); } // روز ۱ فروردین
function _jalDaysInMonth(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return _jalYearStart(jy + 1) - _jalYearStart(jy) - 336; // اسفند: ۲۹ یا ۳۰ (کبیسه)
}

function _jalToGreg(jy, jm, jd) {
    const off = jm <= 7 ? (jm - 1) * 31 : 186 + (jm - 7) * 30;
    const d = new Date((_jalYearStart(jy) + off + jd - 1) * 864e5);
    return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

function _gregToJal(gy, gm, gd) {
    const n = Math.round(Date.UTC(gy, gm - 1, gd) / 864e5);
    let jy = Math.floor((n + 492268) / 365.2425) + 1;
    while (_jalYearStart(jy + 1) <= n) jy++;
    while (_jalYearStart(jy) > n) jy--;
    const doy = n - _jalYearStart(jy);
    if (doy < 186) return [jy, Math.floor(doy / 31) + 1, doy % 31 + 1];
    const r = doy - 186;
    return [jy, Math.min(12, 7 + Math.floor(r / 30)), r - Math.min(5, Math.floor(r / 30)) * 30 + 1];
}

function _jalTodayParts() {
    const n=new Date(); return _gregToJal(n.getFullYear(),n.getMonth()+1,n.getDate());
}

function _jalFirstWeekday(jy, jm) {
    const [gy,gm,gd]=_jalToGreg(jy,jm,1);
    return (new Date(Date.UTC(gy,gm-1,gd)).getUTCDay()+1)%7; // Sat=0
}

function _jalMatchDate(dateStr, y, m, d) {
    if(!dateStr) return false;
    const p=dateStr.split('/');
    return parseInt(p[0])===y&&parseInt(p[1])===m&&parseInt(p[2])===d;
}

function toggleAudioSortDropdown() {
    const dd = document.getElementById('audio-sort-dropdown');
    if (dd) dd.classList.toggle('hidden');
}

async function setAudioSort(sort) {
    _audioSort = sort;
    const dd = document.getElementById('audio-sort-dropdown');
    if (dd) dd.classList.add('hidden');
    const label = document.getElementById('audio-sort-label');
    if (label) label.textContent = sort === 'date' ? 'تاریخ' : 'ترتیب';
    document.querySelectorAll('.audio-sort-option').forEach(btn => btn.classList.toggle('on', btn.dataset.sort === sort));
    if (_currentAudioCatId) await withoutHistory(() => loadAudioPlaylist(_currentAudioCatId, document.getElementById('audio-cat-title').textContent, 0));
}

// ===== صفحه تقویم یکپارچه =====
let _csTab = 'audio', _csYear = 0, _csMonth = 0, _csSelDay = 0;
let _csPicker = false, _csPickerYear = 0;
const _csCache = {};

async function openCalendarScreen(tab) {
    _csTab = tab || 'audio';
    _csSelDay = 0; _csPicker = false;
    const screen = document.getElementById('calendar-screen');
    if (!screen) return;
    screen.classList.remove('hidden');
    screen.classList.add('flex');
    _csUpdateTabs();
    const calWrap = document.getElementById('cs-cal-wrap');
    if (calWrap) calWrap.innerHTML = _csSkel();
    document.getElementById('cs-results').innerHTML = '';
    await _csEnsureData(_csTab);
    if (!_csYear) _csInitDate();
    _renderCalScreen();
}

function closeCalendarScreen() {
    const screen = document.getElementById('calendar-screen');
    if (screen) { screen.classList.add('hidden'); screen.classList.remove('flex'); }
}

async function csSetTab(tab) {
    _csTab = tab;
    _csSelDay = 0; _csYear = 0; _csMonth = 0; _csPicker = false;
    _csUpdateTabs();
    document.getElementById('cs-results').innerHTML = '';
    const calWrap = document.getElementById('cs-cal-wrap');
    if (calWrap) calWrap.innerHTML = _csSkel();
    await _csEnsureData(tab);
    _csInitDate();
    _renderCalScreen();
}

// اسکلت بارگذاری تقویم (جای شبکهٔ روزها)
function _csSkel() {
    return '<div class="cs-skel" role="status" aria-label="در حال دریافت تقویم"><i></i><i></i><i></i></div>';
}
function _csUpdateTabs() {
    ['audio','video','lecture'].forEach(t => {
        const btn = document.getElementById('cs-tab-' + t);
        if (!btn) return;
        btn.classList.toggle('on', t === _csTab);
        btn.setAttribute('aria-selected', t === _csTab ? 'true' : 'false');
    });
}

async function _csEnsureData(tab) {
    if (_csCache[tab] && _csCache[tab].length > 0) return;
    try {
        if (tab === 'audio') { const r = await fetch('/api/audio/all-dates'); _csCache.audio = await r.json() || []; }
        else if (tab === 'video') { const r = await fetch('/api/videos/all-dates'); _csCache.video = await r.json() || []; }
        else if (tab === 'lecture') {
            // نسخهٔ محلی سرور: یک درخواست برای همهٔ تاریخ‌ها (به‌جای ۱۰۰تا ۱۰۰تا از سایت)
            try {
                const local = await lecLocal('all-dates');
                if (Array.isArray(local) && local.length) { _csCache.lecture = local.map(_lecWp); return; }
            } catch (e) {}
            let all = [], pg = 1;
            const MAX_PAGES = 20;
            while (pg <= MAX_PAGES) {
                const r = await fetch('/api/wp?path=' + encodeURIComponent(`posts?per_page=100&_fields=id,date,title&page=${pg}`));
                if (!r.ok) break;
                const batch = await r.json();
                if (!Array.isArray(batch) || batch.length === 0) break;
                all = all.concat(batch);
                if (batch.length < 100) break;
                pg++;
            }
            _csCache.lecture = all;
        }
    } catch(e) { _csCache[tab] = []; }
}

function _csItemDate(it) {
    if (_csTab === 'lecture') {
        const d = new Date(it.date);
        return _gregToJal(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
    const p = it.publish_date.split('/');
    return [parseInt(p[0]), parseInt(p[1]), parseInt(p[2])];
}

function _csInitDate() {
    const data = _csCache[_csTab] || [];
    if (data.length) {
        try { const [y,m] = _csItemDate(data[0]); _csYear = y; _csMonth = m; } catch(e) { const [y,m] = _jalTodayParts(); _csYear = y; _csMonth = m; }
    } else { const [y,m] = _jalTodayParts(); _csYear = y; _csMonth = m; }
    _csSelDay = 0;
}

function csNavMonth(dir) {
    _csMonth += dir;
    if (_csMonth > 12) { _csMonth = 1; _csYear++; }
    if (_csMonth < 1) { _csMonth = 12; _csYear--; }
    _csSelDay = 0;
    _renderCalScreen();
    _renderCalResults();
}

function csTogglePicker() { _csPicker = !_csPicker; _csPickerYear = _csYear; _renderCalScreen(); }
function csPickerSelYear(y) { _csPickerYear = y; _renderCalScreen(); }
function csSetYM(m) { _csYear = _csPickerYear; _csMonth = m; _csSelDay = 0; _csPicker = false; _renderCalScreen(); _renderCalResults(); }

function csSelectDay(day) {
    _csSelDay = _csSelDay === day ? 0 : day;
    _renderCalScreen();
    _renderCalResults();
}

function _renderCalScreen() {
    const calWrap = document.getElementById('cs-cal-wrap');
    if (!calWrap) return;
    const data = _csCache[_csTab] || [];
    const yearSet = new Set();
    for (const it of data) { try { yearSet.add(_csItemDate(it)[0]); } catch(e) {} }
    const years = [...yearSet].sort((a,b) => b-a);

    // سربرگ ماه: دکمهٔ گرد قبلی/بعدی و عنوان قابل‌لمس که برگهٔ انتخاب سال و ماه را باز می‌کند
    const hdr = `<div class="cs-mh">
        ${_csPicker ? '<span class="cs-mh-sp"></span>' : `<button type="button"${act('click', 'csNavMonth', -1)} class="hx-iconbtn" aria-label="ماه قبل"><i class="fas fa-chevron-right"></i></button>`}
        <button type="button"${act('click', 'csTogglePicker')} class="cs-mt" aria-expanded="${_csPicker ? 'true' : 'false'}" aria-label="${_csPicker ? 'بستن انتخاب ماه و سال' : 'انتخاب ماه و سال'}">
            ${_csPicker ? `انتخاب سال و ماه<i class="fas fa-times"></i>` : `${_jalMonthNames[_csMonth-1]} ${toFa(_csYear)}<i class="fas fa-chevron-down"></i>`}
        </button>
        ${_csPicker ? '<span class="cs-mh-sp"></span>' : `<button type="button"${act('click', 'csNavMonth', 1)} class="hx-iconbtn" aria-label="ماه بعد"><i class="fas fa-chevron-left"></i></button>`}
    </div>`;

    if (_csPicker) {
        const yBtns = years.map(y => {
            const sel = y === _csPickerYear;
            return `<button type="button"${act('click', 'csPickerSelYear', y)} class="cs-chip${sel ? ' on' : ''}" aria-pressed="${sel}">${toFa(y)}</button>`;
        }).join('');
        const mBtns = _jalMonthNames.map((mn,i) => {
            const sel = (i+1) === _csMonth && _csPickerYear === _csYear;
            return `<button type="button"${act('click', 'csSetYM', i+1)} class="cs-chip${sel ? ' on' : ''}" aria-pressed="${sel}">${mn}</button>`;
        }).join('');
        calWrap.innerHTML = hdr + `<div class="cs-pk"><h3 class="md-label"><i class="fas fa-calendar-alt"></i>سال</h3><div class="cs-pk-g">${yBtns || '<span class="cs-none">تاریخی ثبت نشده</span>'}</div><h3 class="md-label"><i class="fas fa-calendar-alt"></i>ماه</h3><div class="cs-pk-g cs-pk-m">${mBtns}</div></div>`;
        return;
    }

    const days = new Set();
    let monthItems = 0;
    for (const it of data) { try { const [y,m,d] = _csItemDate(it); if (y===_csYear&&m===_csMonth) { days.add(d); monthItems++; } } catch(e) {} }
    const dim = _jalDaysInMonth(_csYear, _csMonth), first = _jalFirstWeekday(_csYear, _csMonth);
    const [ty,tm,td] = _jalTodayParts();
    let cells = '';
    for (let i = 0; i < first; i++) cells += `<span class="cs-c"></span>`;
    for (let d = 1; d <= dim; d++) {
        const has = days.has(d), sel = _csSelDay===d, today = ty===_csYear&&tm===_csMonth&&td===d;
        const cls = 'cs-d' + (has ? ' has' : '') + (sel ? ' sel' : '') + (today ? ' today' : '');
        const label = `${toFa(d)} ${_jalMonthNames[_csMonth-1]}${today ? '، امروز' : ''}${has ? '، دارای محتوا' : ''}`;
        cells += has
            ? `<span class="cs-c"><button type="button"${act('click', 'csSelectDay', d)} class="${cls}" aria-pressed="${sel}" aria-label="${label}">${toFa(d)}</button></span>`
            : `<span class="cs-c"><span class="${cls}" aria-hidden="${today ? 'false' : 'true'}"${today ? ' aria-label="' + label + '"' : ''}>${toFa(d)}</span></span>`;
    }
    const sum = days.size
        ? `<b>${toFa(days.size)}</b> روز دارای محتوا · <b>${toFa(monthItems)}</b> مورد در این ماه`
        : 'در این ماه محتوایی ثبت نشده است';
    calWrap.innerHTML = hdr + `<div class="cs-wk" aria-hidden="true">${_jalDayHdrs.map(h=>`<span>${h}</span>`).join('')}</div>
    <div class="cs-days" role="group" aria-label="روزهای ${_jalMonthNames[_csMonth-1]} ${toFa(_csYear)}">${cells}</div>
    <div class="cs-foot"><p class="cs-sum">${sum}</p>${_csSelDay ? `<button type="button"${act('click', 'csSelectDay', _csSelDay)} class="md-chip"><i class="fas fa-times"></i>نمایش همه</button>` : ''}</div>`;
}

function _renderCalResults() {
    const res = document.getElementById('cs-results');
    if (!res) return;
    if (!_csSelDay) { res.innerHTML = ''; return; }
    const data = _csCache[_csTab] || [];
    const filtered = data.filter(it => { try { const [y,m,d] = _csItemDate(it); return y===_csYear&&m===_csMonth&&d===_csSelDay; } catch(e) { return false; } });
    const head = `<div class="md-sh cs-rh"><div class="md-sh-t"><small>${_csTab === 'audio' ? 'صوت‌ها' : _csTab === 'video' ? 'فیلم‌ها' : 'سخنرانی‌ها'}</small><h2>${toFa(_csSelDay)} ${_jalMonthNames[_csMonth-1]} ${toFa(_csYear)}</h2></div>${filtered.length ? `<em class="md-count">${toFa(filtered.length)} مورد</em>` : ''}</div>`;
    if (!filtered.length) { res.innerHTML = head + _mdEmpty('fa-calendar-alt', 'موردی در این تاریخ وجود ندارد'); return; }

    let rows;
    if (_csTab === 'audio') rows = filtered.map(tr => _mdAudioItem(tr, null, { click: '_csPlayAudio', noFav: true })).join('');
    else if (_csTab === 'video') rows = filtered.map(v => _mdVideoItem(v, { click: '_csPlayVideo', noFav: true })).join('');
    else rows = filtered.map(post => _wpPostRow(post, '_csOpenLecture')).join('');
    res.innerHTML = head + `<div class="md-items md-list${_csTab === 'audio' ? ' md-sq' : ''}">${rows}</div>`;
}

// رفتن از تقویم به یک نتیجه: یک entry که back را به همین تقویم (همان روز) برمی‌گرداند
function _csLeaveTo(screenName) {
    const tab = _csTab, y = _csYear, m = _csMonth, d = _csSelDay;
    const prevMediaTab = ['video', 'audio', 'photo', 'favorites'].find(t => _isShown('media-content-' + t));
    closeCalendarScreen();
    navToScreen(screenName, { init: false, onBack: function() {
        if (prevMediaTab) switchMediaTab(prevMediaTab);
        _csYear = y; _csMonth = m;
        Promise.resolve(openCalendarScreen(tab)).then(function() { if (d) csSelectDay(d); }).catch(function() {});
    } });
}

function _csPlayAudio(id) {
    const filtered = (_csCache.audio||[]).filter(it=>{ try{const[y,m,d]=_csItemDate(it);return y===_csYear&&m===_csMonth&&d===_csSelDay;}catch(e){return false;} });
    const idx = Math.max(0, filtered.findIndex(t => String(t.id) === String(id)));
    const sy=_csYear, sm=_csMonth, sd=_csSelDay;
    audioCurrentTracks = filtered; audioBrowseTracks = filtered; audioCurrentIndex = -1; _currentAudioCatId = null; window._audioOrigin = 'playlist';
    _csLeaveTo('media');
    noBackPush(() => switchMediaTab('audio'));
    const catsView = document.getElementById('audio-categories-view');
    const plView = document.getElementById('audio-playlist-view');
    if (catsView) catsView.classList.add('hidden');
    if (plView) { plView.classList.remove('hidden'); plView.classList.add('flex'); }
    const hdrBar = document.getElementById('audio-playlist-header-bar');
    if (hdrBar) hdrBar.classList.remove('hidden');
    const titleEl = document.getElementById('audio-cat-title');
    if (titleEl) titleEl.textContent = `${_jalMonthNames[sm-1]} ${toFa(sy)} - روز ${toFa(sd)}`;
    selectAudioTrack(idx, true);
}

function _csPlayVideo(itemId) {
    const filtered = (_csCache.video||[]).filter(it=>{ try{const[y,m,d]=_csItemDate(it);return y===_csYear&&m===_csMonth&&d===_csSelDay;}catch(e){return false;} });
    const sy=_csYear, sm=_csMonth, sd=_csSelDay;
    videoCachedItems = filtered;
    _currentVideoCatId = null;   // فهرست روز، دسته نیست
    _csLeaveTo('media');
    noBackPush(() => switchMediaTab('video'));
    document.getElementById('video-categories-view')?.classList.add('hidden');
    const listView = document.getElementById('video-list-view');
    if (listView) { listView.classList.remove('hidden'); listView.classList.add('flex'); }
    const titleEl = document.getElementById('video-cat-title');
    if (titleEl) titleEl.textContent = `${_jalMonthNames[sm-1]} ${toFa(sy)} - روز ${toFa(sd)}`;
    _renderVideoItems();
    playVideoItem(parseInt(itemId));
}

async function _csOpenLecture(postId) {
    const post = (_csCache.lecture||[]).find(p=>p.id===postId);
    const sy=_csYear, sm=_csMonth;
    _csLeaveTo('lectures');
    if (post) {
        if (_csCache.lecture) cachedPosts = _csCache.lecture;
        if (typeof _lecStandalone !== 'undefined') _lecStandalone = true;
        wpState.view = 'posts';
        wpState.currentCat = { id: null, name: `${_jalMonthNames[sm-1]} ${toFa(sy)}` };
        if (typeof allWPCats !== 'undefined' && allWPCats.length === 0) {
            try { allWPCats = await getWPCategories(); } catch(e) {}
        }
        noBackPush(() => showWPSingleView(postId));
    }
}

function toggleVideoSortDropdown() {
    const dd = document.getElementById('video-sort-dropdown');
    if (dd) dd.classList.toggle('hidden');
}

async function setVideoSort(sort) {
    _videoSort = sort;
    const dd = document.getElementById('video-sort-dropdown');
    if (dd) dd.classList.add('hidden');
    const label = document.getElementById('video-sort-label');
    if (label) label.textContent = sort === 'date' ? 'تاریخ' : 'ترتیب';
    document.querySelectorAll('.video-sort-option').forEach(btn => btn.classList.toggle('on', btn.dataset.sort === sort));
    if (_currentVideoCatId) await withoutHistory(() => loadVideoList(_currentVideoCatId, document.getElementById('video-cat-title').textContent, 0));
}

async function loadAudioPlaylist(categoryId, title, count) {
    if (typeof _clearMediaBanner === 'function') _clearMediaBanner();
    if (!_isShown('audio-playlist-view')) pushBack(backToAudioCategories, 'media');
    _currentAudioCatId = categoryId;
    if (_mediaViewMode !== 'list') {
        _mediaViewMode = 'list';
        try { localStorage.setItem('mediaViewMode', 'list'); } catch (e) {}
        _syncViewModeUi();
    }
    setMediaLoading(true);
    const catsView = document.getElementById('audio-categories-view');
    const plView = document.getElementById('audio-playlist-view');
    const list = document.getElementById('audio-tracks-list');

    if(catsView) catsView.classList.add('hidden');
    if(plView) { plView.classList.remove('hidden'); plView.classList.add('flex'); }
    const _catsHdr = document.getElementById('audio-cats-header');
    if(_catsHdr) { _catsHdr.classList.add('hidden'); _catsHdr.classList.remove('flex'); }
    const _hdrBar = document.getElementById('audio-playlist-header-bar');
    if(_hdrBar) _hdrBar.classList.remove('hidden');
    document.getElementById('audio-cat-title').textContent = title;
    document.getElementById('audio-track-count').textContent = count > 0 ? `${toFa(count)} صوت` : '';
    if(list) list.innerHTML = '';

    try {
        const sortParam = _audioSort === 'date' ? '?sort=date' : '';
        const tracks = await _apiJson(`/api/audio/categories/${categoryId}/tracks${sortParam}`);
        audioBrowseTracks = tracks;

        if(tracks && tracks.length > 0) {
            document.getElementById('audio-track-count').textContent = `${toFa(tracks.length)} صوت`;
            renderAudioTrackList();
            // اگر صوتی در حال پخش (یا مکث) است همان بماند؛ وگرنه اولین قطعه بارگذاری می‌شود (بدون پخش)
            if (!_audioBusy()) { audioCurrentTracks = tracks; selectAudioTrack(0, false); }
        } else {
            list.innerHTML = _mdEmpty('fa-music', 'هیچ فایل صوتی در این دسته وجود ندارد');
        }
    } catch(e) {
        if(list) list.innerHTML = loadErrorHtml(['loadAudioPlaylist', Number(categoryId), act.s(title), Number(count) || 0], 'خطا در بارگذاری');
    } finally { setMediaLoading(false); }
}

function renderAudioTrackList(pairs) {
    const list = document.getElementById('audio-tracks-list');
    if(!list || !audioBrowseTracks.length) return;
    const items = pairs || audioBrowseTracks.map((tr, i) => ({tr, i}));
    const _sameQueue = audioBrowseTracks === audioCurrentTracks;
    if (!items.length) {
        list.innerHTML = _mdEmpty('fa-calendar-times', 'صوتی در این تاریخ وجود ندارد');
        return;
    }
    list.className = _viewClasses('items', 'sq') + ' w-full';
    list.innerHTML = items.map(({tr, i: idx}) => {
        const coverSrc = tr.cover || tr._catCover || '';
        window._mfTmp['audio_' + tr.id] = {id: tr.id, category_id: tr.category_id, title: tr.title, artist: tr.artist||'', cover: coverSrc, url: tr.url||''};
        return _mdAudioItem(tr, idx, { active: _sameQueue && idx === audioCurrentIndex });
    }).join('');
}

function selectAudioTrack(idx, autoPlay) {
    if(idx < 0 || idx >= audioCurrentTracks.length) return;
    audioCurrentIndex = idx;
    const tr = audioCurrentTracks[idx];
    const el = getAudioEl();

    // Update player UI
    const playerCard = document.getElementById('audio-player-card');
    if(playerCard) playerCard.classList.remove('hidden');

    document.getElementById('audio-player-title').textContent = tr.title;
    document.getElementById('audio-player-artist').textContent = tr.artist || '';
    if (typeof trackView === 'function') trackView('media', 'audio', tr.id, tr.title);

    const coverEl = document.getElementById('audio-player-cover');
    if(coverEl) {
        const coverSrc = safeUrl(tr.cover || tr._catCover || '');
        coverEl.innerHTML = coverSrc ? `<img src="${coverSrc}" alt=""${act('error', '_mdImgErr', act.el, 'audio')}>` : '<i class="fas fa-headphones"></i>';
    }

    // Reset progress
    const prog = document.getElementById('audio-progress');
    if(prog) { prog.value = 0; prog.style.setProperty('--p', '0%'); }
    document.getElementById('audio-current-time').textContent = '۰:۰۰';
    document.getElementById('audio-duration').textContent = '۰:۰۰';

    // Load audio
    el.src = tr.audio_url;
    el.load();
    if(autoPlay) el.play().catch(()=>{});

    renderAudioTrackList();
    if (typeof npRefresh === 'function') npRefresh();

    // Scroll track into view
    setTimeout(()=>{
        const item = document.getElementById(`audio-track-item-${idx}`);
        if(item) item.scrollIntoView({behavior:'smooth', block:'nearest'});
    }, 100);
}

function onAudioTimeUpdate() {
    if(!audioEl || !audioEl.duration) return;
    const pct = (audioEl.currentTime / audioEl.duration) * 100;
    const prog = document.getElementById('audio-progress');
    if(prog) { prog.value = pct; prog.style.setProperty('--p', pct + '%'); }
    document.getElementById('audio-current-time').textContent = formatAudioTime(audioEl.currentTime);
}

function onAudioLoaded() {
    if(!audioEl) return;
    document.getElementById('audio-duration').textContent = formatAudioTime(audioEl.duration);
}

function onAudioEnded() {
    // Auto-play next
    if(audioCurrentIndex < audioCurrentTracks.length - 1) {
        selectAudioTrack(audioCurrentIndex + 1, true);
    } else {
        updatePlayBtn(false);
    }
}

function updatePlayBtn(playing) {
    const icon = document.getElementById('audio-play-icon');
    if(!icon) return;
    icon.className = playing ? 'fas fa-pause' : 'fas fa-play';
}

function toggleAudioPlay() {
    const el = getAudioEl();
    if(!el.src || el.src === window.location.href) return;
    if(el.paused) el.play().catch(()=>{});
    else el.pause();
}

function seekAudio(val) {
    const el = getAudioEl();
    const prog = document.getElementById('audio-progress');
    if (prog) prog.style.setProperty('--p', val + '%');
    if(!el.duration) return;
    el.currentTime = (val / 100) * el.duration;
}

function skipAudio(seconds) {
    const el = getAudioEl();
    if(!el.src) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + seconds));
}

function prevAudioTrack() { if(audioCurrentIndex > 0) selectAudioTrack(audioCurrentIndex - 1, !audioEl?.paused); }
function nextAudioTrack() { if(audioCurrentIndex < audioCurrentTracks.length - 1) selectAudioTrack(audioCurrentIndex + 1, !audioEl?.paused); }

function setAudioSpeed(speed) {
    const el = getAudioEl();
    el.playbackRate = speed;
    document.querySelectorAll('.audio-speed-btn').forEach(btn => {
        const on = parseFloat(btn.dataset.speed) === speed;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

function backToAudioCategories() {
    const plView = document.getElementById('audio-playlist-view');
    const plVisible = plView && !plView.classList.contains('hidden');

    _audioCatsLoaded = false;   // صوت در حال پخش ادامه می‌یابد؛ نوار «در حال پخش» کنترلش را نشان می‌دهد
    const catsView = document.getElementById('audio-categories-view');
    if(plView) { plView.classList.add('hidden'); plView.classList.remove('flex'); }
    const _hdrBar2 = document.getElementById('audio-playlist-header-bar');
    if(_hdrBar2) _hdrBar2.classList.add('hidden');
    if(catsView) catsView.classList.remove('hidden');

    // اگر از playlist برمی‌گردیم، در همان سطح فعلی بمانیم (پاپ نکنیم)
    if (plVisible) {
        const top = _audioNavStack[_audioNavStack.length - 1];
        loadAudioCategories(top ? top.id : null, top ? top.name : '');
        return;
    }
    if(_audioNavStack.length > 0) {
        _audioNavStack.pop();
        const prev = _audioNavStack[_audioNavStack.length - 1];
        loadAudioCategories(prev ? prev.id : null, prev ? prev.name : '');
    } else {
        loadAudioCategories(null, '');
    }
}

// ====================================================
// بازگشت «یک سطح بالاتر» دکمه‌های بازگشت زیرهدرِ رسانه (.md-sh)
// دکمهٔ بازگشت بالای صفحه (.md-head) همان handleBackButton (جای قبلی) است؛ زیرهدرها در سلسله‌مراتب بالا می‌روند:
//   داخل ویدیو → فهرست دستهٔ همان ویدیو؛ داخل دسته (فهرست/پلی‌لیست/عکس‌ها) → دستهٔ بالاتر (یا ریشهٔ تب).
// اگر بالای _backStack دقیقاً همان سطح بالاتر است (ورود عادی با drill-down) فقط handleBackButton صدا زده می‌شود؛
// وگرنه (ورود از خانه/جستجو/تقویم/علاقه‌مندی/استوری) پشتهٔ دسته‌ها از روی درخت دسته‌ها بازسازی و بدون entry تازه
// بالا می‌رویم. صوتِ در حال پخش قطع نمی‌شود (نوار «در حال پخش»).
// ====================================================
const _CAT_API = { video: '/api/videos/categories', audio: '/api/audio/categories', photo: '/api/gallery/categories' };
const _CAT_CNT = { video: 'video_count', audio: 'track_count', photo: 'photo_count' };
const _catTrees = {};

// درخت همهٔ دسته‌های یک بخش: Map(id → ردیف دسته با parent_id عددی/null)؛ ۲ دقیقه کش
function _catMap(kind) {
    const e = _catTrees[kind];
    if (e && Date.now() - e.t < 120000) return e.p;
    const map = new Map();
    async function walk(parentId) {
        const cats = await _apiJson(parentId == null ? _CAT_API[kind] : `${_CAT_API[kind]}?parent_id=${encodeURIComponent(parentId)}`);
        if (!Array.isArray(cats)) return;
        await Promise.all(cats.map(c => {
            map.set(Number(c.id), Object.assign({}, c, { id: Number(c.id), parent_id: c.parent_id == null ? null : Number(c.parent_id) }));
            return Number(c.sub_count) > 0 ? walk(c.id) : null;
        }));
    }
    const p = walk(null).then(() => map);
    _catTrees[kind] = { t: Date.now(), p };
    p.catch(() => { if (_catTrees[kind] && _catTrees[kind].p === p) delete _catTrees[kind]; });
    return p;
}
// زنجیرهٔ نیای دسته (از ریشه تا خود دسته، شامل خودش) به شکل عناصر پشتهٔ ناوبری
function _catChain(map, id, kind) {
    const out = [];
    let c = map.get(Number(id));
    for (let i = 0; c && i < 20; i++) {
        out.unshift({ id: c.id, name: c.name, own: Number(c[_CAT_CNT[kind]]) || 0 });
        c = c.parent_id == null ? null : map.get(c.parent_id);
    }
    return out;
}
// فهرستِ دسته‌های سطح بالاتر از «داخل دستهٔ C»: اگر C زیردسته دارد (نمای «همین دسته») خودِ C، وگرنه والدش.
// برمی‌گرداند پشتهٔ مقصد (آخرینش = دسته‌ای که زیردسته‌هایش نشان داده می‌شود؛ خالی = ریشه)
function _upStackFrom(map, kind, catId) {
    const c = map.get(Number(catId));
    if (!c) return [];
    const chain = _catChain(map, c.id, kind);
    return Number(c.sub_count) > 0 ? chain : chain.slice(0, -1);
}
function _sameStackIds(a, b) {
    return a.length === b.length && a.every((x, i) => Number(x.id) === Number(b[i].id));
}
function _topBackIs(fn) {
    const t = _backStack[_backStack.length - 1];
    return !!t && t.restore === fn;
}

async function mediaUpVideo() {
    const player = _isShown('video-player-view'), list = _isShown('video-list-view');
    if (!player && !list) {   // فهرست دسته‌ها (زیردسته): یک سطح بالا
        if (_topBackIs(backToVideoCategories)) handleBackButton(); else backToVideoCategories();
        return;
    }
    let map = null;
    try { map = await _catMap('video'); } catch (e) {}
    if (!map) { handleBackButton(); return; }
    if (player) {
        // به فهرست دستهٔ همین ویدیو
        if (_topBackIs(backToVideoList)) { handleBackButton(); return; }
        const cid = _vpCur && _vpCur.category_id != null ? Number(_vpCur.category_id) : null;
        const cat = cid != null ? map.get(cid) : null;
        _setVideoFrame('');
        if (cat) {
            _videoNavStack = _upStackFrom(map, 'video', cat.id);
            await noBackPush(() => loadVideoList(cat.id, cat.name, Number(cat.video_count) || 0));
            if (_isShown('video-list-view') && _currentVideoCatId === cat.id) _restoreVideoList(null);
        } else {
            _videoNavStack = [];
            backToVideoCategories();
        }
        return;
    }
    // فهرست ویدیوهای یک دسته → دستهٔ بالاتر
    const cid = _currentVideoCatId != null ? Number(_currentVideoCatId) : null;
    const target = cid != null && map.has(cid) ? _upStackFrom(map, 'video', cid) : [];
    if (_topBackIs(backToVideoCategories) && cid != null && _sameStackIds(_videoNavStack, target)) { handleBackButton(); return; }
    _videoNavStack = target;
    backToVideoCategories();
}

async function mediaUpAudio() {
    const pl = _isShown('audio-playlist-view');
    if (!pl) {   // فهرست دسته‌ها (زیردسته)
        if (_topBackIs(backToAudioCategories)) handleBackButton(); else backToAudioCategories();
        return;
    }
    let map = null;
    try { map = await _catMap('audio'); } catch (e) {}
    if (!map) { handleBackButton(); return; }
    let cid = _currentAudioCatId != null ? Number(_currentAudioCatId) : null;
    if (cid != null && map.has(cid)) {
        const target = _upStackFrom(map, 'audio', cid);
        if (_topBackIs(backToAudioCategories) && _sameStackIds(_audioNavStack, target)) { handleBackButton(); return; }
        _audioNavStack = target;
        backToAudioCategories();
        return;
    }
    // فهرست موقت (آخرین صوت‌ها، تقویم، علاقه‌مندی، جستجو): داخل «آیتم» هستیم → فهرست دستهٔ همان قطعه
    const tr = audioCurrentTracks[audioCurrentIndex] || audioBrowseTracks[0] || null;
    const tc = tr && tr.category_id != null ? Number(tr.category_id) : null;
    const cat = tc != null ? map.get(tc) : null;
    if (cat) {
        _audioNavStack = _upStackFrom(map, 'audio', cat.id);
        noBackPush(() => loadAudioPlaylist(cat.id, cat.name, Number(cat.track_count) || 0));
    } else {
        _audioNavStack = [];
        backToAudioCategories();
    }
}

async function mediaUpGallery() {
    if (!_isShown('gallery-photos-view')) {   // فهرست آلبوم‌ها (زیرآلبوم)
        if (_topBackIs(backToGalleryCategories)) handleBackButton(); else backToGalleryCategories();
        return;
    }
    let map = null;
    try { map = await _catMap('photo'); } catch (e) {}
    if (!map) { handleBackButton(); return; }
    const cid = _currentGalleryCatId != null ? Number(_currentGalleryCatId) : null;
    const target = cid != null && map.has(cid) ? _upStackFrom(map, 'photo', cid) : [];
    if (_topBackIs(backToGalleryCategories) && cid != null && _sameStackIds(_galleryNavStack, target)) { handleBackButton(); return; }
    _galleryNavStack = target;
    backToGalleryCategories();
}

function formatAudioTime(sec) {
    if(isNaN(sec) || !isFinite(sec)) return '۰:۰۰';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const toFarsiNum = n => n.toString().replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
    return toFarsiNum(m) + ':' + toFarsiNum(s.toString().padStart(2,'0'));
}

async function downloadCurrentAudio() {
    if(audioCurrentIndex < 0 || !audioCurrentTracks[audioCurrentIndex]) return;
    const tr = audioCurrentTracks[audioCurrentIndex];
    // باز کردن لینک دانلود در مرورگر خارجی — در PWA روی اندروید
    // مرورگر داخلی PWA اجازه دانلود نمی‌دهد
    if(tr.audio_url.startsWith('/audio/')) {
        const dlUrl = window.location.origin + '/api/download/audio/' + tr.audio_url.split('/').pop();
        window.open(dlUrl, '_blank');
    } else {
        window.open(tr.audio_url, '_blank');
    }
}

function _isShown(id) {
    const el = document.getElementById(id);
    return !!el && !el.classList.contains('hidden') && el.style.display !== 'none';
}

// ====================================================
// ناوبری مستقیم از بنر / لینک‌های داخلی
// ====================================================

// باز کردن یک دسته صوتی با ID
async function openAudioCatById(catId) {
    _audioCatsLoaded = false;
    _audioNavStack = [];
    await initAudioGallery();
    // پیدا کردن دسته در لیست رندر شده
    const view = document.getElementById('audio-categories-view');
    if (!view) return;
    const cats = await sharedJson('/api/audio/categories').catch(() => []);
    const cat = cats.find(c => c.id === catId);
    if (!cat) return;
    if (cat.sub_count > 0) { audioNavToSub(cat.id, cat.name, cat.track_count); }
    else { loadAudioPlaylist(cat.id, cat.name, cat.track_count); }
}

// باز کردن یک صوت با track ID
async function openAudioTrackById(trackId) {
    try {
        // دستهٔ قطعه اگر معلوم باشد (نتیجهٔ جستجو category_id دارد) مستقیم همان دسته؛ وگرنه دسته‌های ریشه
        let cands = [];
        const tmp = (window._mfTmp || {})['audio_' + trackId];
        if (tmp && tmp.category_id != null) {
            const map = await _catMap('audio').catch(() => null);
            const c = map && map.get(Number(tmp.category_id));
            if (c) cands = [c];
        }
        if (!cands.length) cands = await sharedJson('/api/audio/categories').catch(() => []);
        for (const cat of cands) {
            const tracks = await fetch(`/api/audio/categories/${cat.id}/tracks`).then(r => r.json()).catch(() => []);
            const idx = tracks.findIndex(t => t.id === trackId);
            if (idx >= 0) {
                _audioCatsLoaded = false;
                _audioNavStack = [];
                await initAudioGallery();
                loadAudioPlaylist(cat.id, cat.name, tracks.length);
                setTimeout(() => selectAudioBrowseTrack(idx), 500);
                return;
            }
        }
    } catch(e) {}
}

// باز کردن یک دسته ویدیویی با ID
async function openVideoCatById(catId) {
    _videoCatsLoaded = false;
    _videoNavStack = [];
    await initVideoGallery();
    const cats = await sharedJson('/api/videos/categories').catch(() => []);
    const cat = cats.find(c => c.id === catId);
    if (!cat) return;
    if (cat.sub_count > 0) { videoNavToSub(cat.id, cat.name, cat.video_count); }
    else { loadVideoList(cat.id, cat.name, cat.video_count); }
}

// باز کردن یک ویدیو با ID
async function openVideoItemById(itemId) {
    try {
        const cats = await sharedJson('/api/videos/categories').catch(() => []);
        for (const cat of cats) {
            const items = await fetch(`/api/videos/categories/${cat.id}/items`).then(r => r.json()).catch(() => []);
            const item = items.find(v => v.id === itemId);
            if (item) {
                _videoCatsLoaded = false;
                _videoNavStack = [];
                await initVideoGallery();
                await loadVideoList(cat.id, cat.name, items.length);
                await new Promise(r => setTimeout(r, 300));
                playVideoItem(itemId);
                return;
            }
        }
    } catch(e) {}
}

async function shareCurrentAudio() {
    if(audioCurrentIndex < 0 || !audioCurrentTracks[audioCurrentIndex]) return;
    const tr = audioCurrentTracks[audioCurrentIndex];
    try {
        if(navigator.share) {
            await navigator.share({ title: tr.title, url: tr.audio_url });
        } else {
            await navigator.clipboard.writeText(tr.audio_url);
            if(typeof showToast === 'function') showToast('لینک صوت کپی شد');
        }
    } catch(e) {}
}
