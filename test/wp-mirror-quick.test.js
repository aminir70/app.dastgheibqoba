'use strict';
// بررسی سبکِ ۱۰دقیقه‌ای نسخهٔ محلی وردپرس (quickCheck): مطلب تازه بدون انتظار برای همگام‌سازی روزانه می‌آید
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const sqlite3 = require('sqlite3');

function fakeWp(posts, cats) {
    const calls = [];
    const srv = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://x');
        calls.push(u.pathname + u.search);
        const send = (data) => { res.setHeader('Content-Type', 'application/json'); res.setHeader('X-WP-TotalPages', '1'); res.end(JSON.stringify(data)); };
        if (u.pathname.endsWith('/categories')) return send(cats);
        if (u.pathname.endsWith('/media')) return send([]);
        if (u.pathname.endsWith('/posts')) {
            const sorted = posts.slice().sort((a, b) => b.modified_gmt.localeCompare(a.modified_gmt));
            const n = parseInt(u.searchParams.get('per_page') || '10', 10);
            const page = parseInt(u.searchParams.get('page') || '1', 10);
            if (page > 1) { res.statusCode = 400; return res.end('{}'); }
            return send(sorted.slice(0, n));
        }
        res.statusCode = 404; res.end('{}');
    });
    return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, calls, base: `http://127.0.0.1:${srv.address().port}/wp-json/wp/v2/` })));
}

const post = (id, mod, cat) => ({ id, date: mod.replace(' ', 'T'), modified_gmt: mod, title: { rendered: 'مطلب ' + id }, content: { rendered: '<p>متن ' + id + '</p>' }, categories: [cat], featured_media: 0 });

test('quickCheck fetches a newly published post and its new category', async () => {
    const posts = [post(1, '2026-12-01T10:00:00', 5)];
    const cats = [{ id: 5, name: 'تفسیر', parent: 0, count: 1, slug: 'tafsir' }];
    const wp = await fakeWp(posts, cats);
    process.env.WP_MIRROR_BASE = wp.base;
    delete require.cache[require.resolve('../lib/wp-mirror')];
    const { createWpMirror } = require('../lib/wp-mirror');
    const db = new sqlite3.Database(':memory:');
    const settings = new Map();
    const m = createWpMirror({ db, normFa: s => String(s || ''), getSetting: async k => settings.get(k), setSetting: async (k, v) => { settings.set(k, v); } });
    try {
        await m._initTables();
        assert.strictEqual(await m.sync(), true);           // دریافت اولیه
        assert.deepStrictEqual((await m.latest(10)).map(p => p.id), [1]);

        wp.calls.length = 0;
        assert.strictEqual(await m.quickCheck(), false, 'nothing new → no sync');
        assert.ok(wp.calls.every(c => c.includes('_fields=id,modified_gmt')), 'only the light request: ' + wp.calls.join(' | '));

        posts.push(post(2, '2026-12-20T08:00:00', 9));      // خبر تازه در دستهٔ تازه
        cats.push({ id: 9, name: 'سوره روم', parent: 5, count: 1, slug: 'rum' });
        assert.strictEqual(await m.quickCheck(), true);
        assert.deepStrictEqual((await m.latest(10)).map(p => p.id), [2, 1]);
        assert.deepStrictEqual((await m.postsInCategory(9)).map(p => p.id), [2]);
        assert.ok((await m.categories()).some(c => c.id === 9));
    } finally {
        wp.srv.close();
        await new Promise(r => db.close(r));
    }
});
