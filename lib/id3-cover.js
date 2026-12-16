'use strict';
// جلد داخل فایل MP3 (برچسب ID3v2: فریم APIC در v2.3/v2.4 و PIC در v2.2).
// parseHeader(buf10) → {version, flags, size} یا null؛ extractCover(buf) → {mime, data} یا null.

const MAX_TAG = 4 * 1024 * 1024;

function _synchsafe(b, o) { return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f); }

// ده بایت نخست: «ID3» + نسخه + پرچم‌ها + اندازهٔ synchsafe (بدون ده بایت سرایند)
function parseHeader(buf) {
    if (!buf || buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return null;
    const version = buf[3];
    if (version < 2 || version > 4 || buf[4] === 0xff) return null;
    if ((buf[6] | buf[7] | buf[8] | buf[9]) & 0x80) return null;
    return { version, flags: buf[5], size: _synchsafe(buf, 6) };
}

function _sniff(d) {
    if (d.length > 3 && d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg';
    if (d.length > 8 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return 'image/png';
    if (d.length > 12 && d.toString('latin1', 0, 4) === 'RIFF' && d.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return '';
}

// بایت‌های 0xFF 0x00 → 0xFF (ناهمگام‌سازی)
function _unsync(b) {
    const out = Buffer.allocUnsafe(b.length); let n = 0;
    for (let i = 0; i < b.length; i++) { out[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0x00) i++; }
    return out.subarray(0, n);
}

// پایان رشتهٔ متنی (۱ بایت صفر برای latin1/utf8، دو بایت برای utf16)
function _termEnd(b, from, enc) {
    if (enc === 1 || enc === 2) { for (let i = from; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i + 2; return -1; }
    const i = b.indexOf(0, from);
    return i < 0 ? -1 : i + 1;
}

function _picture(body, v22) {
    if (body.length < 6) return null;
    const enc = body[0];
    let p = 1, mime;
    if (v22) {
        const f = body.toString('latin1', 1, 4).toUpperCase();
        mime = f === 'PNG' ? 'image/png' : (f === 'JPG' ? 'image/jpeg' : '');
        p = 4;
    } else {
        const e = body.indexOf(0, 1);
        if (e < 0) return null;
        mime = body.toString('latin1', 1, e).toLowerCase();
        p = e + 1;
    }
    const type = body[p++];
    const te = _termEnd(body, p, enc);       // توضیحات
    if (te < 0) return null;
    const data = body.subarray(te);
    if (!data.length) return null;
    return { type, data, mime };
}

function extractCover(buf) {
    const h = parseHeader(buf);
    if (!h) return null;
    const end = Math.min(buf.length, 10 + h.size);
    let tag = buf.subarray(10, end);
    const v = h.version;
    if (h.flags & 0x80 && v < 4) tag = _unsync(tag);       // ناهمگام‌سازی کل برچسب (v2.2/v2.3)
    let p = 0;
    if (h.flags & 0x40 && v >= 3 && tag.length >= 6) {      // سرایند افزوده
        const sz = v === 4 ? _synchsafe(tag, 0) : tag.readUInt32BE(0) + 4;
        p = Math.max(0, sz);
    }
    const hl = v === 2 ? 6 : 10;
    let first = null;
    while (p + hl <= tag.length) {
        if (tag[p] === 0) break;                           // پدینگ
        const id = tag.toString('latin1', p, p + (v === 2 ? 3 : 4));
        const size = v === 2 ? (tag[p + 3] << 16) | (tag[p + 4] << 8) | tag[p + 5]
            : v === 4 ? _synchsafe(tag, p + 4) : tag.readUInt32BE(p + 4);
        const fflags = v === 2 ? 0 : tag.readUInt16BE(p + 8);
        const s = p + hl;
        if (size < 0 || s + size > tag.length) break;
        if (id === (v === 2 ? 'PIC' : 'APIC')) {
            let body = tag.subarray(s, s + size);
            if (v === 4) {
                if (fflags & 0x0001) body = body.subarray(4);              // data length indicator
                if ((fflags & 0x0002) || (h.flags & 0x80)) body = _unsync(body);
                if (fflags & 0x000c) body = null;                          // فشرده/رمزشده: نامعتبر
            } else if (v === 3 && (fflags & 0x00e0)) body = null;
            const pic = body && _picture(body, v === 2);
            if (pic) {
                const mime = _sniff(pic.data) || '';
                if (mime) {
                    const r = { mime, data: pic.data };
                    if (pic.type === 3) return r;
                    if (!first) first = r;
                }
            }
        }
        p = s + size;
    }
    return first;
}

module.exports = { parseHeader, extractCover, MAX_TAG };
