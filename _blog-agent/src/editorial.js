// Keeps a dashboard draft in public.editorial_blogs (see backend/blog-management.sql) in sync
// with the agent's working copy. The agent only ever writes status 'draft' (or 'deleted');
// publishing stays with an editor in blog-management.html, which requires a cover image,
// author and — for agent drafts (studio_id set) — the "claims reviewed" tick.
import { CATEGORIES } from './config.js';
import { renderEditorialBody } from './render.js';

const httpsOnly = (sources = []) =>
  [...new Set(sources.map((s) => (typeof s === 'string' ? s : s?.url)).filter((u) => /^https:\/\/[^\s]+$/.test(u || '')))];

export function editorialFields(d, category) {
  return {
    title: String(d.title).slice(0, 220),
    summary: d.excerpt || '',
    category: CATEGORIES.includes(category) ? category : 'General',
    language: d.language,
    body_html: renderEditorialBody(d),
    seo_title: d.title,
    seo_description: d.meta_description || '',
    focus_keyword: d.focus_keyword || '',
    sources: httpsOnly(d.sources),
    claims_reviewed: false,
  };
}

/** Create the dashboard draft. Retries the slug with a suffix if it is already taken. */
export async function createEditorialDraft(db, d, category) {
  const base = { ...editorialFields(d, category), status: 'draft', studio_id: `blog-agent-${d.id}` };
  const slugBase = (d.slug || '').slice(0, 90) || `blog-${d.id}`;
  for (let i = 0; i < 5; i++) {
    try {
      return await db.insert('editorial_blogs', { ...base, slug: i ? `${slugBase}-${i + 1}` : slugBase });
    } catch (e) {
      if (!/409|23505|duplicate/i.test(e.message)) throw e;
      if (/editorial_blog_title/.test(e.message)) throw new Error('Same title already exists in the dashboard for this language — duplicate skipped.');
      if (/editorial_blog_body/.test(e.message)) throw new Error('Same article body already exists in the dashboard — duplicate skipped.');
    }
  }
  throw new Error('Could not find a free slug for this draft.');
}

/** Update the dashboard copy, but never touch a row an editor has already published. */
export async function updateEditorialDraft(db, editorialId, d, category) {
  if (!editorialId) return null;
  const row = (await db.select('editorial_blogs', `id=eq.${editorialId}&select=id,status&limit=1`))[0];
  if (!row || row.status !== 'draft') return row || null;
  return db.update('editorial_blogs', editorialId, editorialFields(d, category));
}

export async function deleteEditorialDraft(db, editorialId) {
  if (!editorialId) return;
  const row = (await db.select('editorial_blogs', `id=eq.${editorialId}&select=id,status&limit=1`))[0];
  if (row?.status === 'draft') await db.update('editorial_blogs', editorialId, { status: 'deleted' });
}
