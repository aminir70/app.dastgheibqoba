'use strict';


// نرمال‌سازی فارسی/عربی: ی/ك/ة و حذف اعراب
function _normFa(s) {
    return (s == null ? '' : s.toString()).toLowerCase()
        .replace(/[يى]/g, 'ی')              // ي ى → ی
        .replace(/ك/g, 'ک')                       // ك → ک
        .replace(/ة/g, 'ه')                       // ة → ه
        .replace(/[أإآٱ]/g, 'ا')   // أ إ آ ٱ → ا
        .replace(/[ً-ْٰ]/g, '')              // حذف اعراب
        .replace(/‌/g, ' ')                            // نیم‌فاصله → فاصله
        .replace(/\s+/g, ' ')
        .trim();
}
// همان نرمال‌سازی _normFa (به‌علاوهٔ حذف کشیده) به شکل عبارت SQL روی ستون، تا LIKE با _sqlNormQ متقارن باشد:
// «میّت» با «میت»، «آیت‌الله» با «ایت الله» و «علي» با «علی» پیدا شود.
const _SQL_MAP = [['\u064a', '\u06cc'], ['\u0649', '\u06cc'], ['\u0643', '\u06a9'], ['\u0629', '\u0647'],
    ['\u0622', '\u0627'], ['\u0623', '\u0627'], ['\u0625', '\u0627'], ['\u0671', '\u0627'], ['\u200c', ' '],
    ...['\u064b', '\u064c', '\u064d', '\u064e', '\u064f', '\u0650', '\u0651', '\u0652', '\u0670', '\u0640'].map(c => [c, ''])];
function _sqlNorm(col) {
    return _SQL_MAP.reduce((e, [from, to]) => `REPLACE(${e},'${from}','${to}')`, `LOWER(${col})`);
}
function _sqlNormQ(s) { return _normFa(s).replace(/\u0640/g, ''); }

module.exports = { _normFa, _sqlNorm, _sqlNormQ };
