// تقویم جلالی تقویم رسانه (public/js/media.js): تبدیل دوطرفه، طول ماه‌ها و روز هفتهٔ اول هر ماه
// با Intl (تقویم persian) برای «همهٔ روزهای» ۲۰۱۵ تا ۲۰۳۵ میلادی سنجیده می‌شود.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'media.js'), 'utf8');
const a = src.indexOf('function _jalYearStart');
const b = src.indexOf('function _jalMatchDate');
assert.ok(a > 0 && b > a, 'helpers not found in media.js');
const ctx = {};
vm.runInNewContext(src.slice(a, b) + ';this.g2j=_gregToJal;this.j2g=_jalToGreg;this.dim=_jalDaysInMonth;this.fw=_jalFirstWeekday;this.today=_jalTodayParts;', ctx);

const fmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
function intlJal(t) {
    const p = {};
    fmt.formatToParts(new Date(t)).forEach(x => { p[x.type] = +x.value; });
    return [p.year, p.month, p.day];
}
const T0 = Date.UTC(2015, 0, 1), T1 = Date.UTC(2035, 11, 31);

test('Intl has the persian calendar', () => {
    assert.equal(fmt.resolvedOptions().calendar, 'persian');
});

test('known date: 2026-12-15 is 24 Azar 1405 (and 14th is 23)', () => {
    assert.deepEqual(Array.from(ctx.g2j(2026, 12, 15)), [1405, 9, 24]);
    assert.deepEqual(Array.from(ctx.g2j(2026, 12, 14)), [1405, 9, 23]);
});

test('Gregorian -> Jalali matches Intl for every day 2015-2035', () => {
    let n = 0;
    for (let t = T0; t <= T1; t += 864e5) {
        const d = new Date(t);
        const got = ctx.g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
        assert.deepEqual(Array.from(got), intlJal(t), d.toISOString().slice(0, 10));
        n++;
    }
    assert.ok(n > 7600);
});

test('Jalali -> Gregorian is the exact inverse for every day 2015-2035', () => {
    for (let t = T0; t <= T1; t += 864e5) {
        const d = new Date(t);
        const [jy, jm, jd] = intlJal(t);
        assert.deepEqual(Array.from(ctx.j2g(jy, jm, jd)), [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()], `${jy}/${jm}/${jd}`);
    }
});

test('days in month (incl. Esfand in leap years) and first weekday match Intl', () => {
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
    const names = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    let leaps = 0;
    for (let jy = 1393; jy <= 1414; jy++) {
        for (let jm = 1; jm <= 12; jm++) {
            // طول واقعی ماه = روز یک ماه بعد منهای روز یک این ماه (از Intl)
            const s = ctx.j2g(jy, jm, 1);
            const ts = Date.UTC(s[0], s[1] - 1, s[2]);
            assert.deepEqual(intlJal(ts), [jy, jm, 1]);
            const nxt = jm === 12 ? [jy + 1, 1] : [jy, jm + 1];
            const n = ctx.j2g(nxt[0], nxt[1], 1);
            const real = (Date.UTC(n[0], n[1] - 1, n[2]) - ts) / 864e5;
            assert.equal(ctx.dim(jy, jm), real, `dim ${jy}/${jm}`);
            if (jm === 12 && real === 30) leaps++;
            assert.equal(names[ctx.fw(jy, jm)], wd.format(new Date(ts)), `weekday ${jy}/${jm}`);
        }
    }
    assert.ok(leaps >= 5);
    assert.equal(ctx.dim(1403, 12), 30);
    assert.equal(ctx.dim(1404, 12), 29);
});

test('today parts are stable regardless of local timezone offset (uses local calendar date)', () => {
    const n = new Date();
    assert.deepEqual(Array.from(ctx.today()), Array.from(ctx.g2j(n.getFullYear(), n.getMonth() + 1, n.getDate())));
});
