'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseHeader, extractCover } = require('../lib/id3-cover');

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('JFIF-fake-payload-00'), Buffer.from([0xff, 0xd9])]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-fake-payload')]);
const ss = n => Buffer.from([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
const be32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

function tag(version, frames, flags = 0, extra = Buffer.alloc(0)) {
    const body = Buffer.concat([extra, ...frames]);
    return Buffer.concat([Buffer.from('ID3'), Buffer.from([version, 0, flags]), ss(body.length), body]);
}
function apic(version, mime, type, img, desc = '') {
    const b = Buffer.concat([Buffer.from([0]), Buffer.from(mime + '\0', 'latin1'), Buffer.from([type]), Buffer.from(desc + '\0', 'latin1'), img]);
    return Buffer.concat([Buffer.from('APIC'), version === 4 ? ss(b.length) : be32(b.length), Buffer.from([0, 0]), b]);
}
const text = (id, s) => { const b = Buffer.concat([Buffer.from([0]), Buffer.from(s)]); return Buffer.concat([Buffer.from(id), be32(b.length), Buffer.from([0, 0]), b]); };

test('parseHeader', () => {
    assert.deepEqual(parseHeader(tag(3, [])), { version: 3, flags: 0, size: 0 });
    assert.equal(parseHeader(Buffer.from('RIFFxxxxxxxxxx')), null);
    assert.equal(parseHeader(Buffer.alloc(4)), null);
});

test('ID3v2.3 APIC (JPEG) پس از فریم متنی', () => {
    const r = extractCover(Buffer.concat([tag(3, [text('TIT2', 'عنوان'), apic(3, 'image/jpeg', 3, JPEG, 'cover')]), Buffer.alloc(100, 0xaa)]));
    assert.equal(r.mime, 'image/jpeg');
    assert.ok(r.data.equals(JPEG));
});

test('ID3v2.4 با اندازهٔ synchsafe و پدینگ', () => {
    const r = extractCover(tag(4, [apic(4, 'image/png', 3, PNG), Buffer.alloc(30)]));
    assert.equal(r.mime, 'image/png');
    assert.ok(r.data.equals(PNG));
});

test('ID3v2.2 PIC', () => {
    const b = Buffer.concat([Buffer.from([0]), Buffer.from('JPG'), Buffer.from([3]), Buffer.from('\0'), JPEG]);
    const f = Buffer.concat([Buffer.from('PIC'), Buffer.from([0, (b.length >> 8) & 255, b.length & 255]), b]);
    const r = extractCover(tag(2, [f]));
    assert.equal(r.mime, 'image/jpeg');
    assert.ok(r.data.equals(JPEG));
});

test('جلد جلو (نوع ۳) بر نخستین تصویر مقدم است؛ وگرنه نخستین', () => {
    let r = extractCover(tag(3, [apic(3, 'image/jpeg', 0, JPEG), apic(3, 'image/png', 3, PNG)]));
    assert.equal(r.mime, 'image/png');
    r = extractCover(tag(3, [apic(3, 'image/jpeg', 4, JPEG), apic(3, 'image/png', 0, PNG)]));
    assert.equal(r.mime, 'image/jpeg');
});

test('MIME دروغ → از جادوی فایل تشخیص داده می‌شود؛ داده غیرتصویر رد می‌شود', () => {
    assert.equal(extractCover(tag(3, [apic(3, 'image/jpeg', 3, PNG)])).mime, 'image/png');
    assert.equal(extractCover(tag(3, [apic(3, 'image/jpeg', 3, Buffer.from('<html>not an image</html>'))])), null);
});

test('بدون ID3 یا بدون تصویر → null', () => {
    assert.equal(extractCover(Buffer.from('....not mp3 at all....')), null);
    assert.equal(extractCover(tag(3, [text('TIT2', 'x')])), null);
    assert.equal(extractCover(tag(3, [])), null);
});

test('برچسب ناقص (بریده‌شده) خطا نمی‌دهد', () => {
    const full = tag(3, [apic(3, 'image/jpeg', 3, JPEG)]);
    assert.equal(extractCover(full.subarray(0, full.length - 8)), null);
});

test('سرایند افزوده v2.4 رد می‌شود', () => {
    const ext = Buffer.concat([ss(6), Buffer.from([1, 0])]);
    const r = extractCover(tag(4, [apic(4, 'image/jpeg', 3, JPEG)], 0x40, ext));
    assert.ok(r && r.data.equals(JPEG));
});
