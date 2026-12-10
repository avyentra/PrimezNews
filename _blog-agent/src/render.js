import { LANGS } from './config.js';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Strip anything a model should never put into a published page. */
export function sanitizeHtml(html = '') {
  return String(html)
    .replace(/<\s*(script|style|iframe|object|embed|form)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form)[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(["'])\s*javascript:[^"']*\1/gi, 'href="#"')
    .replace(/<\s*h1(\s[^>]*)?>/gi, '<h2>')
    .replace(/<\s*\/\s*h1\s*>/gi, '</h2>');
}

export const placeholdersIn = (html = '') => (String(html).match(/\[\[ADD:[\s\S]*?\]\]/g) || []);

/**
 * body_html for editorial_blogs: body + FAQ as <h3>question?</h3><p>answer</p>.
 * No <script> and no sources list — scripts/build_editorial_blogs.py builds the FAQPage
 * schema from those h3/p pairs and renders the sources[] column itself.
 */
export function renderEditorialBody(d) {
  const L = LANGS[d.language] || LANGS.en;
  const faq = (Array.isArray(d.faq) ? d.faq : []).filter((f) => f?.q && f?.a);
  const q = (s) => (/[?？]\s*$/.test(s) ? s : `${s.trim()}?`);
  const faqHtml = faq.length
    ? `\n<h2>${L.faq}</h2>\n` + faq.map((f) => `<h3>${esc(q(f.q))}</h3>\n<p>${esc(f.a)}</p>`).join('\n')
    : '';
  return sanitizeHtml(d.body_html) + faqHtml;
}

/** Full article content (body + FAQ + sources + FAQ schema) used for the Telegram preview. */
export function renderContent(d) {
  const L = LANGS[d.language] || LANGS.en;
  const faq = Array.isArray(d.faq) ? d.faq.filter((f) => f?.q && f?.a) : [];
  const sources = Array.isArray(d.sources) ? d.sources.filter((s) => /^https?:\/\//.test(s?.url || '')) : [];

  const faqHtml = faq.length
    ? `\n<h2>${L.faq}</h2>\n` + faq.map((f) => `<h3>${esc(f.q)}</h3>\n<p>${esc(f.a)}</p>`).join('\n')
    : '';
  const sourcesHtml = sources.length
    ? `\n<h2>${L.sources}</h2>\n<ul>\n` +
      sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="nofollow noopener">${esc(s.title || s.url)}</a></li>`).join('\n') +
      '\n</ul>'
    : '';
  const faqLd = faq.length
    ? `\n<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }).replace(/</g, '\\u003c')}</script>`
    : '';

  return sanitizeHtml(d.body_html) + faqHtml + sourcesHtml + faqLd;
}

/** Stand-alone HTML preview sent to Telegram, with an editor panel on top. */
export function renderPreview(d) {
  const r = d.quality_report || {};
  const ph = placeholdersIn(d.body_html);
  const list = (arr) => (arr?.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>—</p>');
  const content = renderContent(d).replace(
    /\[\[ADD:([\s\S]*?)\]\]/g,
    (_, t) => `<mark class="add">✍️ ADD:${esc(t)}</mark>`,
  );

  return `<!doctype html>
<html lang="${esc(d.language)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.title)}</title>
<meta name="description" content="${esc(d.meta_description)}">
<style>
body{font-family:system-ui,"Noto Sans Gurmukhi","Noto Sans Devanagari",sans-serif;max-width:760px;margin:0 auto;padding:20px;line-height:1.7;color:#111}
.panel{background:#10182b;color:#fff;padding:16px 18px;border-radius:12px;margin-bottom:28px;font-size:14px}
.panel h3{margin:12px 0 4px;font-size:14px;color:#9fb3ff}.panel ul{margin:0;padding-left:18px}
.score{font-size:22px;font-weight:700}
table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #ccc;padding:8px;text-align:left}th{background:#f1f3f8}
blockquote{border-left:4px solid #10182b;margin:16px 0;padding:6px 14px;background:#f6f7fb}
mark.add{background:#ffe58a;display:block;padding:8px;border-radius:6px}
.meta{color:#555;font-size:14px}
</style></head><body>
<div class="panel">
  <div class="score">Quality score (internal): ${esc(r.overall ?? d.quality_score ?? '—')}/10</div>
  <div>Draft #${esc(d.id ?? 'dry-run')} · ${esc(d.language)} · keyword: ${esc(d.focus_keyword)}</div>
  <div>Meta (${(d.meta_description || '').length} chars): ${esc(d.meta_description)}</div>
  <div>Slug: ${esc(d.slug)}</div>
  <h3>✍️ Aapka local input chahiye (${ph.length} jagah)</h3>${list(d.human_input_needed)}
  <h3>📷 Photo / graphic</h3>${list(d.image_suggestions)}
  <h3>⚠️ Reviewer: must fix</h3>${list(r.must_fix)}
  <h3>❓ Unsupported claims</h3>${list(r.unsupported_claims)}
  <h3>🔗 Har source link khol ke check karein</h3>
</div>
<article>
<h1>${esc(d.title)}</h1>
<p class="meta">${esc(d.excerpt)}</p>
${content}
</article>
</body></html>`;
}
