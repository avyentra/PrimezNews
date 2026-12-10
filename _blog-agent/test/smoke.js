// Offline smoke test: mocks Gemini, Supabase and Telegram, then runs
// generate → early Ready (blocked) → reply with local input → Ready, plus reject,
// and checks the agent's tables and the editorial_blogs dashboard draft.
import assert from 'node:assert/strict';

Object.assign(process.env, {
  GEMINI_API_KEY: 'test', SUPABASE_URL: 'https://mock.supabase.co', SUPABASE_SERVICE_KEY: 'test',
  TELEGRAM_BOT_TOKEN: 'test', TELEGRAM_CHAT_ID: '111', MIN_QUALITY_SCORE: '9',
});

const tables = { blog_topics: [], blog_drafts: [], editorial_blogs: [] };
const ids = { blog_topics: 0, blog_drafts: 0, editorial_blogs: 0 };
const sent = [];
let updatesQueue = [];
let reviewCalls = 0;
let takenSlugs = new Set(['wheat-msp-guide-punjab']); // simulate an existing slug in the dashboard

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function filterRows(rows, params) {
  return rows.filter((r) => [...params].every(([k, v]) => {
    if (['order', 'limit', 'select'].includes(k)) return true;
    const m = v.match(/^eq\.(.*)$/);
    return m ? String(r[k]) === decodeURIComponent(m[1]) : true;
  }));
}

const BODY = '<h2>ਸਿਰਲੇਖ</h2><p>ਸਿੱਧਾ ਜਵਾਬ।</p><table><tr><td>a</td></tr></table>[[ADD: Khanna mandi arhtiya quote]]<script>alert(1)</script>';

globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.includes('generativelanguage')) {
    const body = JSON.parse(opts.body);
    const prompt = body.contents[0].parts[0].text;
    let text;
    if (body.tools) text = 'KEY FACTS\n- MSP for wheat is X [https://pib.gov.in/x]\n'.padEnd(600, '.');
    else if (prompt.includes('strict reviewer')) {
      reviewCalls++;
      text = JSON.stringify({ overall: reviewCalls === 1 ? 7.5 : 9.2, criteria: {}, unsupported_claims: [], must_fix: reviewCalls === 1 ? ['Add district table'] : [] });
    } else if (prompt.includes('LOCAL INPUT FROM REPORTER')) {
      text = JSON.stringify({ body_html: BODY.replace(/\[\[ADD:[^\]]*\]\]/, '<blockquote>"ਅੱਜ ਆਮਦ ਵਧੀ" — Gurpreet Singh, arhtiya, Khanna</blockquote>') });
    } else {
      text = JSON.stringify({
        title: 'ਕਣਕ ਦੀ MSP ਗਾਈਡ', slug: 'Wheat MSP Guide Punjab!!', focus_keyword: 'ਕਣਕ MSP',
        meta_description: 'x'.repeat(140), excerpt: 'ex', body_html: BODY,
        faq: [{ q: 'ਸਵਾਲ ਇੱਕ', a: 'A1' }], sources: [{ title: 'PIB', url: 'https://pib.gov.in/x' }, { title: 'bad', url: 'javascript:1' }, { title: 'http', url: 'http://x.com' }],
        image_suggestions: ['mandi photo'], human_input_needed: ['Arhtiya quote'],
      });
    }
    return json({ candidates: [{ content: { parts: [{ text }] }, groundingMetadata: body.tools ? { groundingChunks: [{ web: { uri: 'u' } }] } : undefined }] });
  }
  if (url.includes('supabase.co/rest/v1/')) {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    const method = opts.method || 'GET';
    if (method === 'GET') return json(filterRows(tables[table], u.searchParams).slice(0, Number(u.searchParams.get('limit') || 1e9)));
    if (method === 'POST') {
      const data = JSON.parse(opts.body);
      if (table === 'editorial_blogs' && takenSlugs.has(data.slug)) {
        return json({ code: '23505', message: 'duplicate key value violates unique constraint "editorial_blogs_slug_key"' }, 409);
      }
      const id = table === 'editorial_blogs' ? `uuid-${++ids[table]}` : ++ids[table];
      const row = { id, created_at: new Date().toISOString(), status: table === 'blog_topics' ? 'pending' : undefined, ...data };
      if (table === 'editorial_blogs') takenSlugs.add(data.slug);
      tables[table].push(row);
      return json([row], 201);
    }
    if (method === 'PATCH') {
      const rows = filterRows(tables[table], u.searchParams);
      rows.forEach((r) => Object.assign(r, JSON.parse(opts.body)));
      return json(rows);
    }
  }
  if (url.includes('api.telegram.org')) {
    const method = url.split('/').pop();
    if (method === 'getUpdates') {
      const p = JSON.parse(opts.body);
      if (p.offset) { updatesQueue = updatesQueue.filter((x) => x.update_id >= p.offset); return json({ ok: true, result: [] }); }
      return json({ ok: true, result: updatesQueue });
    }
    const payload = opts.body instanceof FormData ? Object.fromEntries(opts.body) : JSON.parse(opts.body);
    sent.push({ method, payload });
    return json({ ok: true, result: { message_id: 1000 + sent.length } });
  }
  throw new Error('Unmocked fetch: ' + url);
};

const settle = () => new Promise((r) => setTimeout(r, 300));
const run = async (script) => { await import(`../src/${script}?t=${Math.random()}`); await settle(); };
const press = (n, data, chat = 111, mid = 1) => ({ update_id: n, callback_query: { id: `c${n}`, data, message: { chat: { id: chat }, message_id: mid } } });

// 1) Generate
tables.blog_topics.push({ id: ++ids.blog_topics, topic: 'Wheat MSP guide', category: 'Business & Finance', language: 'pa', status: 'pending', created_at: 'x' });
process.argv = ['node', 'generate.js'];
await run('generate.js');
const d = tables.blog_drafts[0];
const ed = tables.editorial_blogs[0];
assert.ok(d, 'agent draft saved');
assert.equal(d.slug, 'wheat-msp-guide-punjab', 'slug normalized');
assert.ok(!d.body_html.includes('<script>alert'), 'script stripped');
assert.equal(d.quality_score, 9.2, 'revision loop raised score');
assert.equal(reviewCalls, 2);
assert.equal(tables.blog_topics[0].status, 'done');
assert.ok(ed, 'dashboard draft created');
assert.equal(ed.status, 'draft');
assert.equal(ed.slug, 'wheat-msp-guide-punjab-2', 'slug conflict resolved');
assert.equal(ed.category, 'Business & Finance');
assert.equal(ed.studio_id, `blog-agent-${d.id}`, 'studio_id set → claims review required to publish');
assert.equal(ed.claims_reviewed, false);
assert.deepEqual(ed.sources, ['https://pib.gov.in/x'], 'only https sources kept');
assert.ok(ed.body_html.includes('<h3>ਸਵਾਲ ਇੱਕ?</h3>'), 'FAQ as h3/p with question mark');
assert.ok(!/<script/i.test(ed.body_html), 'no script in dashboard body');
assert.equal(d.editorial_blog_id, ed.id, 'linked');
assert.ok(sent.some((s) => s.method === 'sendDocument'), 'preview html sent');
console.log('✓ generate: dashboard draft created (draft, claims not reviewed), Telegram notified');

// 2) Ready too early → blocked
updatesQueue = [press(1, `approve:${d.id}`, 111, d.telegram_message_id)];
await run('approvals.js');
assert.equal(d.status, 'awaiting_review');
console.log('✓ Ready blocked until local input is added');

// 3) Stranger ignored
updatesQueue = [press(2, `approve:${d.id}`, 999)];
await run('approvals.js');
assert.equal(d.status, 'awaiting_review');
console.log('✓ other chats are ignored');

// 4) Reply → integrated in both copies
updatesQueue = [{ update_id: 3, message: { chat: { id: 111 }, text: 'Gurpreet Singh arhtiya Khanna: aaj aamad badhi', reply_to_message: { message_id: d.telegram_message_id } } }];
await run('approvals.js');
assert.ok(d.body_html.includes('<blockquote>') && !d.body_html.includes('[[ADD'));
assert.ok(ed.body_html.includes('<blockquote>'), 'dashboard draft updated');
console.log('✓ reply integrated into agent draft and dashboard draft');

// 5) Ready → approved, still a draft in the dashboard (editor publishes)
updatesQueue = [press(4, `approve:${d.id}`, 111, d.telegram_message_id)];
await run('approvals.js');
assert.equal(d.status, 'approved');
assert.equal(ed.status, 'draft', 'agent never publishes');
assert.ok(sent.at(-1).payload.text.includes('blog-management.html'));
console.log('✓ Ready → editor told to publish from dashboard; nothing auto-published');

// 6) Reply after publish does not touch a published dashboard row
ed.status = 'published';
d.status = 'awaiting_review';
updatesQueue = [{ update_id: 5, message: { chat: { id: 111 }, text: 'extra', reply_to_message: { message_id: d.telegram_message_id } } }];
const before = ed.body_html;
await run('approvals.js');
assert.equal(ed.body_html, before, 'published row untouched');
console.log('✓ published dashboard blog is never overwritten');

// 7) Reject a second draft → dashboard draft deleted
tables.blog_topics.push({ id: ++ids.blog_topics, topic: 'Second', category: 'Nonsense', language: 'hi', status: 'pending', created_at: 'y' });
reviewCalls = 1;
takenSlugs = new Set();
tables.editorial_blogs.length = 1;
await run('generate.js');
const d2 = tables.blog_drafts[1];
const ed2 = tables.editorial_blogs.find((r) => r.id === d2.editorial_blog_id);
assert.equal(ed2.category, 'General', 'unknown category falls back to General');
updatesQueue = [press(6, `reject:${d2.id}`, 111, d2.telegram_message_id)];
await run('approvals.js');
assert.equal(d2.status, 'rejected');
assert.equal(ed2.status, 'deleted');
console.log('✓ reject removes the dashboard draft');

console.log('\nAll smoke tests passed.');
