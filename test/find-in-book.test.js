// جستجوی داخل کتاب (searchPages/searchSnippet در utils.js) و نرمال‌سازی SQL جستجوی کلی
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');
const { _sqlNorm, _sqlNormQ } = require('../lib/normalize');

// فقط بخش جستجوی utils.js (توابع خالص) اجرا می‌شود
const src = fs.readFileSync(path.join(__dirname, '../public/js/utils.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(src.slice(src.indexOf('function _hlNormalize('), src.indexOf('function highlightQueryIn(')), ctx);

const pages = () => [
  { index: 0, name: 'احکام دفن', text: '<p class="mayyet">بعد از نمازِ میّت، دفن واجب است.</p>' },
  { index: 1, name: 'احکام نماز میّت', text: '<p>پنج تکبیر دارد</p>' },
  { index: 2, name: 'غسل', text: 'غسل ميت پیش از نماز است' },
  { index: 3, name: 'روزه', text: 'می&zwnj;تواند در ۳۰ روز<br>قضا کند' },
];
const find = q => Array.from(ctx.searchPages(pages(), q), p => p.index);

test('«نماز میت» بخش «نماز میّت» را پیدا می‌کند و عنوان اول می‌آید', () => {
  assert.deepEqual(find('نماز میت'), [1, 0]);
  assert.deepEqual(find('نماز میّت'), [1, 0]);
});
test('ي عربی، نیم‌فاصله، رقم و مرز تگ', () => {
  assert.deepEqual(find('غسل میت'), [2]);
  assert.deepEqual(find('می تواند'), [3]);
  assert.deepEqual(find('می‌تواند'), [3]);
  assert.deepEqual(find('30 روز قضا'), [3]);
});
test('عبارت کامل نبود: همهٔ کلمه‌ها؛ نام تگ و کلاس نتیجه نیست', () => {
  assert.deepEqual(find('تکبیر میت'), [1]);
  assert.deepEqual(find('mayyet'), []);
  assert.deepEqual(find('   '), []);
});
test('تکهٔ نتیجه دور یافته است و اعراب اصلی را نگه می‌دارد', () => {
  const long = '<p>' + 'متن دیگر '.repeat(60) + 'سپس نمازِ میّت خوانده شود ' + 'ادامه '.repeat(60) + '</p>';
  const s = ctx.searchSnippet(long, 'نماز میت');
  assert.ok(s.includes('نمازِ میّت'), s);
  assert.ok(s.startsWith('… ') && s.endsWith(' …'));
});
test('جستجوی کلی (SQL): عنوان با تشدید، آ و نیم‌فاصله', async () => {
  const db = new sqlite3.Database(':memory:');
  const hit = (title, q) => new Promise((res, rej) => db.get(`SELECT ${_sqlNorm('t')} LIKE ? AS ok FROM (SELECT ? AS t)`, [`%${_sqlNormQ(q)}%`, title], (e, r) => e ? rej(e) : res(!!r.ok)));
  assert.equal(await hit('احکام نماز میّت', 'نماز میت'), true);
  assert.equal(await hit('احکام نماز میت', 'نماز میّت'), true);
  assert.equal(await hit('آیت‌الله دستغیب', 'ایت الله'), true);
  assert.equal(await hit('احکام روزه', 'نماز میت'), false);
  await new Promise(r => db.close(r));
});
