import json
import logging
import math
import operator
import re
from functools import reduce

from sqlalchemy import case, desc, func, or_
from sqlalchemy.orm import Session

from .defaults import CORE_RULES
from .models import Chunk, Document
from .openai_client import chat as chat_once, embed_texts
from .settings_store import get_setting
from .text_norm import normalize_fa

log = logging.getLogger("rag")

NOT_FOUND = "در منابع موجود پاسخی برای این سؤال پیدا نشد."

# The model often paraphrases the refusal ("در رساله ... پاسخی داده نشده است")،
# so an exact string test wrongly counted it as an answer and showed sources.
_NOT_FOUND_RE = re.compile(
    r"(پاسخ|جواب|مطلب|حکم)\w*[^.\n]{0,60}?"
    r"(پیدا نشد|یافت نشد|داده نشده|ذکر نشده|وجود ندارد|موجود نیست|نیامده)"
)


def looks_not_found(text: str) -> bool:
    """True when the answer is a refusal rather than a real answer. Length-gated
    so a long answer that merely discusses a missing case is not misread."""
    t = normalize_fa(text or "").strip()
    if not t:
        return False
    if normalize_fa(NOT_FOUND) in t:
        return True
    return len(t) < 400 and bool(_NOT_FOUND_RE.search(t))

# normalize Persian/Arabic digits to Latin so "۱۳" and "13" match
_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_STOP = {"بگو", "چیه", "این", "اون", "که", "از", "به", "با", "را", "رو",
         "یه", "هست", "کن", "بده", "درباره", "مورد", "چی", "میشه", "بگید",
         # conversational filler and the author's name: the whole corpus is his
         # رساله, so they only add noise ("دستغیب" is rare in the text and its
         # high IDF used to pull an unrelated chunk to the top)
         "اقا", "اقای", "ایت", "ایتالله", "الله", "دستغیب",
         "گفتن", "گفته", "گفتند", "میگن", "میگه", "فرمودن", "فرمودند",
         "سلام", "خسته", "نباشید", "ممنون", "لطفا", "سوال", "میخواستم", "بپرسم",
         "ایا", "اگه", "اگر", "یا", "و", "هم", "چطور", "چجوری", "چگونه"}

# structural markers inside the text, e.g. "مسأله ۱۷", "ماده 5", "بند ۳"
_LABEL_RE = re.compile(
    r"(مسأله|مسئله|مساله|مسله|ماده|بند|اصل|فصل|سؤال|سوال)\s*[:\-ـ]?\s*([0-9۰-۹٠-٩]{1,4})"
)


def extract_labels(text: str):
    """Find structural references like 'مسأله ۱۷' inside a chunk."""
    out, seen = [], set()
    for m in _LABEL_RE.finditer(text):
        label = f"{m.group(1)} {_norm_digits(m.group(2))}"
        if label not in seen:
            seen.add(label)
            out.append(label)
    return out


def _norm_digits(s: str) -> str:
    return s.translate(_DIGITS)


def vector_search(db: Session, queries, top_k: int):
    """Semantic search for one or more phrasings of the question (embedded in
    one API call). Returns (list_of_rows_per_query, embedding_tokens) where each
    row is (Chunk, filename, cosine_distance)."""
    if isinstance(queries, str):
        queries = [queries]
    emb_model = get_setting(db, "embedding_model", "text-embedding-3-large")
    emb_dims = int(get_setting(db, "embedding_dims", 1536))
    vectors, emb_tokens = embed_texts(list(queries), emb_model, emb_dims)
    results = []
    for qvec in vectors:
        results.append(
            db.query(
                Chunk,
                Document.filename,
                Chunk.embedding.cosine_distance(qvec).label("distance"),
            )
            .join(Document, Document.id == Chunk.document_id)
            .filter(Document.status == "ready")
            .order_by("distance")
            .limit(top_k)
            .all()
        )
    return results, emb_tokens


# ---------- query rewriting ----------
# Users ask colloquially ("میشه پشت زن نماز جماعت بخونیم؟") while the رساله
# uses formal terms ("امامت زن", "اقتدا"). Neither the embedding nor the keyword
# search bridged that gap, so the ruling was never retrieved and the model
# honestly said "not found" — until the user pasted the ruling text itself.
# A small LLM call turns the question into the book's own vocabulary first.
REWRITE_PROMPT = (
    "تو دستیار جستجو در «رساله توضیح‌المسائل» هستی. وظیفه‌ات فقط ساختن عبارت جستجوست، نه پاسخ دادن.\n"
    "سؤال کاربر (که ممکن است محاوره‌ای یا ادامه‌ی گفتگوی قبلی باشد) را بخوان و فقط یک JSON برگردان:\n"
    '{"query": "...", "keywords": ["...", "..."]}\n'
    "- query: همان سؤال، کامل و مستقل (اگر ادامه‌ی گفتگوست با توجه به پیام‌های قبلی کاملش کن)، "
    "به فارسی رسمی و با اصطلاحات فقهی که در رساله به کار می‌رود.\n"
    "- keywords: ۳ تا ۸ اصطلاح یا عبارت کوتاه (یک تا سه کلمه) که به احتمال زیاد عیناً در متن رساله آمده است؛ "
    "مترادف‌های رسمیِ تعبیرهای محاوره‌ای را هم بیاور. مثال: «پشت زن نماز بخونیم» → "
    '["امامت زن", "امام جماعت", "اقتدا", "زن", "ماموم"]؛ «نماز رو جا انداختم» → ["قضا", "نماز قضا"].\n'
    "- در سؤال ارث، وارثان را با نسبتشان به خودِ میت بیان کن، نه با یکدیگر: «ما سه برادر و یک خواهریم و از "
    "پدرمان ارث می‌بریم» → query: «تقسیم ارث میت بین فرزندان: سه پسر و یک دختر»، keywords: "
    '["پسر و دختر", "اولاد", "ارث اولاد", "دو برابر دختر", "طبقه اول"].\n'
    "- در سؤالِ فراموش شدن، کم یا زیاد شدنِ جزئی از نماز، نام رسمیِ همان جزء و «رکن» را هم بیاور: «رفتم رکوع "
    "فهمیدم فقط حمد خوندم» → query: «فراموش کردن سوره در نماز و فهمیدن آن بعد از رسیدن به رکوع»، "
    'keywords: ["حمد و سوره", "فراموش کند", "رکوع بفهمد", "رکن نیست", "قرائت"].\n'
    "- نام آیت‌الله دستغیب، احوال‌پرسی و کلمه‌های محاوره‌ای را در keywords نیاور.\n"
    "- اگر پیام فقط احوال‌پرسی یا تشکر است: {\"query\": \"\", \"keywords\": []}\n"
    "فقط JSON بنویس، بدون هیچ توضیح دیگری."
)


def _parse_rewrite(text: str):
    """(query, keywords) from the model's JSON reply; tolerant of code fences
    and stray text. Returns (None, []) when it can't be read; an empty query
    ("") means the model judged the message to be small talk, not a question."""
    m = re.search(r"\{[\s\S]*\}", text or "")
    if not m:
        return None, []
    try:
        data = json.loads(m.group(0))
    except Exception:
        return None, []
    q = data.get("query") if isinstance(data, dict) else None
    q = q.strip() if isinstance(q, str) else None
    kws = []
    for k in (data.get("keywords") or []) if isinstance(data, dict) else []:
        if isinstance(k, str):
            k = normalize_fa(k).strip()
            if 2 <= len(k) <= 40 and k not in kws and k not in _STOP:
                kws.append(k)
    return q, kws[:8]


def rewrite_query(db: Session, question: str, history=None):
    """Formal search phrasing + keywords for a question.

    Returns (query or None, keywords, prompt_tokens, completion_tokens).
    Any failure returns (None, [], 0, 0) so retrieval falls back to the plain
    question — rewriting must never make the bot worse than before."""
    if not bool(get_setting(db, "query_rewrite_enabled", True)):
        return None, [], 0, 0
    model = get_setting(db, "rewrite_model", "") or get_setting(db, "answer_model", "gpt-4o-mini")
    msgs = [{"role": "system", "content": REWRITE_PROMPT}]
    for h in (history or [])[-4:]:
        role = getattr(h, "role", None) or (h.get("role") if isinstance(h, dict) else None)
        content = getattr(h, "content", None) or (h.get("content") if isinstance(h, dict) else None)
        if role in ("user", "assistant") and content:
            msgs.append({"role": role, "content": content[:1500]})
    msgs.append({"role": "user", "content": question})
    try:
        text, p_tok, c_tok = chat_once(model, msgs, 0)
    except Exception:
        log.exception("query rewrite failed; using the original question")
        return None, [], 0, 0
    q, kws = _parse_rewrite(text)
    return q, kws, p_tok, c_tok


# small numbers digit->word: users type "نماز ۳ رکعتی" while the source text
# writes "نماز سه رکعتی" — expand digits so both keyword and vector search match
_NUM_WORDS = {
    "1": "یک", "2": "دو", "3": "سه", "4": "چهار", "5": "پنج", "6": "شش",
    "7": "هفت", "8": "هشت", "9": "نه", "10": "ده", "11": "یازده", "12": "دوازده",
}

# an explicit reference the user asks for directly: "مساله 7", "ماده 12"
_REF_RE = re.compile(r"(مساله|ماده)\s*[:\-ـ]?\s*([0-9]{1,5})")


def _number_word_terms(q_norm: str):
    """Persian word forms for standalone small numbers in the query."""
    out = []
    for m in re.finditer(r"(?<![0-9])([0-9]{1,2})(?![0-9])", q_norm):
        w = _NUM_WORDS.get(m.group(1))
        if w and w not in out:
            out.append(w)
    return out


# DB-side mirror of text_norm.normalize_fa, so already-indexed documents match
# Persian-typed queries without needing a re-ingest.
#   digits -> Latin, Arabic letter variants -> Persian, invisible marks -> space,
#   harakat -> removed (translate drops chars with no counterpart in `to`).
_TR_FROM = ("۰۱۲۳۴۵۶۷۸۹" "٠١٢٣٤٥٦٧٨٩" "كيىةأإآٱؤئ" "​‌‍‎‏﻿"
            "ًٌٍَُِّْٰـ")
_TR_TO = ("0123456789" "0123456789" "کییهااااوی" "      ")


def _norm_content_expr():
    """SQL expression: chunk content normalized the same way as queries, so
    Arabic-script source text matches Persian-typed terms."""
    return func.translate(Chunk.content, _TR_FROM, _TR_TO)


def reference_search(db: Session, q_norm: str, limit: int = 3):
    """Direct lookup when the user names a ruling explicitly ('مساله 7'):
    fetch the chunk(s) that contain that exact heading. These hits are
    authoritative and are placed at the very top of the context."""
    hits, seen = [], set()
    norm_content = _norm_content_expr()
    for m in _REF_RE.finditer(q_norm):
        kind, num = m.group(1), m.group(2)
        pattern = r"\m" + kind + r"\s*[:\-ـ]?\s*" + num + r"\M"
        rows = (
            db.query(Chunk, Document.filename)
            .join(Document, Document.id == Chunk.document_id)
            .filter(Document.status == "ready")
            .filter(norm_content.op("~")(pattern))
            .order_by(Chunk.id.asc())
            .limit(limit)
            .all()
        )
        for c, f in rows:
            if c.id not in seen:
                seen.add(c.id)
                hits.append((c, f))
    return hits


def find_ruling(db: Session, number: int):
    """The chunk that *starts* a given ruling ('مساله 1587 ...'), for showing
    its full text when a citation is opened."""
    norm_content = _norm_content_expr()
    pattern = r"^مساله\s*" + str(int(number)) + r"\M"
    return (
        db.query(Chunk)
        .join(Document, Document.id == Chunk.document_id)
        .filter(Document.status == "ready")
        .filter(norm_content.op("~")(pattern))
        .order_by(Chunk.id.asc())
        .first()
    )


# Many rulings are conditional on a technical term they do not define: "اگر رکنی
# را فراموش کند ... نماز باطل است". Given only that ruling, the model guessed that
# the surah is a رکن and told a user their valid prayer was void. Whenever such a
# ruling (or the question) speaks of the رکن of prayer, the ruling that LISTS
# them (and the one for parts that are not رکن) must be in the context too.
_RUKN_RE = re.compile(r"(?<![^\W_])(?:رکن|ارکان)")


def _needs_rukn_rulings(asked: str, top_rulings) -> bool:
    """`asked` = the question with its formal phrasing and keywords. A ruling that
    merely mentions a رکن in passing must not trigger this for unrelated topics
    (حج also has ارکان), so for rulings a validity verdict is required too."""
    asked = normalize_fa(asked or "")
    if _RUKN_RE.search(asked) and not re.search(r"حج|عمره|طواف", asked):
        return True
    if "نماز" not in asked:
        return False
    return any("نماز" in t and "باطل" in t and _RUKN_RE.search(t)
               for t in map(normalize_fa, top_rulings))


def rukn_rulings(db: Session):
    """[(Chunk, filename)]: the ruling that lists the رکن of prayer, and the one
    for forgetting a part that is NOT a رکن (the counterpart of "اگر رکنی را
    فراموش کند"). Either may be missing if the documents don't contain it."""
    norm_content = _norm_content_expr()

    def first(parts, *order):
        return (
            db.query(Chunk, Document.filename)
            .join(Document, Document.id == Chunk.document_id)
            .filter(Document.status == "ready")
            .filter(*[norm_content.contains(p) for p in parts])
            .order_by(*order, func.length(Chunk.content), Chunk.id.asc())
            .first()
        )

    counted = norm_content.op("~")(r"(رکن|ارکان)[^\n]{0,60}(پنج|5)\s*(چیز|تا|رکن|مورد)")
    rows = [
        first(("نماز", "رکن", "نیت", "تکبیره", "قیام", "رکوع", "سجده"),
              case((counted, 0), else_=1)),
        first(("نماز", "رکن نیست فراموش کند", "صحیح است")),
    ]
    return [(r[0], r[1]) for r in rows if r]


def is_smalltalk(question: str, rw_query, rw_keywords) -> bool:
    """A message with nothing to search for ("ا"، "سلام"): the rewriter found no
    question in it AND it has no search term of its own. Searching anyway always
    returns *some* ruling, which was then shown as the source of a greeting."""
    return rw_query == "" and not rw_keywords and not _query_terms(normalize_fa(question))


def _query_terms(q_norm: str, limit: int = 8):
    """Distinctive search terms from a question.

    Deduplicated and longest-first: a repeated common word ("کسی") used to eat
    the budget and push out the words that actually identify the ruling
    ("اقتدا", "نشسته"). Longer Persian words are the more specific ones."""
    raw = re.findall(r"[0-9]{1,6}|[^\W\d_]{2,}", q_norm, flags=re.UNICODE)
    seen, terms = set(), []
    for t in raw:
        if t in _STOP or t in seen:
            continue
        seen.add(t)
        terms.append(t)
    for w in _number_word_terms(q_norm):
        if w not in seen:
            seen.add(w)
            terms.append(w)
    terms.sort(key=lambda t: (-len(t), t))
    return terms[:limit]


def _ready_chunks(db: Session):
    return (db.query(Chunk.id)
            .join(Document, Document.id == Chunk.document_id)
            .filter(Document.status == "ready"))


def _term_weights(db: Session, terms, conds):
    """IDF weights: a rare word ('محتضر') must outweigh a common one ('سر'),
    otherwise frequent words decide the ranking. One extra aggregate query."""
    total = _ready_chunks(db).count() or 1
    cols = [func.sum(case((c, 1), else_=0)) for c in conds]
    row = (db.query(*cols)
           .select_from(Chunk)
           .join(Document, Document.id == Chunk.document_id)
           .filter(Document.status == "ready")
           .one())
    weights = []
    for i, _t in enumerate(terms):
        df = int(row[i] or 0)
        weights.append(math.log((total + 1) / (df + 1)) + 0.1)
    return weights


def keyword_search(db: Session, query: str, limit: int = 6, extra_terms=None):
    """Literal keyword lookup, ranked by the IDF-weighted set of query terms a
    chunk contains. Previously each term independently returned its first two
    chunks by id, so a common word ("نماز") returned the earliest rulings in the
    book while the chunk matching several distinctive terms was never surfaced.

    `extra_terms` are the rewrite's formal keywords; multi-word ones ("امامت زن")
    match as a phrase, and being rarer they get a high IDF weight."""
    terms = []
    for t in (extra_terms or []):
        t = re.sub(r"\s+", " ", normalize_fa(t)).strip()
        # only letters/digits/spaces go into the regex
        if t and re.fullmatch(r"[^\W_]+(?: [^\W_]+){0,2}", t) and t not in terms:
            terms.append(t)
    for t in _query_terms(normalize_fa(query)):
        if t not in terms:
            terms.append(t)
    terms = terms[:12]
    if not terms:
        return []
    norm_content = _norm_content_expr()
    conds = [norm_content.op("~")(r"\m" + t.replace(" ", r"\s+") + r"\M") for t in terms]
    try:
        weights = _term_weights(db, terms, conds)
    except Exception:                     # never let ranking break retrieval
        log.exception("term weighting failed; falling back to flat scoring")
        weights = [1.0] * len(terms)
    score = reduce(operator.add,
                   [case((c, w), else_=0.0) for c, w in zip(conds, weights)])
    rows = (
        db.query(Chunk, Document.filename, score.label("hits"))
        .join(Document, Document.id == Chunk.document_id)
        .filter(Document.status == "ready")
        .filter(or_(*conds))
        .order_by(desc("hits"), Chunk.id.asc())
        .limit(limit)
        .all()
    )
    return [(c, f) for c, f, _hits in rows]


def _neighbors(db: Session, chunk, radius: int):
    """Return the `radius` chunks immediately before and after `chunk` within
    the same document (ordered by id, which follows document order)."""
    prev = (
        db.query(Chunk)
        .filter(Chunk.document_id == chunk.document_id, Chunk.id < chunk.id)
        .order_by(Chunk.id.desc()).limit(radius).all()
    )
    nxt = (
        db.query(Chunk)
        .filter(Chunk.document_id == chunk.document_id, Chunk.id > chunk.id)
        .order_by(Chunk.id.asc()).limit(radius).all()
    )
    return prev + nxt


def _rrf(lists, k: int = 60):
    """Reciprocal-rank fusion of several ranked lists of (Chunk, filename):
    a chunk ranked well by more than one method rises to the top, and no single
    method's raw scores have to be compared with another's."""
    score, item = {}, {}
    for lst in lists:
        for rank, (c, f) in enumerate(lst):
            score[c.id] = score.get(c.id, 0.0) + 1.0 / (k + rank + 1)
            item.setdefault(c.id, (c, f))
    return [item[cid] for cid in sorted(score, key=lambda i: -score[i])]


def retrieve(db: Session, query: str, rewrite=None):
    """Hybrid retrieval + neighbor expansion. Returns (chunks, embedding_tokens)
    where chunks is a list of (Chunk, filename), sorted in document order so
    content spanning several chunks reads coherently. Empty list = nothing
    relevant found.

    `rewrite` = (formal_query, keywords) from rewrite_query(); both are searched
    alongside the original wording and merged by rank fusion."""
    top_k = int(get_setting(db, "top_k", 10))
    max_distance = float(get_setting(db, "max_distance", 0.85))
    max_chunks = int(get_setting(db, "max_context_chunks", 16))
    radius = int(get_setting(db, "neighbor_radius", 1))

    # canonicalize the query (Arabic->Persian letters, strip harakat, digits)
    query = normalize_fa(query)

    # append word forms of digits so "نماز 3 رکعتی" also matches "سه رکعتی"
    num_words = _number_word_terms(query)
    emb_query = query + (" " + " ".join(num_words) if num_words else "")

    rw_query, rw_keywords = (rewrite or (None, []))
    rw_query = normalize_fa(rw_query) if rw_query else None
    queries = [emb_query] + ([rw_query] if rw_query and rw_query != query else [])

    vec_lists, emb_tokens = vector_search(db, queries, top_k)
    best = min((rows[0][2] for rows in vec_lists if rows), default=None)
    ref_hits = reference_search(db, query)   # explicit "مساله N" lookups
    kw_hits = keyword_search(db, query, limit=8, extra_terms=rw_keywords)

    is_relevant = bool(ref_hits) or bool(kw_hits) or \
        (best is not None and best <= max_distance)
    if not is_relevant:
        return [], [], emb_tokens

    # primary chunks: explicit references first (authoritative); then the best
    # 3 of EACH method (keyword, original phrasing, formal phrasing) so a ruling
    # only one method found — e.g. the exact phrase «امامت زن» — is never cut
    # by the context cap; then everything else by reciprocal-rank fusion.
    # (Before, keyword hits were appended after all 10 vector results, so with
    # a 12-chunk cap only the first two keyword hits ever reached the model.)
    lists = [kw_hits] + [[(c, f) for c, f, _d in rows] for rows in vec_lists]
    guaranteed = [lst[i] for i in range(3) for lst in lists if i < len(lst)]
    primary, seen = [], set()
    for c, f in list(ref_hits) + guaranteed + _rrf(lists):
        if c.id not in seen:
            seen.add(c.id)
            primary.append((c, f))

    primary_ids = [c.id for c, _ in primary]   # relevance order

    # keep primary chunks (up to cap), then fill with neighbors so that
    # content split across chunk boundaries (lists, multi-part answers) stays whole
    chosen = {}
    asked = " ".join([query, rw_query or "", *(rw_keywords or [])])
    if _needs_rukn_rulings(asked, [c.content for c, _f in primary[:6]]):
        for c, f in rukn_rulings(db):
            chosen[c.id] = (c, f)
        max_chunks += len(chosen)                     # extra, not instead of a hit
    for c, f in primary:
        if len(chosen) >= max_chunks:
            break
        chosen[c.id] = (c, f)
    if radius > 0:
        for c, f in primary:
            for n in _neighbors(db, c, radius):
                if len(chosen) >= max_chunks:
                    break
                chosen.setdefault(n.id, (n, f))

    # sort by document then id so multi-chunk answers read in order
    final = sorted(chosen.values(), key=lambda t: (t[0].document_id, t[0].id))
    return final, primary_ids, emb_tokens


_OWN_LABEL_RE = re.compile(r"^\s*(مساله|ماده)\s*([0-9]{1,5})")


def own_label(content: str):
    """The ruling number a chunk *starts* with, or None.

    Deliberately strict. The previous version fell back to the nearest earlier
    ruling when a chunk had no number of its own, which mis-attributed every
    unnumbered section intro ("شرط اول: آنکه سفر او کمتر از هشت فرسخ نباشد")
    to the preceding ruling — the answer was right but the citation was wrong.
    A cross-reference inside the body is ignored too, since only the opening
    number identifies the chunk."""
    m = _OWN_LABEL_RE.match(normalize_fa(content or ""))
    return f"{m.group(1)} {m.group(2)}" if m else None


def format_sources(db: Session, chunks, primary_ids=None):
    """Return (context_string, entries). Context keeps one numbered entry per
    chunk; `entries` mirrors it one-to-one so a "[N]" citation in the answer can
    be resolved back to the ruling it came from. Each entry carries the
    structural label (e.g. 'مسأله ۱۷') taken from the chunk itself or the
    nearest preceding chunk, plus whether it was a primary (matched) chunk."""
    if primary_ids is None:
        primary_ids = [c.id for c, _ in chunks]
    rank = {cid: i for i, cid in enumerate(primary_ids)}
    context_parts, entries = [], []
    for idx, (chunk, fname) in enumerate(chunks, start=1):
        loc = f" (صفحه {chunk.page})" if chunk.page else ""
        note = "" if own_label(chunk.content) else "  (این بخش شماره‌ی مسأله ندارد)"
        context_parts.append(f"[{idx}] منبع: {fname}{loc}{note}\n{chunk.content}")
        label = own_label(chunk.content)
        entries.append({
            "idx": idx,
            "filename": fname,
            "page": chunk.page,
            "label": label,
            "primary": chunk.id in rank,
            "rank": rank.get(chunk.id, 10**6),
        })
    return "\n\n---\n\n".join(context_parts), entries


# citations the answer itself makes: "مسأله ۱۱۶۸" or a context marker "[۱۲]"
_CITED_RE = re.compile(r"(?:مساله|ماده)\s*([0-9]{1,5})")
_BRACKET_RE = re.compile(r"\[\s*([0-9]{1,3})\s*\]")


def select_cited_sources(answer: str, entries, limit: int = 4):
    """Pick the rulings to show under an answer.

    Listing every retrieved chunk produced a long, repetitive strip of the same
    filename, and simply taking the first few was wrong: `entries` follows
    DOCUMENT order, so the earliest rulings in the book were shown even when the
    answer came from a much later chapter.

    Resolution order:
      1. rulings the answer names inline ("بر اساس مسأله ۱۱۶۸")،
      2. context markers the model emits ("[۱۲]") mapped back to that entry,
      3. otherwise the best-matching chunks by RELEVANCE rank (not book order).
    Entries without a label are dropped — a bare filename is noise, not a
    reference."""
    if not entries:
        return []
    ans = normalize_fa(answer or "")

    def label_num(e):
        m = re.search(r"[0-9]{1,5}", normalize_fa(e.get("label") or ""))
        return m.group(0) if m else None

    by_num, by_idx = {}, {}
    for e in entries:
        if not e.get("label"):
            continue
        by_idx[e.get("idx")] = e
        n = label_num(e)
        if n:
            by_num.setdefault(n, e)

    out, seen = [], set()

    def add(e):
        lbl = e.get("label")
        if lbl and lbl not in seen:
            seen.add(lbl)
            out.append(e)

    for m in _CITED_RE.finditer(ans):                 # 1) named rulings
        if m.group(1) in by_num:
            add(by_num[m.group(1)])
    if not out:
        for m in _BRACKET_RE.finditer(ans):           # 2) "[N]" markers
            e = by_idx.get(int(m.group(1)))
            if e:
                add(e)
    if not out:                                       # 3) most relevant
        for e in sorted((x for x in entries if x.get("label") and x.get("primary")),
                        key=lambda x: x.get("rank", 10**6))[:2]:
            add(e)
    return out[:limit]


def build_messages(db: Session, history, context: str, question: str):
    """system prompt + recent history + current question with its context."""
    system_prompt = get_setting(db, "system_prompt", "")
    # CORE_RULES are appended in code because the prompt is editable: an admin's
    # customised copy never receives fixes made to the shipped default.
    messages = [{"role": "system", "content": f"{system_prompt.rstrip()}\n\n{CORE_RULES}"}]
    for h in history:
        messages.append({"role": h.role, "content": h.content})
    messages.append({
        "role": "user",
        "content": f"منابع:\n{context}\n\n----\nسؤال کاربر: {question}",
    })
    return messages
