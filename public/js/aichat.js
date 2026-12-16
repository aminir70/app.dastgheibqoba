// ====================================================
// دستیار هوشمند (چت‌بات RAG) — یکپارچه با حساب کاربری اپ
// سرویس Python روی همین سرور، از طریق پروکسی /chatbot
// ====================================================
const AIC_BASE = '/chatbot/api';
let _aicConvId = null;        // گفتگوی جاری
let _aicBusy = false;         // در حال دریافت پاسخ
let _aicOpened = false;
let _aicEnabled = true;       // کلید فعال/غیرفعال سراسری (از سرور)

function _aicToken() {
    return (typeof qaUser !== 'undefined' && qaUser && qaUser.token) ? qaUser.token : null;
}
function _aicHeaders(json) {
    const h = {};
    const t = _aicToken();
    if (t) h['Authorization'] = 'Bearer ' + t;
    if (json) h['Content-Type'] = 'application/json';
    return h;
}

// ---------------- باز/بسته کردن صفحه ----------------
function openAIChat() {
    if (!_aicToken()) {
        if (typeof showToast === 'function') showToast('برای استفاده از دستیار هوشمند ابتدا وارد شوید', false);
        return;
    }
    if (!_aicEnabled) {
        if (typeof showToast === 'function') showToast('دستیار هوشمند در حال حاضر غیرفعال است', false);
        return;
    }
    const s = document.getElementById('ai-chat-screen');
    if (!s) return;
    s.classList.remove('hidden'); s.classList.add('flex');
    if (!_aicOpened) {
        _aicOpened = true;
        _aicWelcome();
    }
    setTimeout(() => { const i = document.getElementById('aic-input'); if (i) i.focus(); }, 200);
}
function closeAIChat() {
    const s = document.getElementById('ai-chat-screen');
    if (s) { s.classList.add('hidden'); s.classList.remove('flex'); }
    const h = document.getElementById('aic-history');
    if (h) { h.classList.add('hidden'); h.classList.remove('flex'); }
}

function _aicWelcome() {
    const box = document.getElementById('aic-messages');
    if (!box || box.children.length) return;
    box.innerHTML = `<div class="ai-welcome">
        <span class="ai-welcome-ic"><i class="fas fa-robot"></i></span>
        <h2>دستیار هوشمند</h2>
        <p>سوال فقهی خود را بپرسید؛ پاسخ بر اساس رسالهٔ آیت‌الله دستغیب و منابع بارگذاری‌شده داده می‌شود.</p>
    </div>`;
}

// ---------------- رندر پیام‌ها ----------------
function _aicEsc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function _aicClearWelcome() {
    const box = document.getElementById('aic-messages');
    if (box && box.querySelector('.ai-welcome') && !box.querySelector('.aic-msg')) box.innerHTML = '';
}
function _aicAddUserMsg(text) {
    _aicClearWelcome();
    const box = document.getElementById('aic-messages');
    const el = document.createElement('div');
    el.className = 'aic-msg ai-msg me';
    const b = document.createElement('div');
    b.className = 'ai-bub ai-txt';
    b.textContent = text;
    el.appendChild(b);
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
}
function _aicAddBotMsg() {
    const box = document.getElementById('aic-messages');
    const wrap = document.createElement('div');
    wrap.className = 'aic-msg ai-msg ad';
    wrap.innerHTML = `<div class="ai-bub ai-txt aic-body"><span class="ai-typing" role="status" aria-label="در حال نوشتن"><i></i><i></i><i></i></span></div>`;
    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
    return wrap;
}
function _aicSetBotText(wrap, text) {
    const body = wrap.querySelector('.aic-body');
    if (body) { body.textContent = text; }
    const box = document.getElementById('aic-messages');
    if (box) box.scrollTop = box.scrollHeight;
}
// متن نهایی: ارجاع‌های «(مسأله ۱۵۸۷)» را قابل کلیک می‌کند.
// متن مدل حتماً escape می‌شود و فقط همین الگو به لینک تبدیل می‌گردد.
function _aicSetBotHtml(wrap, text) {
    const body = wrap.querySelector('.aic-body');
    if (!body) return;
    body.innerHTML = _aicEsc(text).replace(
        /\((مسأله|مساله)\s*([0-9۰-۹٠-٩]{1,5})\)/g,
        (m, kind, num) => `<button type="button"${act('click', 'aicOpenRuling', _aicToLatinDigits(num))} class="ai-cite">(${kind} ${num})</button>`
    );
    const box = document.getElementById('aic-messages');
    if (box) box.scrollTop = box.scrollHeight;
}
function _aicToLatinDigits(d) {
    return String(d)
        .replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
        .replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
}

// ---------------- نمایش متن کامل یک مسأله ----------------
async function aicOpenRuling(number) {
    const box = document.getElementById('aic-ruling');
    const title = document.getElementById('aic-ruling-title');
    const body = document.getElementById('aic-ruling-body');
    if (!box || !body) return;
    const faNum = (typeof toFa === 'function') ? toFa(String(number)) : String(number);
    if (title) title.textContent = 'مسأله ' + faNum;
    body.textContent = 'در حال بارگذاری…';
    box.classList.remove('hidden');
    try {
        const r = await fetch(`${AIC_BASE}/ruling/${encodeURIComponent(number)}`, { headers: _aicHeaders() });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { body.textContent = d.detail || 'متن این مسأله در دسترس نیست.'; return; }
        if (title && d.title) title.textContent = (typeof toFa === 'function') ? toFa(d.title.replace('مساله', 'مسأله')) : d.title;
        body.textContent = (typeof toFa === 'function') ? toFa(d.text || '') : (d.text || '');
    } catch (e) {
        body.textContent = 'خطا در دریافت متن مسأله.';
    }
}
function aicCloseRuling(ev) {
    if (ev && ev.target && ev.target.id !== 'aic-ruling') return;
    const box = document.getElementById('aic-ruling');
    if (box) box.classList.add('hidden');
}
function _aicPrettyLabel(raw) {
    const s = String(raw || '').replace('مساله', 'مسأله').trim();
    return (typeof toFa === 'function') ? toFa(s) : s;
}
// مدل گاهی منبع را به شکل «[۱۲]» می‌نویسد که برای کاربر بی‌معنی است.
// اینجا با شماره‌ی واقعی مسأله جایگزین می‌شود و اگر قابل تشخیص نبود، حذف می‌شود.
function _aicApplyCitations(text, sources) {
    if (!text) return text;
    const byIdx = {};
    (sources || []).forEach(s => {
        if (s && typeof s === 'object' && s.idx && s.label) byIdx[String(s.idx)] = _aicPrettyLabel(s.label);
    });
    const toLatin = d => String(d)
        .replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
        .replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
    // فقط فاصله‌ی چسبیده به خودِ نشانه حذف می‌شود تا متن اصلی دست‌نخورده بماند
    return text
        .replace(/[ \t]*\[\s*([0-9۰-۹٠-٩]{1,3})\s*\]/g, (m, d) => {
            const lbl = byIdx[toLatin(d)];
            return lbl ? ' (' + lbl + ')' : '';
        })
        .trim();
}

// ارجاع کوتاه زیر پاسخ: فقط شماره‌ی مسأله‌های استنادشده (بدون تکرار نام فایل)
function _aicAddSources(wrap, sources) {
    if (!sources || !sources.length) return;
    const seen = new Set();
    const labels = [];
    sources.forEach(s => {
        const raw = (s && typeof s === 'object') ? s.label : null;
        if (!raw) return;
        const pretty = _aicPrettyLabel(raw);
        if (!seen.has(pretty)) { seen.add(pretty); labels.push(pretty); }
    });
    if (!labels.length) return;
    const el = document.createElement('div');
    el.className = 'ai-src';
    el.innerHTML = '<i class="fas fa-book-open" aria-hidden="true"></i>' +
        labels.map(l => {
            const n = _aicToLatinDigits((String(l).match(/[0-9۰-۹٠-٩]{1,5}/) || [''])[0]);
            const cls = 'ai-chip';
            return n ? `<button type="button"${act('click', 'aicOpenRuling', n)} class="${cls}">${_aicEsc(l)}</button>`
                     : `<span class="${cls}">${_aicEsc(l)}</span>`;
        }).join('');
    wrap.appendChild(el);
}
function _aicError(wrap, msg) {
    if (wrap) {
        const body = wrap.querySelector('.aic-body');
        if (body) {
            body.classList.add('ai-err');
            body.innerHTML = '<i class="fas fa-exclamation-circle" aria-hidden="true"></i><span></span>';
            body.lastChild.textContent = msg;
            return;
        }
    }
    if (typeof showToast === 'function') showToast(msg, false);
}

// ---------------- ارسال سوال (استریم SSE) ----------------
// جعبهٔ ورودی: رشد خودکار تا ۱۲۰px (قبلاً oninput درون‌خطی)
function aicAutoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}
// Enter بدون Shift = ارسال (قبلاً onkeydown درون‌خطی)
function aicKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); aicSend(); }
}
async function aicSend() {
    if (_aicBusy) return;
    const input = document.getElementById('aic-input');
    const q = (input.value || '').trim();
    if (!q) return;
    if (!_aicToken()) { if (typeof showToast === 'function') showToast('ابتدا وارد شوید', false); return; }

    input.value = ''; input.style.height = 'auto';
    _aicAddUserMsg(q);
    const wrap = _aicAddBotMsg();
    _aicBusy = true;
    const btn = document.getElementById('aic-send-btn');
    if (btn) btn.disabled = true;

    try {
        const res = await fetch(AIC_BASE + '/chat', {
            method: 'POST',
            headers: _aicHeaders(true),
            body: JSON.stringify({ question: q, conversation_id: _aicConvId })
        });
        if (!res.ok) {
            let detail = 'خطا در ارتباط با دستیار';
            try { const d = await res.json(); if (d && d.detail) detail = d.detail; } catch(e) {}
            _aicError(wrap, detail);
            return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '', full = '', gotSources = false;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let idx;
            while ((idx = buf.indexOf('\n\n')) >= 0) {
                const raw = buf.slice(0, idx).trim();
                buf = buf.slice(idx + 2);
                if (!raw.startsWith('data:')) continue;
                let ev;
                try { ev = JSON.parse(raw.slice(5)); } catch(e) { continue; }
                if (ev.type === 'meta' && ev.conversation_id) _aicConvId = ev.conversation_id;
                else if (ev.type === 'delta') { full += ev.text; _aicSetBotText(wrap, full); }
                else if (ev.type === 'sources') {
                    gotSources = true;
                    full = _aicApplyCitations(full, ev.sources);
                    _aicSetBotHtml(wrap, full);
                    _aicAddSources(wrap, ev.sources);
                }
                else if (ev.type === 'error') { _aicError(wrap, ev.detail || 'خطا در پردازش پاسخ'); }
            }
        }
        if (full && !gotSources) { full = _aicApplyCitations(full, []); _aicSetBotHtml(wrap, full); }
        if (!full && !wrap.querySelector('.ai-err')) _aicSetBotText(wrap, 'پاسخی دریافت نشد.');
    } catch(e) {
        _aicError(wrap, 'ارتباط با دستیار برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
        _aicBusy = false;
        if (btn) btn.disabled = false;
    }
}

// ---------------- گفتگوی جدید ----------------
function aicNewConversation() {
    _aicConvId = null;
    const box = document.getElementById('aic-messages');
    if (box) box.innerHTML = '';
    _aicWelcome();
    const h = document.getElementById('aic-history');
    if (h) { h.classList.add('hidden'); h.classList.remove('flex'); }
}

// ---------------- تاریخچه گفتگوها ----------------
async function aicToggleHistory() {
    const panel = document.getElementById('aic-history');
    if (!panel) return;
    const isOpen = !panel.classList.contains('hidden');
    if (isOpen) { panel.classList.add('hidden'); panel.classList.remove('flex'); return; }
    panel.classList.remove('hidden'); panel.classList.add('flex');
    const list = document.getElementById('aic-history-list');
    list.innerHTML = '<div class="ai-empty">در حال بارگذاری…</div>';
    try {
        const res = await fetch(AIC_BASE + '/conversations', { headers: _aicHeaders() });
        const convs = await res.json();
        if (!Array.isArray(convs) || !convs.length) {
            list.innerHTML = '<div class="ai-empty"><i class="fas fa-comments"></i>هنوز گفتگویی ندارید</div>';
            return;
        }
        list.innerHTML = convs.map(c => `
            <div class="ai-hi${c.id === _aicConvId ? ' cur' : ''}" role="button" tabindex="0"${act('click', 'aicOpenConversation', c.id)}>
                <i class="fas fa-comment-dots ai-hi-ic" aria-hidden="true"></i>
                <span class="ai-hi-t">${_aicEsc(c.title || 'گفتگو')}</span>
                <button type="button" aria-label="حذف گفتگو"${act('click', 'aicDeleteConversation', c.id)} data-stop class="qa-ico qa-ico-del"><i class="fas fa-trash"></i></button>
            </div>`).join('');
    } catch(e) {
        list.innerHTML = '<div class="ai-empty err"><i class="fas fa-exclamation-circle"></i>خطا در بارگذاری فهرست گفتگوها</div>';
    }
}

async function aicOpenConversation(cid) {
    const panel = document.getElementById('aic-history');
    if (panel) { panel.classList.add('hidden'); panel.classList.remove('flex'); }
    const box = document.getElementById('aic-messages');
    box.innerHTML = '<div class="ai-empty">در حال بارگذاری…</div>';
    try {
        const res = await fetch(`${AIC_BASE}/conversations/${cid}/messages`, { headers: _aicHeaders() });
        const msgs = await res.json();
        _aicConvId = cid;
        box.innerHTML = '';
        (msgs || []).forEach(m => {
            if (m.role === 'user') _aicAddUserMsg(m.content);
            else {
                const w = _aicAddBotMsg();
                _aicSetBotHtml(w, _aicApplyCitations(m.content, m.sources));
                if (m.sources) _aicAddSources(w, m.sources);
            }
        });
        box.scrollTop = box.scrollHeight;
    } catch(e) {
        box.innerHTML = '<div class="ai-empty err"><i class="fas fa-exclamation-circle"></i>خطا در بارگذاری گفتگو</div>';
    }
}

async function aicDeleteConversation(cid) {
    if (!confirm('این گفتگو حذف شود؟')) return;
    try {
        await fetch(`${AIC_BASE}/conversations/${cid}`, { method: 'DELETE', headers: _aicHeaders() });
        if (_aicConvId === cid) aicNewConversation();
        aicToggleHistory(); // بستن
        aicToggleHistory(); // باز و رفرش
    } catch(e) {}
}

// نمایش/مخفی‌سازی بنر دستیار بر اساس وضعیت ورود (از updateQAUserUI صدا زده می‌شود)
async function aicUpdateBanner() {
    const b = document.getElementById('qa-ai-banner');
    if (!b) return;
    if (!_aicToken()) { b.classList.add('hidden'); return; }
    // آیا مدیر دستیار را غیرفعال کرده؟
    try {
        const r = await fetch(AIC_BASE + '/config');
        if (r.ok) { const d = await r.json(); _aicEnabled = (d && d.enabled !== false); }
    } catch (e) {}
    b.classList.toggle('hidden', !_aicEnabled);
}
