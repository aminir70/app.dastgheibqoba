// ====================================================
// متغیرهای کتابخانه و کتاب‌خوان
// ====================================================
let allBooks=[], currentBookId=null, bookData=[], currentIndex=0;
let fontSize=16, currentTheme='light', currentFont='vazir', lineHeight=2.2;
let titleFont='inherit', titleSize=18;
let uiVisible=true, bookmarks=[], notes={};
let _searchHighlightQuery = null;
let touchStartX=0, touchEndX=0;

// پیشرفت مطالعهٔ یک کتاب (درصد از روی اندیس صفحهٔ ذخیره‌شده) — برای کارت‌های کتابخانه و قفسهٔ خانه
function _bookProgress(book) {
    let saved = 0;
    try { saved = parseInt(localStorage.getItem('book_' + book.id + '_page') || '0', 10) || 0; } catch (e) {}
    return saved && book.page_count ? Math.round((saved / book.page_count) * 100) : 0;
}
// آخرین زمان مطالعهٔ یک کتاب دیتابیسی (۰ = هیچ‌وقت)؛ PDF ردیابی پیشرفت ندارد
function _bookLastRead(book) {
    if (book.book_type === 'pdf') return 0;
    try { return parseInt(localStorage.getItem('book_' + book.id + '_last_read') || '0', 10) || 0; } catch (e) { return 0; }
}

// فیلتر کتابخانه: all | reading | downloaded (فقط در حافظه؛ بخش خالی پنهان می‌شود)
let _libFilter = 'all';

// کارت کتاب در شبکهٔ کتابخانه: جلد ۳:۴، عنوان دو خطی، نوار پیشرفت زیر جلد (نه روی آن)، نشان کوچک دانلود در گوشهٔ جلد
function _libCard(book, i, isOffline) {
    const progress = _bookProgress(book);
    const offline = isBookOffline(book.id);
    const unavailable = isOffline && !offline;
    const isPdf = book.book_type === 'pdf';
    const meta = book.author || (book.page_count ? toFa(book.page_count) + ' صفحه' : '');
    const dl = !isOffline
        ? `<button type="button" aria-label="${offline ? 'حذف از حافظهٔ آفلاین' : 'دانلود برای مطالعهٔ آفلاین'}"${act('click', 'toggleOfflineBook', book.id)} data-stop id="dl-btn-${book.id}" class="hx-dl${offline ? ' on' : ''}" title="${offline ? 'حذف آفلاین' : 'دانلود'}"><i class="fas ${offline ? 'fa-check' : 'fa-download'}"></i></button>`
        : (offline ? `<span class="hx-dl on" title="آفلاین"><i class="fas fa-check"></i></span>` : '');
    return `<div class="lb-bk${unavailable ? ' lb-off' : ''}">
        <button type="button"${act('click', isPdf ? 'openPdfBook' : 'openBook', book.id)} class="lb-open" aria-label="${escHtml(book.title)}">
            <span class="hx-cv lb-cv book-cover-wrap k${i % 4}">
                ${book.cover ? `<img src="${safeUrl(book.cover)}" alt="" loading="lazy" class="hx-cv-img" data-error="bookCoverImgErr" data-args='[{"$":"el"}]'>` : ''}
                <span class="hx-cv-fb" style="${book.cover ? 'display:none' : ''}"><b>${escHtml(book.title)}</b></span>
            </span>
            <span class="lb-bk-t book-title">${escHtml(book.title)}</span>
            <span class="lb-bk-m">${escHtml(meta)}${isPdf ? ` <i class="hx-pill">PDF</i>` : ''}</span>
            ${progress > 0 ? `<span class="lb-pr"><span class="hx-bar"><i style="width:${progress}%"></i></span><em>${toFa(progress)}٪</em></span>` : ''}
        </button>
        ${dl}
    </div>`;
}

// فیلتر شمارنده‌دار «همه | در حال مطالعه | دانلودشده» (بخش خالی نمی‌آید؛ اگر فقط «همه» بماند کل نوار پنهان است)
function _libRenderFilters(counts) {
    const box = document.getElementById('lib-filters');
    if (!box) return;
    const segs = [['all', 'همه', counts.all]];
    if (counts.reading) segs.push(['reading', 'در حال مطالعه', counts.reading]);
    if (counts.downloaded) segs.push(['downloaded', 'دانلودشده', counts.downloaded]);
    if (segs.length < 2) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.innerHTML = segs.map(([k, label, n]) =>
        `<button type="button" role="tab" aria-selected="${_libFilter === k}"${act('click', 'setLibFilter', act.s(k))} class="hx-tab${_libFilter === k ? ' on' : ''}">${label}<i>${toFa(n)}</i></button>`).join('');
    box.classList.remove('hidden');
}

function _renderLibGrid() {
    const grid = document.getElementById('books-grid'), count = document.getElementById('lib-count');
    if (!grid || !count) return;
    const isOffline = !navigator.onLine;
    // مرتب‌سازی بر اساس ترتیب ادمین
    const sorted = [...allBooks].sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999));
    const counts = {
        all: sorted.length,
        reading: sorted.filter(b => _bookLastRead(b) > 0).length,
        downloaded: sorted.filter(b => isBookOffline(b.id)).length
    };
    if (_libFilter !== 'all' && !counts[_libFilter]) _libFilter = 'all';
    let list = sorted;
    if (_libFilter === 'reading') list = sorted.filter(b => _bookLastRead(b) > 0).sort((a, b) => _bookLastRead(b) - _bookLastRead(a));
    else if (_libFilter === 'downloaded') list = sorted.filter(b => isBookOffline(b.id));
    _libRenderFilters(counts);
    count.textContent = list.length ? toFa(list.length) + ' عنوان' + (_libFilter === 'all' ? ' کتاب' : '') : '';
    grid.innerHTML = list.map((b, i) => _libCard(b, i, isOffline)).join('');
}
function setLibFilter(f) {
    _libFilter = (f === 'reading' || f === 'downloaded') ? f : 'all';
    _renderLibGrid();
    const sc = document.querySelector('#screen-library .lb-scroll');
    if (sc) sc.scrollTop = 0;
}
// بعد از بسته شدن فهرست/کتاب‌خوان (پیشرفت تازه شده) یا آمدن به کتابخانه: شبکه دوباره ساخته شود
function _libRefresh() {
    const sc = document.getElementById('screen-library');
    if (sc && sc.classList.contains('active') && allBooks.length) { try { _renderLibGrid(); } catch (e) {} }
}

// تلاش دوباره بعد از خطای دریافت فهرست کتاب‌ها
async function reloadBooks() {
    const grid = document.getElementById('books-grid'), errBox = document.getElementById('lib-error');
    if (errBox) { errBox.classList.add('hidden'); errBox.innerHTML = ''; }
    if (grid) grid.innerHTML = '<div class="lb-sk"><i></i><b></b></div>'.repeat(6);
    try {
        const r = await fetch('/api/books');
        if (!r.ok) throw new Error('books ' + r.status);
        const rows = await r.json();
        if (!Array.isArray(rows)) throw new Error('invalid');
        allBooks = rows;
        window._booksErr = false;
        try { localStorage.setItem('cached_books_list', JSON.stringify(allBooks)); } catch (e2) {}
        try { await loadOfflineBookIds(); } catch (e3) {}
    } catch (e) { window._booksErr = true; }
    renderLibrary();
}

// ====================================================
// رندر کتابخانه
// ====================================================
function renderLibrary() {
    const grid=document.getElementById('books-grid'), empty=document.getElementById('lib-empty'), count=document.getElementById('lib-count');
    const homeContainer=document.getElementById('home-books-container');
    if(!grid || !homeContainer || !empty) return;

    const isOffline = !navigator.onLine;

    // نمایش/مخفی کردن بنر آفلاین
    let offlineBanner = document.getElementById('offline-library-banner');
    if (isOffline) {
        if (!offlineBanner) {
            offlineBanner = document.createElement('div');
            offlineBanner.id = 'offline-library-banner';
            offlineBanner.className = 'lb-offline';
            offlineBanner.innerHTML = '<i class="fas fa-wifi-slash"></i><span>حالت آفلاین — فقط کتاب‌های دانلودشده قابل مطالعه‌اند</span>';
            grid.parentElement.insertBefore(offlineBanner, grid);
        }
        offlineBanner.style.display = '';
    } else if (offlineBanner) {
        offlineBanner.style.display = 'none';
    }

    const errBox = document.getElementById('lib-error');
    if (errBox) { errBox.classList.add('hidden'); errBox.innerHTML = ''; }
    if (!allBooks.length) {
        count.textContent = '';
        grid.innerHTML='';
        homeContainer.innerHTML='';
        const fil = document.getElementById('lib-filters');
        if (fil) { fil.classList.add('hidden'); fil.innerHTML = ''; }
        if (typeof renderContinueReading === 'function') { try { renderContinueReading(); } catch(e) {} }
        if (window._booksErr && errBox) {
            // دریافت فهرست شکست خورده و کشی هم نیست → خطا + تلاش دوباره (نه «کتابخانه خالی است»)
            empty.classList.add('hidden'); empty.classList.remove('flex');
            errBox.innerHTML = loadErrorHtml(['reloadBooks'], 'دریافت فهرست کتاب‌ها ممکن نشد');
            errBox.classList.remove('hidden');
            return;
        }
        empty.classList.remove('hidden');
        empty.classList.add('flex');
        return;
    }
    empty.classList.add('hidden');
    empty.classList.remove('flex');

    _renderLibGrid();

    // کارت کتاب در قفسهٔ خانه (جلد ۳:۴ با سایه، عنوان دو خطی، یک خط اطلاعات)
    const renderHomeCard = (book, i) => {
        const progress=_bookProgress(book);
        const offline = isBookOffline(book.id);
        const unavailable = isOffline && !offline;
        const meta = offline ? 'دانلود شده' : (book.page_count ? toFa(book.page_count)+' صفحه' : (book.author||''));
        const dl = !isOffline
            ? `<button type="button" aria-label="${offline ? 'حذف از حافظهٔ آفلاین' : 'دانلود برای مطالعهٔ آفلاین'}"${act('click', 'toggleOfflineBook', book.id)} data-stop id="dl-btn-${book.id}" class="hx-dl${offline ? ' on' : ''}" title="${offline ? 'حذف آفلاین' : 'دانلود'}"><i class="fas ${offline ? 'fa-check' : 'fa-download'}"></i></button>`
            : (offline ? `<span class="hx-dl on" title="آفلاین"><i class="fas fa-check"></i></span>` : '');
        return `<div${act('click', book.book_type==='pdf'?'openPdfBook':'openBook', book.id)} class="hx-bk book-card cursor-pointer${unavailable ? ' opacity-40' : ''}" role="button" tabindex="0" aria-label="${escHtml(book.title)}">
            <div class="hx-cv book-cover-wrap k${i%4}">
                ${book.cover?`<img src="${safeUrl(book.cover)}" alt="" loading="lazy" class="hx-cv-img" data-error="bookCoverImgErr" data-args='[{"$":"el"}]'>`:''}
                <div class="hx-cv-fb" style="${book.cover?'display:none':''}"><b>${escHtml(book.title)}</b></div>
                ${progress>0?`<span class="hx-cv-prog"><i style="width:${progress}%"></i></span>`:''}
                ${dl}
            </div>
            <h3 class="hx-bk-t book-title">${escHtml(book.title)}</h3>
            <p class="hx-bk-m">${escHtml(meta)}</p>
        </div>`;
    };

    // در خانه: کتاب‌ها بر اساس ترتیب ادمین (sort_order)؛ همان ۸ کتاب اول
    const titleEl = document.getElementById('home-books-title');
    if (titleEl) titleEl.textContent = 'کتابخانه';
    const subEl = document.getElementById('home-books-sub');
    if (subEl) subEl.textContent = toFa(allBooks.length) + ' عنوان';
    const homeBooks = [...allBooks].sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999));
    homeContainer.innerHTML = homeBooks.slice(0, 8).map((b, i) => renderHomeCard(b, i)).join('');
    if (typeof renderContinueReading === 'function') { try { renderContinueReading(); } catch(e) {} }
}

// ====================================================
// PDF — باز کردن مستقیم در تب جدید
// ====================================================
function openPdfBook(bookId) {
    localStorage.setItem('book_'+bookId+'_last_read', Date.now().toString());
    const a = document.createElement('a');
    a.href = '/api/books/' + bookId + '/pdf';
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => document.body.removeChild(a), 100);
}

async function openBook(bookId, targetPageNum, searchQuery) {
    let _searchHit = false;
    localStorage.setItem('book_'+bookId+'_last_read', Date.now().toString());
    const ls=document.getElementById('loading-screen');
    ls.style.display='flex';
    ls.classList.remove('hidden');
    ls.style.opacity='1';
    try {
        let rows;
        const isOnline = navigator.onLine;
        const offlineData = await getOfflineBook(bookId).catch(() => null);

        if (!isOnline && offlineData) {
            // حالت آفلاین: بارگذاری از IndexedDB
            rows = offlineData.pages;
            showToast('بارگذاری از حافظه آفلاین');
        } else if (!isOnline && !offlineData) {
            throw new Error('این کتاب دانلود نشده. برای مطالعه آفلاین ابتدا آن را دانلود کنید');
        } else {
            // حالت آنلاین: دریافت از سرور
            const r = await fetch('/api/books/'+bookId+'/pages');
            try { rows = await r.json(); } catch(err) { throw new Error('پاسخ سرور نامعتبر است'); }
            if (!r.ok) throw new Error(rows.error || 'مشکل در ارتباط با سرور');
        }

        if (!Array.isArray(rows)) throw new Error('ساختار اطلاعات کتاب نامعتبر است');
        if (rows.length === 0) throw new Error('این کتاب هیچ محتوایی ندارد');

        currentBookId=bookId;
        bookData=rows.map((item,index)=>({
            index: index,
            rowId: item.ID,
            name: item.name || 'بدون عنوان',
            text: item.text || '',
            season: item.season || 'بدون فصل'
        }));

        loadBookUserData();
        buildTOC();

        const slider=document.getElementById('page-slider');
        if(slider) slider.max=bookData.length-1;

        if (targetPageNum != null || searchQuery) {
            let idx = -1;
            // ۰) تطبیق دقیق با شناسه‌ی ردیف (قطعی‌ترین — از نتیجه‌ی سرور)
            if (targetPageNum != null) {
                idx = bookData.findIndex(p => p.rowId != null && String(p.rowId) === String(targetPageNum));
            }
            // ۱) تطبیق متنی با نرمال‌سازی فارسی/عربی + حذف HTML
            if (idx < 0 && searchQuery) {
                const nf = (typeof _normFa === 'function')
                    ? _normFa
                    : (s => (s||'').toString().toLowerCase());
                const clean = s => nf((s == null ? '' : s.toString()).replace(/<[^>]*>/g, ' '));
                const sq = nf(searchQuery);
                const norm = bookData.map(p => clean(p.name) + ' ' + clean(p.text));
                idx = norm.findIndex(t => t.includes(sq));
                if (idx < 0) {
                    const words = sq.split(' ').filter(w => w.length > 1);
                    if (words.length) idx = norm.findIndex(t => words.every(w => t.includes(w)));
                }
                if (idx < 0) {
                    const words = sq.split(' ').filter(w => w.length > 1).sort((a, b) => b.length - a.length);
                    if (words.length) idx = norm.findIndex(t => t.includes(words[0]));
                }
            }
            _searchHit = idx >= 0;
            currentIndex = idx >= 0 ? idx : 0;
        } else {
            currentIndex=parseInt(localStorage.getItem('book_'+bookId+'_page')||'0');
            if(currentIndex>=bookData.length || isNaN(currentIndex)) currentIndex=0;
        }

        const book=allBooks.find(b=>b.id == bookId);
        document.getElementById('toc-book-title').textContent=book?book.title:'کتاب';
        document.getElementById('book-main-title').textContent=book?book.title:'کتاب';
        if (typeof trackView === 'function') trackView('library', 'book', bookId, book ? book.title : null);

        hideLoading();
        if ((targetPageNum != null || searchQuery) && _searchHit) {
            // صفحه پیدا شد → مستقیم به همان صفحه‌ی متن + هایلایت کلمه جستجو
            if (searchQuery) _searchHighlightQuery = searchQuery;
            goToPage(currentIndex);
        } else {
            // پیدا نشد (یا فقط عنوان مطابقت داشت) → فهرست
            openToc();
        }
    } catch(e) {
        console.error("Open Book Error:", e);
        hideLoading();
        showToast('خطا: ' + e.message);
    }
}

async function toggleOfflineBook(bookId) {
    if (isBookOffline(bookId)) {
        if (!confirm('این کتاب از حافظه آفلاین حذف شود؟')) return;
        await removeOfflineBook(bookId);
        updateDlBtn(bookId, false);
        showToast('کتاب از حافظه حذف شد');
    } else {
        const btn = document.getElementById('dl-btn-' + bookId);
        document.querySelectorAll('[id="dl-btn-' + bookId + '"]').forEach(b => { b.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'; b.disabled = true; });
        try {
            const pageCount = await downloadBookForOffline(bookId, (pct, msg) => {
                if (btn) btn.title = msg;
            });
            updateDlBtn(bookId, true);
            showToast(`کتاب ذخیره شد (${toFa(pageCount)} صفحه)`);
        } catch(e) {
            if (btn) { btn.disabled = false; updateDlBtn(bookId, false); }
            showToast('خطا در دانلود: ' + e.message);
        }
    }
}

function updateDlBtn(bookId, downloaded) {
    // همان شناسه هم در قفسهٔ خانه و هم در شبکهٔ کتابخانه هست (هر دو .hx-dl)؛ هر دو به‌روز شوند
    document.querySelectorAll('[id="dl-btn-' + bookId + '"]').forEach(btn => {
        btn.disabled = false;
        btn.className = 'hx-dl' + (downloaded ? ' on' : '');
        btn.innerHTML = `<i class="fas ${downloaded ? 'fa-check' : 'fa-download'}"></i>`;
        btn.title = downloaded ? 'حذف از حافظه آفلاین' : 'دانلود برای آفلاین';
        btn.setAttribute('aria-label', downloaded ? 'حذف از حافظهٔ آفلاین' : 'دانلود برای مطالعهٔ آفلاین');
    });
}

// ====================================================
// TOC و کتاب‌خوان
// ====================================================
function openToc() {
    updateTocProgressUI();
    buildBookmarksTab();
    buildNotesTab();
    const toc = document.getElementById('toc-overlay');
    const reader = document.getElementById('reader-overlay');
    if (toc.classList.contains('open')) return;
    const readerWasOpen = reader.classList.contains('open');
    toc.classList.add('open');
    // back: فهرست بسته شود (و اگر متن زیرش باز بود، همان بماند)
    pushBack(function() {
        closeToc();
        if (readerWasOpen) reader.classList.add('open');
    }, 'toc');
}
function closeToc() { document.getElementById('toc-overlay').classList.remove('open'); _libRefresh(); }
// رفتن از فهرست به متن. ورق زدن، اسلایدر و پرش به صفحه وقتی متن باز است
// entry تازه نمی‌سازند — وگرنه بعد از چند ورق، back چند بار روی همان متن می‌ماند.
function openReader() {
    const toc = document.getElementById('toc-overlay');
    const reader = document.getElementById('reader-overlay');
    const tocWasOpen = toc.classList.contains('open');
    if (tocWasOpen) toc.classList.remove('open');
    if (reader.classList.contains('open')) {
        // فهرستی که روی همین متن باز شده بود با انتخاب فصل بسته شد → entryش هم برود
        if (tocWasOpen) dropBack('toc');
        return;
    }
    reader.classList.add('open');
    // back: متن بسته شود و فهرست (اگر از آن آمده بودیم) دوباره دیده شود
    pushBack(function() {
        closeReader();
        if (tocWasOpen) toc.classList.add('open');
    }, 'reader');
}
function closeReader() {
    _flushSavePage();
    document.getElementById('reader-overlay').classList.remove('open');
    if (typeof renderContinueReading === 'function') { try { renderContinueReading(); } catch(e) {} }
    _libRefresh();
}
function _flushSavePage() {
    if (_savePageTimer) {
        clearTimeout(_savePageTimer);
        _savePageTimer = null;
        try { if (currentBookId != null) { localStorage.setItem('book_'+currentBookId+'_page', currentIndex); localStorage.setItem('book_'+currentBookId+'_last_read', Date.now().toString()); } } catch(e) {}
    }
}
window.addEventListener('beforeunload', () => { try { _flushSavePage(); } catch(e) {} });

function buildTOC() {
    const container=document.getElementById('main-toc-container'); if(!container||!bookData.length) return;
    let seasons={};
    bookData.forEach((p,i)=>{ const s=p.season||'بدون فصل'; if(!seasons[s]) seasons[s]=[]; seasons[s].push({...p,originalIndex:i}); });
    let html='';
    let seasonIndex=0;
    Object.keys(seasons).forEach(season=>{
        const pages=seasons[season];
        const sid='toc-season-'+seasonIndex;
        // همهٔ سرفصل‌ها بسته شروع می‌شوند؛ کاربر خودش باز می‌کند
        html+=`<section class="tc-sea" id="${sid}-box">
            <button type="button" id="${sid}-btn"${act('click', 'toggleTocSeason', sid)} class="tc-sea-h" aria-expanded="false" aria-controls="${sid}">
                <span class="tc-sea-ic"><i class="fas fa-folder"></i></span>
                <span class="tc-sea-t">${escHtml(toFa(season))}</span>
                <i class="tc-n">${toFa(pages.length)} صفحه</i>
                <i class="fas fa-chevron-down tc-chev" id="${sid}-chevron" aria-hidden="true"></i>
            </button>
            <div id="${sid}" class="tc-pages hidden">`;
        pages.forEach(p=>{ html+=`<button type="button"${act('click', 'goToPage', p.originalIndex)} class="tc-pg" data-idx="${p.originalIndex}"><span class="tc-pg-n">${toFa(p.originalIndex+1)}</span><span class="tc-pg-t">${escHtml(toFa(p.name))}</span></button>`; });
        html+=`</div></section>`;
        seasonIndex++;
    });
    container.innerHTML=html;
    const sub=document.getElementById('toc-sub');
    if(sub) sub.textContent=toFa(seasonIndex)+' فصل · '+toFa(bookData.length)+' صفحه';
    _syncTocCurrent();
}

// صفحه/فصل جاری در فهرست نشان داده شود (هنگام باز شدن فهرست و بعد از ساخت آن)
function _syncTocCurrent() {
    const c=document.getElementById('main-toc-container'); if(!c) return;
    c.querySelectorAll('.tc-pg.on').forEach(el=>{ el.classList.remove('on'); el.removeAttribute('aria-current'); });
    c.querySelectorAll('.tc-sea.cur').forEach(el=>el.classList.remove('cur'));
    const cur=c.querySelector('.tc-pg[data-idx="'+currentIndex+'"]');
    if(cur){ cur.classList.add('on'); cur.setAttribute('aria-current','true'); const box=cur.closest('.tc-sea'); if(box) box.classList.add('cur'); }
}

function toggleTocSeason(sid) {
    const el = document.getElementById(sid);
    const btn = document.getElementById(sid+'-btn');
    if (!el) return;
    const open = el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); const box = btn.parentElement; if (box) box.classList.toggle('open', open); }
}

function updateTocProgressUI() {
    if(!bookData.length) return;
    const pct=Math.round(((currentIndex+1)/bookData.length)*100);
    const bar=document.getElementById('toc-progress-bar'), text=document.getElementById('toc-progress-text'), info=document.getElementById('toc-page-info');
    if(bar) bar.style.width=pct+'%'; if(text) text.textContent=toFa(pct)+'٪'; if(info) info.textContent='صفحهٔ '+toFa(currentIndex+1)+' از '+toFa(bookData.length);
    // جلد کوچک + برچسب («شروع مطالعه» تا وقتی صفحه‌ای ذخیره نشده)
    const book=allBooks.find(b=>b.id==currentBookId);
    const cov=document.getElementById('toc-cover');
    if(cov){ if(book&&book.cover){ cov.src=safeUrl(book.cover); cov.classList.remove('hidden'); } else { cov.removeAttribute('src'); cov.classList.add('hidden'); } }
    const lab=document.getElementById('toc-cont-label');
    if(lab){ let started=false; try{ started=localStorage.getItem('book_'+currentBookId+'_page')!==null; }catch(e){} lab.innerHTML='<i class="fas fa-book-open"></i> '+(started?'در حال مطالعه':'شروع مطالعه'); }
    _syncTocCurrent();
}

function resumeReading() { if(bookData.length) goToPage(currentIndex); }

function switchTab(tab) {
    const tabs = ['toc', 'bookmarks', 'notes'];
    tabs.forEach(t => {
        const btn = document.getElementById('tab-btn-' + t);
        const content = document.getElementById('tab-content-' + t);
        if(!btn || !content) return;
        btn.classList.toggle('on', t === tab);
        btn.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        content.classList.toggle('hidden', t !== tab);
        if (t === tab) {
            if (t === 'bookmarks') buildBookmarksTab();
            if (t === 'notes') buildNotesTab();
        }
    });
    const sc = document.querySelector('#toc-overlay .tc-scroll');
    if (sc) sc.scrollTop = 0;
}

function goToPage(index) {
    if(index<0||index>=bookData.length) return;
    currentIndex=index; const page=bookData[currentIndex];
    let htmlText=page.text;
    if(!htmlText.includes('<p>')&&!htmlText.includes('<br>')) htmlText=htmlText.replace(/\n/g,'<br><br>');
    htmlText=htmlText.replace(/\[(\d+)\]/g,'<sup class="text-brand-600 font-bold mx-0.5">[$1]</sup>');
    let finalHTML=`<h2 class="rd-title font-black">${escHtml(page.name)}</h2>`+htmlText;
    if(notes[currentIndex]) finalHTML+=`<div class="rd-note"><h3><i class="fas fa-pen-alt"></i> یادداشت شما</h3><p>${escHtml(notes[currentIndex])}</p></div>`;
    const tc=document.getElementById('text-content');
    if(tc){tc.innerHTML=finalHTML;tc.style.fontSize=fontSize+'px';convertDOMNumbers(tc);applySearchHighlight();applyHighlightsToPage();}
    document.getElementById('header-title').textContent=toFa(page.name);
    document.getElementById('chapter-title').textContent=page.season||'';
    document.getElementById('page-counter').textContent='صفحهٔ '+toFa(currentIndex+1)+' از '+toFa(bookData.length);
    const slider=document.getElementById('page-slider');
    if(slider){ slider.value=currentIndex; slider.style.setProperty('--pct', (bookData.length>1 ? currentIndex/(bookData.length-1)*100 : 0)+'%'); }
    const cc=document.getElementById('content-container'); if(cc) cc.scrollTop=0;
    _syncBookmarkIcon();
    if(currentBookId) _scheduleSavePage(currentBookId, currentIndex);
    openReader();
}
let _savePageTimer = null;
function _scheduleSavePage(bookId, idx) {
    if (_savePageTimer) clearTimeout(_savePageTimer);
    _savePageTimer = setTimeout(() => {
        try { localStorage.setItem('book_'+bookId+'_page', idx); localStorage.setItem('book_'+bookId+'_last_read', Date.now().toString()); } catch(e) {}
        _savePageTimer = null;
        if (typeof renderContinueReading === 'function') { try { renderContinueReading(); } catch(e) {} }
    }, 400);
}

function nextPage(){goToPage(currentIndex-1);}
function prevPage(){goToPage(currentIndex+1);}

function toggleReaderUI(){
    const h=document.getElementById('reader-header'),f=document.getElementById('reader-footer');
    uiVisible=!uiVisible; h.classList.toggle('slide-up-hide',!uiVisible); f.classList.toggle('slide-down-hide',!uiVisible);
}

function setupSwipe(){
    const el=document.getElementById('content-container'); if(!el) return;
    let touchStartY=0;
    el.addEventListener('touchstart',e=>{touchStartX=e.changedTouches[0].screenX;touchStartY=e.changedTouches[0].screenY;},{passive:true});
    el.addEventListener('touchend',e=>{
        touchEndX=e.changedTouches[0].screenX;
        const dx=touchStartX-touchEndX;
        const dy=Math.abs(e.changedTouches[0].screenY-touchStartY);
        if(Math.abs(dx)>70&&Math.abs(dx)>dy*1.5){
            const s=window.getSelection();if(s&&!s.isCollapsed)return;
            if(dx>0)nextPage();else prevPage();
        }
    },{passive:true});
    el.addEventListener('click',()=>{if(window.getSelection().toString().length>0)return;toggleReaderUI();document.getElementById('page-action-menu').classList.add('hidden');});
}

// ====================================================
// نشان‌ها و یادداشت‌ها
// ====================================================
function loadBookUserData(){if(!currentBookId)return;bookmarks=JSON.parse(localStorage.getItem('book_'+currentBookId+'_bookmarks')||'[]');notes=JSON.parse(localStorage.getItem('book_'+currentBookId+'_notes')||'{}');}
function saveBookUserData(){if(!currentBookId)return;localStorage.setItem('book_'+currentBookId+'_bookmarks',JSON.stringify(bookmarks));localStorage.setItem('book_'+currentBookId+'_notes',JSON.stringify(notes));}
function _syncBookmarkIcon(){const bmi=document.getElementById('menu-bookmark-icon');if(bmi)bmi.className=bookmarks.includes(currentIndex)?'fas fa-bookmark rd-on':'far fa-bookmark';}
function toggleBookmark(){const idx=bookmarks.indexOf(currentIndex);if(idx>-1){bookmarks.splice(idx,1);showToast('نشان حذف شد');}else{bookmarks.push(currentIndex);showToast('نشان‌گذاری شد');}saveBookUserData();_syncBookmarkIcon();buildBookmarksTab();document.getElementById('page-action-menu').classList.add('hidden');}

function _tabCount(id,n){const t=document.getElementById('tab-btn-'+id);if(!t)return;const base=id==='bookmarks'?'نشان‌ها':'یادداشت‌ها';t.innerHTML=base+(n?'<i class="tc-tabn">'+toFa(n)+'</i>':'');}

function buildBookmarksTab(){
    const c=document.getElementById('bookmarks-container');if(!c)return;
    const list=bookmarks.slice().sort((a,b)=>a-b).filter(idx=>bookData[idx]);
    _tabCount('bookmarks',list.length);
    if(!list.length){
        c.innerHTML='<div class="tc-empty"><span class="tc-empty-ic"><i class="far fa-bookmark"></i></span><b>هنوز نشانی اضافه نشده</b><p>هنگام مطالعه از منوی ⋮ بالای صفحه، «نشان‌گذاری» را بزنید تا اینجا نگه داشته شود.</p></div>';
        return;
    }
    c.innerHTML=list.map(idx=>{
        const p=bookData[idx];
        return`<button type="button"${act('click', 'goToPage', idx)} class="tc-item"><span class="tc-item-ic"><i class="fas fa-bookmark"></i></span><span class="tc-item-t"><b>${escHtml(toFa(p.name))}</b><small>${escHtml(toFa(p.season||''))}</small></span><i class="tc-n">صفحهٔ ${toFa(idx+1)}</i></button>`;
    }).join('');
}

function buildNotesTab() {
    const c = document.getElementById('notes-container'); if(!c) return;
    const noteKeys = Object.keys(notes).map(Number).sort((a,b) => a-b).filter(idx => bookData[idx]);
    _tabCount('notes',noteKeys.length);
    if(!noteKeys.length){
        c.innerHTML='<div class="tc-empty"><span class="tc-empty-ic"><i class="far fa-sticky-note"></i></span><b>هنوز یادداشتی اضافه نشده</b><p>هنگام مطالعه از منوی ⋮ بالای صفحه، «درج یادداشت» را بزنید یا متنی را انتخاب و ذخیره کنید.</p></div>';
        return;
    }
    c.innerHTML = noteKeys.map(idx => {
        const p = bookData[idx];
        const noteText = notes[idx].length > 90 ? notes[idx].substring(0, 90) + '...' : notes[idx];
        return `<button type="button"${act('click', 'goToPage', idx)} class="tc-item tc-note">
                    <span class="tc-item-ic"><i class="fas fa-pen-alt"></i></span>
                    <span class="tc-item-t"><b>${escHtml(toFa(p.name))}</b><small>${escHtml(toFa(noteText))}</small></span>
                    <i class="tc-n">صفحهٔ ${toFa(idx+1)}</i>
                </button>`;
    }).join('');
}

function openNoteModal(){document.getElementById('page-action-menu').classList.add('hidden');document.getElementById('note-textarea').value=notes[currentIndex]||'';const ns=document.getElementById('note-modal-sub');if(ns&&bookData[currentIndex])ns.textContent=toFa(bookData[currentIndex].name)+' · صفحهٔ '+toFa(currentIndex+1);document.getElementById('note-modal').classList.remove('hidden');document.getElementById('note-modal').classList.add('flex');}
function closeNoteModal(){document.getElementById('note-modal').classList.add('hidden');document.getElementById('note-modal').classList.remove('flex');}
function saveNote(){const v=document.getElementById('note-textarea').value.trim();if(v)notes[currentIndex]=v;else delete notes[currentIndex];saveBookUserData();closeNoteModal();goToPage(currentIndex);showToast('یادداشت ذخیره شد');}

function saveSelectionToNote() {
    const text = _getSelectedActionText();
    if (!text) { hideHighlightToolbar(); showToast('متنی انتخاب نشده'); return; }
    hideHighlightToolbar();
    _finishSelectionAction();
    const existing = notes[currentIndex] || '';
    const separator = existing ? '\n---\n' : '';
    notes[currentIndex] = existing + separator + text;
    saveBookUserData();
    showToast('متن انتخابی در یادداشت ذخیره شد');
}

// ====================================================
// جستجوی داخل کتاب
// ====================================================
// زدن روی نتیجهٔ جستجوی داخل کتاب: برو به صفحه، جستجو را ببند و اگر از فهرست جستجو شده بود متن را باز کن
// (openReader وقتی متن از قبل باز است کاری نمی‌کند؛ از فهرست، back دوباره فهرست را نشان می‌دهد)
function goToPageFromSearch(idx){goToPage(idx);closeSearch();openReader();}
// جلد کتاب نیامد: تصویر پنهان و جلد جایگزین (برادر بعدی) نمایش داده شود
function bookCoverImgErr(img){img.style.display='none';img.nextElementSibling.style.display='flex';}
// جستجوی داخل کتاب: از فهرست (کتاب‌خوان بسته) با تم برنامه، از کتاب‌خوان با تم خود کتاب‌خوان باز می‌شود (.sm-app)
function openSearch(){
    const m=document.getElementById('search-modal');
    const rd=document.getElementById('reader-overlay');
    m.classList.toggle('sm-app',!(rd&&rd.classList.contains('open')));
    m.classList.remove('hidden');m.classList.add('flex');
    document.getElementById('search-input').focus();
}
function closeSearch(){document.getElementById('search-modal').classList.add('hidden');document.getElementById('search-modal').classList.remove('flex');}
function performSearch(){
    const q=document.getElementById('search-input').value.trim().toLowerCase();if(!q)return;
    const results=bookData.filter(p=>p.name.toLowerCase().includes(q)||p.text.toLowerCase().includes(q));
    const c=document.getElementById('search-results');
    if(!results.length){c.innerHTML='<div class="rd-empty"><span class="rd-empty-ic"><i class="fas fa-search"></i></span><b>نتیجه‌ای یافت نشد</b><p>عبارت دیگری را امتحان کنید.</p></div>';return;}
    c.innerHTML='<p class="rd-res-n">'+toFa(results.length)+' صفحه پیدا شد</p>'+results.map(p=>{const s=p.text.replace(/<[^>]*>/g,'').substring(0,120);return`<button type="button"${act('click', 'goToPageFromSearch', p.index)} class="rd-res"><span class="rd-res-h"><b>${escHtml(toFa(p.name))}</b><i class="tc-n">صفحهٔ ${toFa(p.index+1)}</i></span><span class="rd-res-s">${escHtml(toFa(s))}...</span></button>`;}).join('');
}

// ====================================================
// تنظیمات خواندن
// ====================================================
function loadSettings() {
    fontSize = parseInt(localStorage.getItem('reader_fontSize') || '16');
    lineHeight = parseFloat(localStorage.getItem('reader_lineHeight') || '2.2');
    currentTheme = localStorage.getItem('reader_theme') || 'light';
    currentFont = localStorage.getItem('reader_font') || 'vazir';
    const sc = localStorage.getItem('reader_titleColor');
    if (sc) document.documentElement.style.setProperty('--title-color', sc);
    titleFont = localStorage.getItem('reader_titleFont') || 'inherit';
    titleSize = parseInt(localStorage.getItem('reader_titleSize') || String(TITLE_SIZE_DEFAULT));
    applyTitleFont(); applyTitleSize();
    const tc = localStorage.getItem('reader_textColor');
    if (tc) document.documentElement.style.setProperty('--text-color', tc);
    setTimeout(() => {
        updateTitleColorUI(sc || 'inherit');
        updateTextColorUI(tc || 'inherit');
    }, 0);
    document.documentElement.style.setProperty('--line-height', lineHeight);
    applyTheme();
    applyFont();

    const tcEl = document.getElementById('text-content');
    if (tcEl) tcEl.style.fontSize = fontSize + 'px';
    ['single-post-content', 'news-single-content', 'statements-single-content'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.fontSize = fontSize + 'px';
    });
    document.getElementById('font-size-display').textContent = toFa(fontSize) + 'px';
    document.getElementById('line-height-display').textContent = toFa(lineHeight.toFixed(1));
    applySiteSettings();
}

function applySettingsObject(s) {
    // اعمال تنظیمات اسپلش روی صفحه بارگذاری (اگر هنوز نمایش داده می‌شود)
    const ls = document.getElementById('loading-screen');
    if (ls) {
        if (s.splash_icon_url) {
            ls.style.backgroundImage = 'url("' + s.splash_icon_url + '")';
            ls.style.backgroundSize = 'cover';
            ls.style.backgroundPosition = 'center center';
            ls.style.backgroundRepeat = 'no-repeat';
            const spin = document.getElementById('loading-spinner');
            const st = document.getElementById('splash-title-el');
            const sub = document.getElementById('loading-text');
            if (spin) spin.style.display = 'none';
            if (st) st.style.display = 'none';
            if (sub) sub.style.display = 'none';
        } else {
            if (s.splash_bg_color) ls.style.background = s.splash_bg_color;
            if (s.splash_title) { const el = document.getElementById('splash-title-el'); if (el) { el.style.display = ''; el.textContent = s.splash_title; } }
            if (s.splash_subtitle) { const el = document.getElementById('loading-text'); if (el) { el.style.display = ''; el.textContent = s.splash_subtitle; } }
            if (s.splash_spinner_color) {
                const spin = document.getElementById('loading-spinner');
                if (spin) { spin.style.borderColor = s.splash_spinner_color + '33'; spin.style.borderTopColor = s.splash_spinner_color; }
            }
        }
    }
    const nameEl = document.getElementById('home-brand-name');
    const subEl = document.getElementById('home-brand-sub');
    if (nameEl && s.site_name) nameEl.textContent = s.site_name;
    if (subEl && s.site_subtitle) subEl.textContent = s.site_subtitle;
    if (s.site_name) document.title = s.site_name;
    const headerLogoUrl = s.header_logo_url || s.logo_url;
    if (headerLogoUrl) {
        const logoWrapper = document.querySelector('#home-brand .hx-logo');
        if (logoWrapper) logoWrapper.innerHTML = `<img src="${safeUrl(headerLogoUrl)}" alt="" data-error="uiHideSelf">`;
    }
    // نوار کناری دسکتاپ
    const sdName = document.getElementById('sd-brand-name');
    const sdSub = document.getElementById('sd-brand-sub');
    if (sdName && s.site_name) sdName.textContent = s.site_name;
    if (sdSub && s.site_subtitle) sdSub.textContent = s.site_subtitle;
    const sdAvatar = document.getElementById('sd-avatar');
    if (sdAvatar && headerLogoUrl) {
        sdAvatar.classList.add('has-logo');
        sdAvatar.innerHTML = `<img src="${safeUrl(headerLogoUrl)}" alt="">`;
    }
    if (s.favicon_url) {
        let link = document.querySelector("link[rel~='icon']");
        if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
        link.href = s.favicon_url;
    }
    if (s.primary_color) document.documentElement.style.setProperty('--brand-color', s.primary_color);
    if (s.home_section_gap !== undefined) document.documentElement.style.setProperty('--home-gap', s.home_section_gap + 'px');
    // «تازه‌ها» یک ماژول است؛ فاصلهٔ «سخنرانی‌ها» به آن می‌رسد (gap_images/audio/videos دیگر بخش جدا ندارند)
    const _sectionGapMap = {gap_slider:'home-slider',gap_shortcuts:'home-col-shortcuts',gap_books:'home-books-section',gap_lectures:'home-fresh-section'};
    Object.entries(_sectionGapMap).forEach(([key, id]) => {
        const val = s[key];
        if (val !== undefined) { const el = document.getElementById(id); if (el) el.style.setProperty('margin-bottom', val + 'px', 'important'); }
    });
    if (s.gap_banner !== undefined) document.documentElement.style.setProperty('--banner-gap', s.gap_banner + 'px');
    const themeBtn = document.getElementById('global-theme-btn');
    if (themeBtn) {
        if (s.dark_mode_enabled === '0') themeBtn.style.display = 'none';
        else themeBtn.style.display = '';
    }
    const sdThemeBtn = document.getElementById('sd-theme-btn');
    if (sdThemeBtn) sdThemeBtn.classList.toggle('hidden', s.dark_mode_enabled === '0');
    const liveBanner = document.getElementById('home-live-banner');
    if (liveBanner) liveBanner.style.display = s.live_active === '1' ? '' : 'none';
    const liveTitle = document.getElementById('home-live-title');
    if (liveTitle) liveTitle.textContent = (s.live_banner_title && s.live_banner_title.trim()) || 'پخش زنده';
    const liveSub = document.getElementById('home-live-subtitle');
    if (liveSub) liveSub.textContent = (s.live_banner_subtitle && s.live_banner_subtitle.trim()) || 'برای مشاهده کلیک کنید';
    if (typeof setupLiveCountdown === 'function') setupLiveCountdown(s);
    window._siteSettings = s;
}

// درخواست JSON مشترک: درخواست‌های هم‌زمان/نزدیک به هم یک پاسخ را شریک می‌شوند (فقط چند ثانیه کش)
const _sharedJsonCache = {};
function sharedJson(url, ttl = 4000) {
    const e = _sharedJsonCache[url];
    if (e && Date.now() - e.t < ttl) return e.p;
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
    _sharedJsonCache[url] = { t: Date.now(), p };
    p.catch(() => { if (_sharedJsonCache[url] && _sharedJsonCache[url].p === p) delete _sharedJsonCache[url]; });
    return p;
}

async function applySiteSettings() {
    // اعمال تنظیمات کش‌شده برای نمایش فوری
    try {
        const cachedSettings = localStorage.getItem('cached_site_settings');
        if (cachedSettings) applySettingsObject(JSON.parse(cachedSettings));
    } catch(e2) {}

    try {
        const s = await sharedJson('/api/settings');
        // کش کردن تنظیمات برای استفاده آفلاین
        try { localStorage.setItem('cached_site_settings', JSON.stringify(s)); } catch(e2) {}
        // ذخیره تنظیمات اسپلش برای اعمال فوری در بارگذاری بعدی
        const splashKeys = ['splash_bg_color','splash_title','splash_subtitle','splash_spinner_color','splash_icon_url'];
        const splashObj = {};
        splashKeys.forEach(k => { if (s[k] !== undefined) splashObj[k] = s[k]; });
        try { localStorage.setItem('_splashSettings', JSON.stringify(splashObj)); } catch(e2) {}
        applySettingsObject(s);
    } catch(e) {}
}

function openSettings() {
    // پیش‌نمایش قلم شبنم فقط با باز شدن پنل اعمال می‌شود (تا فونت بی‌دلیل دانلود نشود)
    document.querySelectorAll('#settings-modal [data-pvfont]').forEach(b => b.classList.add(b.dataset.pvfont));
    document.getElementById('settings-overlay').classList.remove('hidden');
    setTimeout(() => { document.getElementById('settings-overlay').style.opacity = '1'; }, 10);
    document.getElementById('settings-modal').style.transform = 'translateY(0)';
}

function closeSettings() {
    document.getElementById('settings-overlay').style.opacity = '0';
    document.getElementById('settings-modal').style.transform = 'translateY(100%)';
    setTimeout(() => { document.getElementById('settings-overlay').classList.add('hidden'); }, 300);
}

function setTheme(t) { currentTheme = t; localStorage.setItem('reader_theme', t); applyTheme(); }

function applyTheme() {
    // فهرست کتاب (toc-overlay) تم برنامه (روشن/تاریک سراسری) را دنبال می‌کند، نه تم خواندن
    ['reader-overlay', 'screen-lectures', 'screen-news', 'screen-statements'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('theme-light', 'theme-sepia', 'theme-dark');
        el.classList.add('theme-' + currentTheme);
    });
    // توکن‌های کتاب‌خوان و برگه‌هایش (app.css: body[data-rtheme])
    document.body.setAttribute('data-rtheme', currentTheme);
    ['light', 'sepia', 'dark'].forEach(t => {
        const b = document.getElementById('theme-btn-' + t);
        if (b) { b.classList.toggle('on', t === currentTheme); b.setAttribute('aria-pressed', t === currentTheme ? 'true' : 'false'); }
    });
}

function setFont(f) { currentFont = f; localStorage.setItem('reader_font', f); applyFont(); }

function applyFont() {
    const tc = document.getElementById('text-content');
    if (tc) { tc.classList.remove('font-vazir', 'font-shabnam', 'font-tahoma'); tc.classList.add('font-' + currentFont); }
    const wpc = document.getElementById('single-post-content');
    if (wpc) { wpc.classList.remove('font-vazir', 'font-shabnam', 'font-tahoma'); wpc.classList.add('font-' + currentFont); }
    ['news-single-content', 'statements-single-content'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('font-vazir', 'font-shabnam', 'font-tahoma'); el.classList.add('font-' + currentFont); }
    });
    ['vazir', 'shabnam', 'tahoma'].forEach(f => {
        const b = document.getElementById('font-btn-' + f);
        if (!b) return;
        b.classList.toggle('on', f === currentFont);
        b.setAttribute('aria-pressed', f === currentFont ? 'true' : 'false');
    });
}

function changeFontSize(d) {
    fontSize = Math.max(14, Math.min(32, fontSize + d * 2));
    localStorage.setItem('reader_fontSize', fontSize);
    const tc = document.getElementById('text-content');
    if (tc) tc.style.fontSize = fontSize + 'px';
    ['single-post-content', 'news-single-content', 'statements-single-content'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.fontSize = fontSize + 'px';
    });
    document.getElementById('font-size-display').textContent = toFa(fontSize) + 'px';
}

function changeLineHeight(d) {
    lineHeight = Math.max(1.0, Math.min(4.0, lineHeight + d));
    localStorage.setItem('reader_lineHeight', lineHeight);
    document.documentElement.style.setProperty('--line-height', lineHeight);
    document.getElementById('line-height-display').textContent = toFa(lineHeight.toFixed(1));
}

function updateTitleColorUI(c) {
    document.querySelectorAll('[data-title-color]').forEach(btn => {
        const on = btn.dataset.titleColor === c;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

// ── تیتر بخش‌های کتاب: فونت و اندازه ──────────────────────────────
// پیش‌فرض ۲۸px؛ قبلاً کلاس text-3xl (۳۰px) روی تیتر ثابت بود.
const TITLE_SIZE_DEFAULT = 18, TITLE_SIZE_MIN = 12, TITLE_SIZE_MAX = 48;
const TITLE_FONTS = { inherit: 'inherit', vazir: "'Vazir', sans-serif",
                      shabnam: "'Shabnam', sans-serif", tahoma: "'Tahoma', sans-serif" };

function applyTitleFont() {
    const v = TITLE_FONTS[titleFont] || 'inherit';
    document.documentElement.style.setProperty('--title-font', v);
    document.querySelectorAll('[data-title-font]').forEach(b => {
        const on = b.dataset.titleFont === titleFont;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}
function setTitleFont(f) {
    titleFont = TITLE_FONTS[f] ? f : 'inherit';
    localStorage.setItem('reader_titleFont', titleFont);
    applyTitleFont();
}
function applyTitleSize() {
    document.documentElement.style.setProperty('--title-size', titleSize + 'px');
    const d = document.getElementById('title-size-display');
    if (d) d.textContent = toFa(titleSize) + 'px';
}
function changeTitleSize(d) {
    titleSize = Math.max(TITLE_SIZE_MIN, Math.min(TITLE_SIZE_MAX, titleSize + d * 2));
    localStorage.setItem('reader_titleSize', titleSize);
    applyTitleSize();
}

function setTitleColor(c) {
    document.documentElement.style.setProperty('--title-color', c);
    localStorage.setItem('reader_titleColor', c);
    updateTitleColorUI(c);
}

function updateTextColorUI(c) {
    document.querySelectorAll('[data-text-color]').forEach(btn => {
        const on = btn.dataset.textColor === c;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

function setTextColor(c) {
    document.documentElement.style.setProperty('--text-color', c);
    localStorage.setItem('reader_textColor', c);
    updateTextColorUI(c);
}

function togglePageMenu(){document.getElementById('page-action-menu').classList.toggle('hidden');}
function copyPageText(){const p=bookData[currentIndex];if(!p)return;navigator.clipboard.writeText(p.name+'\n\n'+p.text.replace(/<[^>]*>/g,'')).then(()=>showToast('متن کپی شد'));document.getElementById('page-action-menu').classList.add('hidden');}

// ====================================================
// هایلایت کلمه جستجو (جستجوی سراسری)
// ====================================================
function _normIdxToOrigRange(origText, nf, normStart, normLen) {
    let ni = 0, origStart = 0, origEnd = origText.length, foundStart = false;
    for (let oi = 0; oi < origText.length; oi++) {
        if (ni === normStart && !foundStart) { origStart = oi; foundStart = true; }
        if (ni === normStart + normLen) { origEnd = oi; break; }
        ni += nf(origText[oi]).length;
    }
    if (!foundStart) origStart = 0;
    return [origStart, origEnd];
}

function applySearchHighlight() {
    const tc = document.getElementById('text-content');
    if (!tc || !_searchHighlightQuery) return;
    const query = _searchHighlightQuery;
    _searchHighlightQuery = null;
    const nf = (typeof _normFa === 'function') ? _normFa : (s => (s||'').toString().toLowerCase());
    const nq = nf(query);
    if (!nq || nq.length < 2) return;
    let firstMark = null, changed = true, iter = 0;
    while (changed && iter < 300) {
        changed = false; iter++;
        const walker = document.createTreeWalker(tc, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            if (node.parentElement && node.parentElement.tagName === 'MARK') continue;
            const origText = node.textContent;
            const ni = nf(origText).indexOf(nq);
            if (ni < 0) continue;
            const [os, oe] = _normIdxToOrigRange(origText, nf, ni, nq.length);
            const mark = document.createElement('mark');
            mark.style.cssText = 'background:#fde047;border-radius:3px;padding:0 2px;color:inherit;';
            mark.className = 'search-hl';
            mark.textContent = origText.slice(os, oe);
            const frag = document.createDocumentFragment();
            if (os > 0) frag.appendChild(document.createTextNode(origText.slice(0, os)));
            frag.appendChild(mark);
            if (oe < origText.length) frag.appendChild(document.createTextNode(origText.slice(oe)));
            node.parentNode.replaceChild(frag, node);
            if (!firstMark) firstMark = mark;
            changed = true; break;
        }
    }
    if (firstMark) setTimeout(() => firstMark.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
}

// ====================================================
// هایلایت متن
// ====================================================
let highlightData = {};

function getHighlightKey() { return `hl_${currentBookId}_${currentIndex}`; }
function loadHighlights() { const k = getHighlightKey(); highlightData[k] = JSON.parse(localStorage.getItem(k) || '[]'); }
function saveHighlights() { const k = getHighlightKey(); localStorage.setItem(k, JSON.stringify(highlightData[k] || [])); }

const HIGHLIGHT_CONTAINERS = ['text-content', 'single-post-content', 'news-single-content', 'statements-single-content'];

// ذخیره selection روی موبایل — فقط اگه selection فعال داریم ذخیره کن
let _savedRange = null;
function saveSelectionForMobile() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        _savedRange = sel.getRangeAt(0).cloneRange();
    }
    // اگه selection خالیه، _savedRange رو دست نزن — مقدار قبلی حفظ میشه
}
function restoreSelectionIfNeeded() {
    const sel = window.getSelection();
    if (sel && (sel.isCollapsed || sel.rangeCount === 0) && _savedRange) {
        sel.removeAllRanges();
        sel.addRange(_savedRange);
    }
}

function getHighlightContainer(node) {
    for (const id of HIGHLIGHT_CONTAINERS) {
        const el = document.getElementById(id);
        if (el && el.contains(node)) return el;
    }
    return null;
}

// ──────────────────────────────────────────────────────────
// انتخاب چندتکه‌ای (multi-piece selection)
// هر تکه‌ای که کاربر انتخاب می‌کند با <mark class="pending-sel"> نشانه‌گذاری
// می‌شود تا به‌صورت بصری باقی بماند و کاربر بتواند چند قسمت مجزا را قبل از
// اعمال هایلایت/کپی/اشتراک انتخاب کند. state از روی DOM خوانده می‌شود
// (نه یک آرایه) تا با رندر مجدد صفحه stale نشود.
// ──────────────────────────────────────────────────────────
function _pendingMarks() { return Array.from(document.querySelectorAll('mark.pending-sel')); }
function _hasPendingSelection() { return !!document.querySelector('mark.pending-sel'); }

// محدودهٔ انتخابی که نوار ابزار همین حالا برای آن باز است (انتخاب «زنده»)
let _activeRange = null;

// آیا دو محدوده با هم همپوشانی دارند (چسبیده بودن هم همپوشانی حساب می‌شود)
function _rangesIntersect(a, b) {
    try {
        return a.compareBoundaryPoints(Range.END_TO_START, b) <= 0 &&
               a.compareBoundaryPoints(Range.START_TO_END, b) >= 0;
    } catch (e) { return false; }
}

// یک محدوده را در mark موقت بپیچ؛ اگر با تکه‌های موقتِ موجود همپوشانی داشت با آن‌ها ادغام می‌شود
function _wrapRangeAsPending(range) {
    if (!range || range.collapsed) return false;
    const tc = getHighlightContainer(range.commonAncestorContainer);
    if (!tc) return false;
    const text = range.toString().trim();
    if (!text) return false;

    // تکه‌های موقتی که انتخاب جدید با آن‌ها همپوشانی دارد
    const overlapping = _pendingMarks().filter(m => {
        try { return range.intersectsNode(m); } catch (e) { return false; }
    });
    // انتخاب جدید کاملاً داخل یک تکهٔ موجود است → همان تکه با انتخاب کوچک‌تر جایگزین می‌شود
    const shrinkTarget = (overlapping.length === 1 && overlapping[0].contains(range.commonAncestorContainer))
        ? overlapping[0] : null;
    // انتخاب جدید از وسط یک تکه شروع/تمام می‌شود → مرز را تا لبهٔ آن تکه باز کن تا با هم ادغام شوند
    if (!shrinkTarget) {
        overlapping.forEach(m => {
            if (m.contains(range.startContainer)) range.setStartBefore(m);
            if (m.contains(range.endContainer)) range.setEndAfter(m);
        });
    }

    const mark = document.createElement('mark');
    mark.className = 'pending-sel';
    try {
        range.surroundContents(mark);
    } catch (e) {
        try {
            const frag = range.extractContents();
            mark.appendChild(frag);
            range.insertNode(mark);
        } catch (e2) { return false; }
    }
    // تکه‌های قدیمی که حالا داخل تکهٔ جدید افتاده‌اند باز می‌شوند تا mark تودرتو نماند
    Array.from(mark.querySelectorAll('mark.pending-sel')).forEach(_unwrapPendingMark);
    if (shrinkTarget) _unwrapPendingMark(shrinkTarget);
    return true;
}

// کشیدن دستگیره‌های انتخاب رویداد پایانی روی صفحه ندارد (دستگیره بخشی از خود
// مرورگر است). پس تا وقتی انتخاب با محدودهٔ فعلی همپوشانی دارد آن را دنبال
// می‌کنیم تا کهنه نشود؛ انتخابِ جدا از آن دست‌نخورده می‌ماند تا منجمد شود.
function _trackActiveRange() {
    if (!_activeRange) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const live = sel.getRangeAt(0);
    if (!_rangesIntersect(_activeRange, live)) return;
    _activeRange = live.cloneRange();
    _savedRange = _activeRange;
}

// پایانِ یک انتخاب. انتخاب زندهٔ مرورگر دست‌نخورده می‌ماند تا دستگیره‌های انتخاب
// باقی بمانند و کاربر بتواند مثل هر برنامهٔ دیگری آن را کم و زیاد کند. فقط وقتی
// انتخاب جدید کاملاً جدا از انتخاب قبلی باشد، قبلی در یک mark موقت «منجمد»
// می‌شود تا انتخاب چندتکه‌ای از دست نرود.
function _commitSelectionPiece() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return _hasPendingSelection();
    const live = sel.getRangeAt(0);
    if (!getHighlightContainer(live.commonAncestorContainer)) return _hasPendingSelection();

    const tb = document.getElementById('highlight-toolbar');
    const toolbarOpen = tb && !tb.classList.contains('hidden');
    if (toolbarOpen && _activeRange && !_rangesIntersect(_activeRange, live)) {
        _wrapRangeAsPending(_activeRange);
    }
    _activeRange = live.cloneRange();
    _savedRange = _activeRange;
    return true;
}

// یک mark موقت را باز کن و متن اصلی را برگردان
function _unwrapPendingMark(mark) {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    if (parent.normalize) parent.normalize();
}

// لغو همه‌ی تکه‌های موقت
function _clearPendingSelections() {
    _pendingMarks().forEach(_unwrapPendingMark);
    _activeRange = null;
}

// تکه‌های منجمدی که زیر انتخاب زنده رفته‌اند تکراری‌اند و کنار گذاشته می‌شوند
function _pendingMarksOutside(range) {
    if (!range) return _pendingMarks();
    return _pendingMarks().filter(m => {
        try { return !range.intersectsNode(m); } catch (e) { return true; }
    });
}

// متن مؤثرِ عمل: تکه‌های منجمدشده + انتخاب زندهٔ فعلی، به ترتیب ظاهر در صفحه
// متن یک محدوده با حفظ شکست خط‌ها. range.toString() و textContent تگ‌های <br> و
// مرز پاراگراف‌ها را نادیده می‌گیرند و بندهای جدا به هم می‌چسبند.
const _BLOCK_TAGS = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|TR|SECTION|ARTICLE|PRE|TABLE)$/;
function _rangeText(range) {
    let out = '';
    const walk = node => {
        // شکست خطِ خامِ داخل HTML در صفحه فاصله دیده می‌شود، نه خط جدید
        if (node.nodeType === 3) { out += node.nodeValue.replace(/[ \t]*\n[ \t]*/g, ' '); return; }
        if (node.nodeType !== 1 && node.nodeType !== 11) return;
        if (node.nodeName === 'BR') { out += '\n'; return; }
        const block = _BLOCK_TAGS.test(node.nodeName);
        // بندها (p، تیتر، نقل‌قول) مثل صفحه با یک خط خالی جدا می‌شوند؛ بقیه با یک خط
        const gap = /^(P|H[1-6]|BLOCKQUOTE)$/.test(node.nodeName) ? '\n\n' : '\n';
        const brk = () => { if (out && !out.endsWith(gap)) out = out.replace(/\n*$/, '') + gap; };
        if (block) brk();
        node.childNodes.forEach(walk);
        if (block) brk();
    };
    walk(range.cloneContents());
    return out.replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n[ \t\u00a0]+/g, '\n')
              .replace(/\n{3,}/g, '\n\n').trim();
}
function _nodeText(node) {
    const r = document.createRange();
    r.selectNodeContents(node);
    return _rangeText(r);
}

function _getSelectedActionText() {
    const sel0 = window.getSelection();
    const liveNow = (sel0 && sel0.rangeCount > 0 && !sel0.isCollapsed) ? sel0.getRangeAt(0) : null;
    const marks = _pendingMarksOutside(liveNow);
    const parts = marks.map(_nodeText).filter(Boolean);
    restoreSelectionIfNeeded();
    const sel = window.getSelection();
    const live = (sel && sel.rangeCount > 0 && !sel.isCollapsed) ? sel.getRangeAt(0) : _savedRange;
    let liveText = '';
    try { liveText = live ? _rangeText(live) : ''; } catch (e) {}
    if (liveText) {
        const after = marks.findIndex(m =>
            m.compareDocumentPosition(live.startContainer) & Node.DOCUMENT_POSITION_PRECEDING);
        parts.splice(after === -1 ? parts.length : after, 0, liveText);
    }
    return parts.join('\n\n');
}

// پاک‌سازی بعد از اتمام عمل
function _finishSelectionAction() {
    _clearPendingSelections();
    const sel = window.getSelection();
    if (sel) sel.removeAllRanges();
}

function _recordHighlight(container, text, color, id) {
    if (!container || container.id !== 'text-content' || !text) return;
    const k = getHighlightKey();
    if (!highlightData[k]) highlightData[k] = [];
    highlightData[k].push({ text, color, id });
}

function applyHighlight(color) {
    let applied = false;

    // اول انتخاب زندهٔ فعلی — تا تکه‌های منجمدی که زیرش رفته‌اند در همین هایلایت
    // جذب شوند و دوباره جداگانه هایلایت نشوند
    restoreSelectionIfNeeded();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const tc = getHighlightContainer(range.commonAncestorContainer);
        const selectedText = range.toString().trim();
        if (tc && selectedText) {
            const mark = document.createElement('mark');
            mark.style.backgroundColor = color;
            mark.style.borderRadius = '3px';
            mark.style.padding = '0 2px';
            mark.dataset.hlId = Date.now().toString();
            try {
                range.surroundContents(mark);
            } catch(e) {
                const frag = range.extractContents();
                mark.appendChild(frag);
                range.insertNode(mark);
            }
            Array.from(mark.querySelectorAll('mark.pending-sel')).forEach(_unwrapPendingMark);
            _recordHighlight(tc, selectedText, color, mark.dataset.hlId);
            applied = true;
        }
    }

    // سپس تکه‌های منجمدِ باقی‌مانده (انتخاب چندتکه‌ای)
    _pendingMarks().forEach(mark => {
        const tc = getHighlightContainer(mark);
        const selectedText = mark.textContent.trim();
        mark.className = '';
        mark.style.backgroundColor = color;
        mark.style.borderRadius = '3px';
        mark.style.padding = '0 2px';
        mark.dataset.hlId = (Date.now().toString() + Math.floor(Math.random() * 1000));
        _recordHighlight(tc, selectedText, color, mark.dataset.hlId);
        applied = true;
    });

    if (!applied) return;
    saveHighlights();
    _finishSelectionAction();
    hideHighlightToolbar();
    showToast('هایلایت اعمال شد');
}

// حذف یک هایلایت واقعی از DOM و localStorage
function _removeRealHighlight(markEl) {
    if (!markEl || markEl.tagName !== 'MARK') return;
    const hlId = markEl.dataset.hlId;
    const txt = markEl.textContent;
    const parent = markEl.parentNode;
    if (!parent) return;
    while (markEl.firstChild) parent.insertBefore(markEl.firstChild, markEl);
    parent.removeChild(markEl);
    if (parent.normalize) parent.normalize();
    const k = getHighlightKey();
    const data = JSON.parse(localStorage.getItem(k) || '[]');
    const updated = data.filter(h => h.id !== hlId && h.text !== txt);
    localStorage.setItem(k, JSON.stringify(updated));
    if (highlightData[k]) highlightData[k] = updated;
}

function removeHighlight() {
    // تکه‌های منجمدشده را لغو کن؛ اگر روی هایلایت واقعی بودند آن را هم حذف کن
    _pendingMarks().forEach(pm => {
        const real = (pm.closest && pm.closest('mark[data-hl-id]')) ||
                     (pm.querySelector && pm.querySelector('mark[data-hl-id]'));
        if (real) _removeRealHighlight(real);
        _unwrapPendingMark(pm);
    });

    // هایلایتِ زیرِ انتخاب زندهٔ فعلی
    restoreSelectionIfNeeded();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        let markEl = range.commonAncestorContainer;
        if (markEl.nodeType === Node.TEXT_NODE) markEl = markEl.parentElement;
        while (markEl && markEl.tagName !== 'MARK') markEl = markEl.parentElement;
        if (markEl && markEl.tagName === 'MARK') _removeRealHighlight(markEl);
        else Array.from(range.cloneContents().querySelectorAll('mark[data-hl-id]'))
            .forEach(m => {
                const live = document.querySelector(`mark[data-hl-id="${m.dataset.hlId}"]`);
                if (live) _removeRealHighlight(live);
            });
    }
    _finishSelectionAction();
    hideHighlightToolbar();
    showToast('هایلایت حذف شد');
}

// بازیابی هایلایت‌ها بعد از رندر صفحه
function applyHighlightsToPage() {
    const tc = document.getElementById('text-content');
    if (!tc) return;
    const k = getHighlightKey();
    const data = JSON.parse(localStorage.getItem(k) || '[]');
    if (!data.length) return;
    highlightData[k] = data;

    data.forEach(({ text, color }) => {
        if (!text || text.length < 2) return;
        _restoreHighlight(tc, text, color);
    });
}

// پیدا کردن متن در سراسر node‌ها (حتی اگه چند node رو پوشش بده)
function _restoreHighlight(tc, text, color) {
    // کل متن خام را بساز (بدون MARK‌ها)
    const nodes = [];
    const walker = document.createTreeWalker(tc, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        if (node.parentElement && node.parentElement.tagName === 'MARK') continue;
        nodes.push(node);
    }

    // متن کامل رو از همه nodeها بساز و موقعیت هر node رو ردیابی کن
    let fullText = '';
    const offsets = []; // شروع هر node در fullText
    nodes.forEach(n => { offsets.push(fullText.length); fullText += n.textContent; });

    const idx = fullText.indexOf(text);
    if (idx < 0) return;

    const endIdx = idx + text.length;

    // node شروع و پایان رو پیدا کن
    let startNode = null, startOffset = 0, endNode = null, endOffset = 0;
    for (let i = 0; i < nodes.length; i++) {
        const nStart = offsets[i];
        const nEnd = nStart + nodes[i].textContent.length;
        if (!startNode && nEnd > idx) {
            startNode = nodes[i];
            startOffset = idx - nStart;
        }
        if (nEnd >= endIdx) {
            endNode = nodes[i];
            endOffset = endIdx - nStart;
            break;
        }
    }
    if (!startNode || !endNode) return;

    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);

    const mark = document.createElement('mark');
    mark.style.backgroundColor = color;
    mark.style.borderRadius = '3px';
    mark.style.padding = '0 2px';
    mark.dataset.hlId = 'restored_' + Date.now();
    try {
        range.surroundContents(mark);
    } catch(e) {
        // اگه متن روی چند element بود از extractContents استفاده کن
        try { const frag = range.extractContents(); mark.appendChild(frag); range.insertNode(mark); } catch(e2) {}
    }
}

function copySelectedText() {
    const text = _getSelectedActionText();
    if (!text) { hideHighlightToolbar(); return; }
    hideHighlightToolbar();
    _finishSelectionAction();
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('متن کپی شد')).catch(() => {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select(); document.execCommand('copy');
            document.body.removeChild(ta); showToast('متن کپی شد');
        });
    } else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy');
        document.body.removeChild(ta); showToast('متن کپی شد');
    }
}

async function shareSelectedText() {
    const text = _getSelectedActionText();
    if (!text) { hideHighlightToolbar(); return; }
    hideHighlightToolbar();
    _finishSelectionAction();

    let title = document.title;
    const headerTitle = document.getElementById('lectures-header-title') ||
                        document.getElementById('news-header-title') ||
                        document.getElementById('statements-header-title');
    if (headerTitle && headerTitle.textContent.trim()) title = headerTitle.textContent.trim();

    const shareText = `«${text}»\n\n— ${title}`;

    if (navigator.share) {
        try { await navigator.share({ title, text: shareText }); return; }
        catch(e) { if (e.name === 'AbortError') return; }
    }

    try {
        await navigator.clipboard.writeText(shareText);
        showToast('متن کپی شد');
    } catch(e) {
        const ta = document.createElement('textarea');
        ta.value = shareText; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy');
        document.body.removeChild(ta); showToast('متن کپی شد');
    }
}

// ====================================================
// انتشار به صورت عکس (Spotify-style quote card)
// ====================================================
let _shareImageText = '';
let _shareImageSubtitle = '';
let _shareHue = 220; // مقدار پیش‌فرض: آبی تیره
let _shareStoryMode = false; // false = 1:1 square, true = 9:16 story
let _shareBgImage = null; // HTMLImageElement or null
let _shareCustomText = ''; // custom text at bottom

function getShareTitle() {
    const ids = ['book-main-title','toc-book-title','reader-book-title','lectures-header-title','news-header-title','statements-header-title'];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return document.title || 'دستغیب قبا';
}

function onShareHueChange(val) {
    _shareHue = parseInt(val);
    // به‌روزرسانی نشانگر روی طیف
    const ind = document.getElementById('share-hue-indicator');
    if (ind) {
        ind.style.left = `calc(${_shareHue}/359*100%)`;
        ind.style.background = `hsl(${_shareHue},60%,30%)`;
    }
    _renderShareCanvas();
}

function shareSelectedTextAsImage() {
    const text = _getSelectedActionText();
    if (!text) { hideHighlightToolbar(); return; }
    _shareImageText = text;
    _shareImageSubtitle = '';
    hideHighlightToolbar();
    _finishSelectionAction();

    _shareHue = 220;
    _shareStoryMode = false;
    _shareBgImage = null;
    _shareCustomText = '';

    const slider = document.getElementById('share-hue-slider');
    if (slider) slider.value = 220;
    const customInput = document.getElementById('share-custom-text');
    if (customInput) customInput.value = '';
    const bgInput = document.getElementById('share-bg-input');
    if (bgInput) bgInput.value = '';
    const clearBtn = document.getElementById('share-bg-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
    setShareSize('square');
    onShareHueChange(220);
    document.getElementById('share-image-modal').classList.remove('hidden');
}

function setShareSize(mode) {
    _shareStoryMode = (mode === 'story');
    const sqBtn = document.getElementById('share-size-square');
    const stBtn = document.getElementById('share-size-story');
    if (sqBtn && stBtn) {
        sqBtn.classList.toggle('on', !_shareStoryMode);
        stBtn.classList.toggle('on', _shareStoryMode);
    }
    _renderShareCanvas();
}

function onShareBgImagePick(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            _shareBgImage = img;
            const clearBtn = document.getElementById('share-bg-clear-btn');
            if (clearBtn) clearBtn.classList.remove('hidden');
            const bgColorSection = document.getElementById('share-bg-color-section');
            if (bgColorSection) bgColorSection.style.opacity = '0.4';
            _renderShareCanvas();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function clearShareBgImage() {
    _shareBgImage = null;
    const bgInput = document.getElementById('share-bg-input');
    if (bgInput) bgInput.value = '';
    const clearBtn = document.getElementById('share-bg-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
    const bgColorSection = document.getElementById('share-bg-color-section');
    if (bgColorSection) bgColorSection.style.opacity = '1';
    _renderShareCanvas();
}

function onShareCustomTextChange(val) {
    _shareCustomText = val.trim();
    _renderShareCanvas();
}

function _renderShareCanvas() {
    const canvas = document.getElementById('share-canvas');
    if (!canvas) return;
    const h = _shareHue;
    const W = 1080;
    const H = _shareStoryMode ? 1920 : 1080;
    canvas.width = W; canvas.height = H;

    // update canvas CSS aspect ratio
    canvas.style.aspectRatio = _shareStoryMode ? '9/16' : '1/1';

    const ctx = canvas.getContext('2d');

    if (_shareBgImage) {
        // پس‌زمینه تصویری با crop مرکزی
        const imgRatio = _shareBgImage.width / _shareBgImage.height;
        const canvasRatio = W / H;
        let sx, sy, sw, sh;
        if (imgRatio > canvasRatio) {
            sh = _shareBgImage.height;
            sw = sh * canvasRatio;
            sx = (_shareBgImage.width - sw) / 2;
            sy = 0;
        } else {
            sw = _shareBgImage.width;
            sh = sw / canvasRatio;
            sx = 0;
            sy = (_shareBgImage.height - sh) / 2;
        }
        ctx.drawImage(_shareBgImage, sx, sy, sw, sh, 0, 0, W, H);
        // لایه تاری روی عکس برای خوانایی متن
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.fillRect(0, 0, W, H);
    } else {
        // پس‌زمینه گرادیان بر اساس hue انتخابی
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0,    `hsl(${h},65%,10%)`);
        g.addColorStop(0.5,  `hsl(${(h+20)%360},60%,17%)`);
        g.addColorStop(1,    `hsl(${(h+40)%360},55%,22%)`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // دایره‌های تزئینی
    ctx.beginPath(); ctx.arc(W * 0.88, H * 0.12, W * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${h},70%,55%,0.15)`; ctx.fill();
    ctx.beginPath(); ctx.arc(W * 0.12, H * 0.88, W * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${(h+40)%360},70%,55%,0.10)`; ctx.fill();

    // گیومه تزئینی
    ctx.save();
    ctx.font = `bold ${W * 0.18}px 'Vazir', 'Tahoma', serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.textAlign = 'right'; ctx.direction = 'rtl';
    ctx.fillText('»', W - 55, H * 0.18);
    ctx.restore();

    // متن اصلی - در استوری جای بیشتری داریم
    const fontSize = _calcFontSize(ctx, _shareImageText, W);
    ctx.save();
    ctx.font = `bold ${fontSize}px 'Vazir', 'Tahoma', sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.direction = 'rtl';
    const maxW = W * 0.80;
    const lineH = fontSize * 1.7;
    const lines = _wrapText(ctx, _shareImageText, maxW);
    const totalH = lines.length * lineH;
    // در استوری متن در وسط، در مربع هم وسط
    const centerY = _shareStoryMode ? H * 0.45 : H * 0.5;
    let startY = centerY - totalH / 2 + fontSize * 0.8;
    if (startY < H * 0.18) startY = H * 0.18;
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, startY + i * lineH));
    ctx.restore();

    // خط جداکننده
    const afterY = startY + lines.length * lineH + W * 0.045;
    ctx.beginPath();
    ctx.moveTo(W * 0.38, afterY); ctx.lineTo(W * 0.62, afterY);
    ctx.strokeStyle = `hsla(${h},60%,75%,0.35)`; ctx.lineWidth = 1.5; ctx.stroke();

    // عنوان کتاب
    if (_shareImageSubtitle) {
        ctx.save();
        ctx.font = `${W * 0.03}px 'Vazir', 'Tahoma', sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.textAlign = 'center'; ctx.direction = 'rtl';
        ctx.fillText(_shareImageSubtitle, W / 2, afterY + W * 0.055);
        ctx.restore();
    }

    // متن دلخواه کاربر (پایین تصویر)
    if (_shareCustomText) {
        ctx.save();
        ctx.font = `bold ${W * 0.032}px 'Vazir', 'Tahoma', sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.textAlign = 'center'; ctx.direction = 'rtl';
        ctx.fillText(_shareCustomText, W / 2, H - W * 0.10);
        ctx.restore();
    }

    // برند پایین
    ctx.save();
    ctx.font = `bold ${W * 0.026}px 'Vazir', 'Tahoma', sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.textAlign = 'center'; ctx.direction = 'rtl';
    ctx.fillText('dastgheibqoba.info', W / 2, H - W * 0.045);
    ctx.restore();
}

function _calcFontSize(ctx, text, W) {
    // شروع از فونت بزرگ، کوچک‌تر کن تا بشه جا داد
    const maxW = W * 0.80;
    const maxLines = 12;
    for (let fs = W * 0.058; fs >= W * 0.022; fs -= 2) {
        ctx.font = `bold ${fs}px 'Vazir', 'Tahoma', sans-serif`;
        const lines = _wrapText(ctx, text, maxW);
        if (lines.length <= maxLines) return fs;
    }
    return W * 0.022;
}

function _wrapText(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
        const test = cur ? cur + ' ' + w : w;
        if (ctx.measureText(test).width > maxWidth && cur) {
            lines.push(cur); cur = w;
        } else { cur = test; }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 12);
}

function closeShareImageModal() {
    document.getElementById('share-image-modal').classList.add('hidden');
}

function downloadShareImage() {
    const canvas = document.getElementById('share-canvas');
    const a = document.createElement('a');
    a.download = 'quote-dastgheibqoba.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
}

async function shareShareImage() {
    const canvas = document.getElementById('share-canvas');
    canvas.toBlob(async (blob) => {
        if (!blob) return;
        if (navigator.share && navigator.canShare) {
            const file = new File([blob], 'quote.png', { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
                try { await navigator.share({ files: [file], title: _shareImageSubtitle || 'نقل قول' }); return; }
                catch(e) { if (e.name === 'AbortError') return; }
            }
        }
        // Fallback: باز کردن عکس در تب جدید
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.target = '_blank'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'image/png');
}

function showHighlightToolbar(x, y, isMobile = false) {
    const tb = document.getElementById('highlight-toolbar');
    if (!tb) return;
    saveSelectionForMobile();
    if (isMobile) {
        // موبایل: bottom bar ثابت پایین صفحه — تداخل با native menu نداره
        tb.style.left = '50%';
        tb.style.top = '';
        tb.style.bottom = 'calc(92px + var(--safe-bottom))';
        tb.style.transform = 'translateX(-50%)';
    } else {
        // دسکتاپ: بالای selection
        tb.style.bottom = '';
        tb.style.transform = 'translateX(-50%)';
        requestAnimationFrame(() => {
            const tbH = tb.offsetHeight || 44;
            const tbW = tb.offsetWidth || 260;
            const clampedX = Math.max(tbW / 2 + 8, Math.min(x, window.innerWidth - tbW / 2 - 8));
            tb.style.left = clampedX + 'px';
            tb.style.top = Math.max(10, y - tbH - 10) + 'px';
        });
    }
    tb.classList.remove('hidden');
}

function hideHighlightToolbar() {
    const tb = document.getElementById('highlight-toolbar');
    if (tb) tb.classList.add('hidden');
}
