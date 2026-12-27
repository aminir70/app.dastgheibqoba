// ====================================================
function _pnhNews(fn){ pushBack(fn,'news'); }
// موتور اخبار (News)
// ====================================================
let newsState = { view: 'main', currentCat: { id: null, name: '' } };
let cachedNewsPosts = [];

// باز کردن پست خبری درون اپ (از اسلایدر)
async function openNewsPostInApp(postId, fallbackUrl) {
    // init:false تا initNews صدا زده نشه و با showNewsSingle race نکنه.
    // یک entry برای کل کار: back از خبر مستقیم به صفحهٔ قبل
    navToScreen('news', { init: false });
    // اگر قبلاً لود شده
    const cached = cachedNewsPosts.find(p => p.id === postId);
    if (cached) { noBackPush(() => showNewsSingle(postId)); return; }
    setNewsLoading(true);
    try {
        const res = await wpFetch(`posts/${postId}?_embed=1`);
        if (res.ok) {
            const post = await res.json();
            cachedNewsPosts = [post, ...cachedNewsPosts.filter(p => p.id !== post.id)];
            noBackPush(() => showNewsSingle(post.id));
            return;
        }
    } catch(e) {}
    setNewsLoading(false);
    if (fallbackUrl) openWebView(fallbackUrl);
}
const NEWS_CAT_NAMES = ['اخبار', 'خبر', 'news'];

function setNewsLoading(show) {
    const el = document.getElementById('news-loading');
    if (!el) return;
    if (show) { el.classList.remove('hidden'); el.classList.add('flex'); }
    else { el.classList.add('hidden'); el.classList.remove('flex'); }
}

async function initNews() {
    if (allWPCats.length === 0) {
        try { allWPCats = await getWPCategories(); } catch(e) {}
    }
    showNewsAllPosts();
}

async function showNewsAllPosts() {
    newsState.view = 'posts';
    newsState.currentCat = { id: null, name: 'اخبار' };
    document.getElementById('news-header-title').textContent = 'اخبار';
    document.getElementById('news-categories-view').classList.add('hidden');
    document.getElementById('news-single-view').classList.add('hidden');
    const postsView = document.getElementById('news-posts-view');
    postsView.classList.remove('hidden'); postsView.classList.add('flex');
    if (cachedNewsPosts.length > 0 && newsState.currentCat.id !== null) { postsView.innerHTML = renderWPPostsList(cachedNewsPosts, 'news'); _wpSetSub('news', toFa(cachedNewsPosts.length) + ' مطلب'); return; }
    cachedNewsPosts = [];
    postsView.innerHTML = '';
    setNewsLoading(true);
    try {
        // پیدا کردن ID دسته اخبار
        const cats = Array.isArray(allWPCats) ? allWPCats : [];
        const newsCat = cats.find(c => NEWS_CAT_NAMES.some(n => c.name.trim().includes(n)) && c.count > 0);
        const url = newsCat
            ? `posts?categories=${newsCat.id}&_embed=1&per_page=50`
            : `posts?_embed=1&per_page=50`;
        const res = await wpFetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        cachedNewsPosts = await res.json();
        postsView.innerHTML = renderWPPostsList(cachedNewsPosts, 'news');
        _wpSetSub('news', toFa(cachedNewsPosts.length) + ' مطلب');
    } catch(e) {
        postsView.innerHTML = loadErrorHtml(['showNewsAllPosts']);
    }
    setNewsLoading(false);
}

function showNewsMain() {
    newsState.view = 'main';
    document.getElementById('news-header-title').textContent = 'اخبار';
    document.getElementById('btn-news-settings').classList.add('hidden');
    const catView = document.getElementById('news-categories-view');
    const postsView = document.getElementById('news-posts-view');
    const singleView = document.getElementById('news-single-view');
    catView.classList.remove('hidden');
    postsView.classList.add('hidden'); postsView.classList.remove('flex');
    singleView.classList.add('hidden'); singleView.classList.remove('flex');

    let cats = allWPCats.filter(c => NEWS_CAT_NAMES.some(n => c.name.trim().includes(n)) && c.count > 0);
    if (cats.length === 0) cats = allWPCats.filter(c => c.parent === 0 && c.count > 0).slice(0, 6);
    catView.innerHTML = cats.length > 0
        ? renderWPCatGrid(cats, 'news')
        : _mdEmpty('fa-folder-open', 'دسته‌بندی اخبار یافت نشد');
}

async function showNewsPosts(catId, catName) {
    newsState.view = 'posts';
    newsState.currentCat = { id: catId, name: catName };
    document.getElementById('news-header-title').textContent = catName;
    document.getElementById('news-categories-view').classList.add('hidden');
    document.getElementById('news-single-view').classList.add('hidden');
    const postsView = document.getElementById('news-posts-view');
    postsView.classList.remove('hidden'); postsView.classList.add('flex');
    postsView.innerHTML = '';
    setNewsLoading(true);
    try {
        const res = await wpFetch(`posts?categories=${catId}&_embed=1&per_page=30`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        cachedNewsPosts = await res.json();
        postsView.innerHTML = renderWPPostsList(cachedNewsPosts, 'news');
        _wpSetSub('news', toFa(cachedNewsPosts.length) + ' مطلب');
    } catch(e) {
        postsView.innerHTML = loadErrorHtml(['showNewsPosts', Number(catId), act.s(catName)]);
    }
    setNewsLoading(false);
}

function showNewsSingle(postId) {
    const post = cachedNewsPosts.find(p => p.id === postId);
    if (!post) return;
    const listTop = document.getElementById('news-scroll').scrollTop;   // برگشت به همان جای فهرست
    _pnhNews(function() {
        withoutHistory(function() {
            newsState.view = 'posts';
            const scr = document.getElementById('screen-news');
            if (scr) scr.classList.remove('reading-mode');
            document.getElementById('btn-news-settings').classList.add('hidden');
            document.getElementById('news-header-title').textContent = 'اخبار';
            _wpSetSub('news', toFa(cachedNewsPosts.length) + ' مطلب');
            const sv = document.getElementById('news-single-view');
            const pv = document.getElementById('news-posts-view');
            if (sv) { sv.classList.add('hidden'); sv.classList.remove('flex'); }
            if (pv) { pv.classList.remove('hidden'); pv.classList.add('flex'); }
            document.getElementById('news-scroll').scrollTop = listTop;
        });
    });
    newsState.view = 'single';
    const screen = document.getElementById('screen-news');
    if (screen) screen.classList.add('reading-mode');
    document.getElementById('news-header-title').textContent = _wpTitle(post);
    _wpSetSub('news', 'خبر');
    if (typeof trackView === 'function') trackView('news', 'news', postId, document.getElementById('news-header-title').textContent);
    document.getElementById('btn-news-settings').classList.remove('hidden');
    document.getElementById('news-posts-view').classList.add('hidden');
    document.getElementById('news-posts-view').classList.remove('flex');
    const sv = document.getElementById('news-single-view');
    sv.classList.remove('hidden'); sv.classList.add('flex');
    renderWPSingle(post, 'news');
}

// دکمهٔ بازگشت هدر — همان مسیر دکمهٔ بک گوشی
function newsNavBack() { handleBackButton(); }

// ====================================================
// موتور بیانیه‌ها (Statements)
// ====================================================
let statementsState = { view: 'main', currentCat: { id: null, name: '' } };
let cachedStatementsPosts = [];
const STATEMENTS_CAT_NAMES = ['بیانیه', 'اطلاعیه', 'بیانیه‌ها', 'پیام ها', 'پیام‌ها'];

function setStatementsLoading(show) {
    const el = document.getElementById('statements-loading');
    if (!el) return;
    if (show) { el.classList.remove('hidden'); el.classList.add('flex'); }
    else { el.classList.add('hidden'); el.classList.remove('flex'); }
}

async function initStatements() {
    if (allWPCats.length === 0) {
        try { allWPCats = await getWPCategories(); } catch(e) {}
    }
    showStatementsAllPosts();
}

async function showStatementsAllPosts() {
    statementsState.view = 'posts';
    statementsState.currentCat = { id: null, name: 'بیانیه‌ها' };
    document.getElementById('statements-header-title').textContent = 'بیانیه‌ها';
    document.getElementById('btn-statements-settings').classList.add('hidden');
    document.getElementById('statements-categories-view').classList.add('hidden');
    document.getElementById('statements-single-view').classList.add('hidden');
    const postsView = document.getElementById('statements-posts-view');
    postsView.classList.remove('hidden'); postsView.classList.add('flex');
    if (cachedStatementsPosts.length > 0 && statementsState.currentCat.id !== null) { postsView.innerHTML = renderWPPostsList(cachedStatementsPosts, 'statements'); _wpSetSub('statements', toFa(cachedStatementsPosts.length) + ' مطلب'); return; }
    cachedStatementsPosts = [];
    postsView.innerHTML = '';
    setStatementsLoading(true);
    try {
        // پیدا کردن ID دسته بیانیه
        const cats = Array.isArray(allWPCats) ? allWPCats : [];
        const stmtCat = cats.find(c => STATEMENTS_CAT_NAMES.some(n => c.name.trim().includes(n)) && c.count > 0);
        const url = stmtCat
            ? `posts?categories=${stmtCat.id}&_embed=1&per_page=50`
            : `posts?_embed=1&per_page=50`;
        const res = await wpFetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        cachedStatementsPosts = await res.json();
        postsView.innerHTML = renderWPPostsList(cachedStatementsPosts, 'statements');
        _wpSetSub('statements', toFa(cachedStatementsPosts.length) + ' مطلب');
    } catch(e) {
        postsView.innerHTML = loadErrorHtml(['showStatementsAllPosts']);
    }
    setStatementsLoading(false);
}

function showStatementsMain() {
    statementsState.view = 'main';
    document.getElementById('statements-header-title').textContent = 'بیانیه‌ها';
    document.getElementById('btn-statements-settings').classList.add('hidden');
    const catView = document.getElementById('statements-categories-view');
    const postsView = document.getElementById('statements-posts-view');
    const singleView = document.getElementById('statements-single-view');
    catView.classList.remove('hidden');
    postsView.classList.add('hidden'); postsView.classList.remove('flex');
    singleView.classList.add('hidden'); singleView.classList.remove('flex');

    let cats = allWPCats.filter(c => STATEMENTS_CAT_NAMES.some(n => c.name.trim().includes(n)) && c.count > 0);
    if (cats.length === 0) cats = allWPCats.filter(c => c.parent === 0 && c.count > 0).slice(0, 6);
    catView.innerHTML = cats.length > 0
        ? renderWPCatGrid(cats, 'statements')
        : _mdEmpty('fa-folder-open', 'دسته‌بندی بیانیه‌ها یافت نشد');
}

async function showStatementsPosts(catId, catName) {
    statementsState.view = 'posts';
    statementsState.currentCat = { id: catId, name: catName };
    document.getElementById('statements-header-title').textContent = catName;
    document.getElementById('statements-categories-view').classList.add('hidden');
    document.getElementById('statements-single-view').classList.add('hidden');
    const postsView = document.getElementById('statements-posts-view');
    postsView.classList.remove('hidden'); postsView.classList.add('flex');
    postsView.innerHTML = '';
    setStatementsLoading(true);
    try {
        const res = await wpFetch(`posts?categories=${catId}&_embed=1&per_page=30`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        cachedStatementsPosts = await res.json();
        postsView.innerHTML = renderWPPostsList(cachedStatementsPosts, 'statements');
        _wpSetSub('statements', toFa(cachedStatementsPosts.length) + ' مطلب');
    } catch(e) {
        postsView.innerHTML = loadErrorHtml(['showStatementsPosts', Number(catId), act.s(catName)]);
    }
    setStatementsLoading(false);
}

function showStatementsSingle(postId) {
    const post = cachedStatementsPosts.find(p => p.id === postId);
    if (!post) return;
    const listTop = document.getElementById('statements-scroll').scrollTop;   // برگشت به همان جای فهرست
    _pnhNews(function() {
        withoutHistory(function() {
            statementsState.view = 'posts';
            const scr = document.getElementById('screen-statements');
            if (scr) scr.classList.remove('reading-mode');
            document.getElementById('btn-statements-settings').classList.add('hidden');
            document.getElementById('statements-header-title').textContent = 'بیانیه‌ها';
            _wpSetSub('statements', toFa(cachedStatementsPosts.length) + ' مطلب');
            const sv = document.getElementById('statements-single-view');
            const pv = document.getElementById('statements-posts-view');
            if (sv) { sv.classList.add('hidden'); sv.classList.remove('flex'); }
            if (pv) { pv.classList.remove('hidden'); pv.classList.add('flex'); }
            document.getElementById('statements-scroll').scrollTop = listTop;
        });
    });
    statementsState.view = 'single';
    const screen = document.getElementById('screen-statements');
    if (screen) screen.classList.add('reading-mode');
    document.getElementById('statements-header-title').textContent = _wpTitle(post);
    _wpSetSub('statements', 'بیانیه');
    document.getElementById('btn-statements-settings').classList.remove('hidden');
    document.getElementById('statements-posts-view').classList.add('hidden');
    document.getElementById('statements-posts-view').classList.remove('flex');
    const sv = document.getElementById('statements-single-view');
    sv.classList.remove('hidden'); sv.classList.add('flex');
    renderWPSingle(post, 'statements');
}

function statementsNavBack() { handleBackButton(); }

// از نوار «در حال پخش»: برگشت به بیانیهٔ در حال پخش (اگر هنوز در حافظه باشد) — یک entry
function npOpenStatementPost(postId) {
    if (!cachedStatementsPosts.find(p => p.id === postId)) { navToScreen('statements'); return; }
    navToScreen('statements', { init: false });
    noBackPush(function() { showStatementsSingle(postId); });
}

// ====================================================
// توابع مشترک WP برای اخبار و بیانیه‌ها
// ====================================================
function renderWPCatGrid(cats, screen) {
    const onclickFn = screen === 'news' ? 'showNewsPosts' : 'showStatementsPosts';
    return cats.map(c => _wpCatRow(c, act('click', onclickFn, c.id, wpDecodeName(c.name)), 'post')).join('');
}

function renderWPPostsList(posts, screen) {
    return _wpPostsHtml(posts, screen === 'news' ? 'showNewsSingle' : 'showStatementsSingle', true);
}

const _wpRenderTok = {};
async function renderWPSingle(post, screen) {
    const prefix = screen;
    // مطلب قبلی فوراً پاک شود؛ پاسخی که دیر برسد و مال مطلب دیگری باشد کنار گذاشته می‌شود
    const _tok = _wpRenderTok[screen] = (_wpRenderTok[screen] || 0) + 1;
    const stale = () => _wpRenderTok[screen] !== _tok;
    const want = window._wpPanePref || null; window._wpPanePref = null;
    const contentEl = document.getElementById(`${prefix}-single-content`);
    const tabs = document.getElementById(`${prefix}-single-tabs`);
    contentEl._lc = null;
    contentEl.innerHTML = '<div class="lc-pending" role="status"><i></i>در حال دریافت متن…</div>';
    if (tabs) { tabs.classList.add('hidden'); tabs.innerHTML = ''; }
    // هدر را فوری نمایش بده
    const titleText = _wpTitle(post);
    document.getElementById(`${prefix}-single-title`).textContent = titleText;
    document.getElementById(`${prefix}-single-date`).textContent = _wpDate(post.date);
    const catsEl = document.getElementById(`${prefix}-single-cats`);
    if (catsEl) catsEl.innerHTML = _wpCatPills(post, '');
    _wpSetHero(document.getElementById(`${prefix}-single-image`), _wpThumb(post));
    const scroller = document.getElementById(`${prefix}-scroll`);
    if (scroller) scroller.scrollTop = 0;

    window._wpSingleCtx = { screen: screen, id: post.id };   // نوار «در حال پخش» می‌داند صوت مال کدام مطلب است
    const pageMediaP = fetchPageMedia(post.id);
    const media = extractMediaFromPost(post);

    const needExtra = (media.audioTracks.length === 0) || (media.hasAudioPlaylist && media.audioTracks.length < 2);
    const needPage = !media.audioTracks.length || (!media.iframes.length && !media.videos.length);
    const build = () => {
        if (media.audioTracks.length === 1 && !media.audioTracks[0].title) media.audioTracks[0].title = escHtml(titleText);
        return { audio: _buildAudioHtml(media.audioTracks, { cover: _wpThumb(post), pageCover: media.pageCover, title: titleText }), video: _wpVideoHtml(media), n: { audio: media.audioTracks.length, video: media.iframes.length + media.videos.length } };
    };
    const after = () => {
        contentEl.style.fontSize = fontSize + 'px';
        _paInitAll(contentEl);
        convertDOMNumbers(contentEl);
        _fixContentLinks(contentEl);
    };
    // متن همین حالا؛ صوت/ویدیو که برسد تب‌ها کامل می‌شود
    _wpMountPanes(contentEl, tabs, Object.assign(build(), { text: _wpTextHtml(media, post) }), { pending: needExtra || needPage, want: want });
    after();

    if (!needExtra && !needPage) return;
    const before = `${media.audioTracks.length}|${media.iframes.length}|${media.videos.length}`;
    // پلی‌لیست صوتی: اگر فقط یک تراک استخراج شده، بقیه را از media endpoint بگیر
    if (needExtra) {
        const extra = await _fetchPostAudioTracks(post.id).catch(() => []);
        if (stale()) return;
        if (extra.length > media.audioTracks.length) media.audioTracks = _mergeAudioTracks(extra, media.audioTracks);
    }
    if (!media.audioTracks.length || (!media.iframes.length && !media.videos.length)) {
        mergePageMedia(media, await pageMediaP);
        if (stale()) return;
    }
    const now = `${media.audioTracks.length}|${media.iframes.length}|${media.videos.length}`;
    if (now !== before) { _wpMountPanes(contentEl, tabs, Object.assign(build(), { text: null }), { pending: false }); after(); }
    else { _paApplyLateCover(contentEl, media.pageCover); _wpPendingDone(contentEl); }
}

// ناوبری مستقیم برای لینک‌های داخلی بنر
async function openNewsCatById(catId) {
    if (allWPCats.length === 0) {
        try { allWPCats = await getWPCategories(); } catch(e) {}
    }
    const cat = allWPCats.find(c => c.id === catId);
    if (cat) showNewsPosts(cat.id, cat.name);
}
