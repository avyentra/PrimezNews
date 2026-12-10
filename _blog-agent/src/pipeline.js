import { config, LANGS } from './config.js';
import { research, askJson } from './gemini.js';
import { researchPrompt, writePrompt, reviewPrompt, revisePrompt } from './prompts.js';
import { sanitizeHtml } from './render.js';

const REQUIRED = ['title', 'slug', 'meta_description', 'body_html'];

function normalize(draft, lang) {
  for (const k of REQUIRED) if (!draft?.[k]) throw new Error(`Draft missing "${k}"`);
  return {
    title: String(draft.title).trim(),
    slug: String(draft.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 70),
    focus_keyword: draft.focus_keyword || '',
    meta_description: String(draft.meta_description).trim(),
    excerpt: draft.excerpt || '',
    body_html: sanitizeHtml(draft.body_html),
    faq: Array.isArray(draft.faq) ? draft.faq : [],
    sources: Array.isArray(draft.sources) ? draft.sources : [],
    image_suggestions: Array.isArray(draft.image_suggestions) ? draft.image_suggestions : [],
    human_input_needed: Array.isArray(draft.human_input_needed) ? draft.human_input_needed : [],
    language: lang,
  };
}

/**
 * Full pipeline for one topic: research → write → review → (revise → review)* .
 * Returns { draft, review, notes, grounded }.
 */
export async function createArticle(topic, log = console.log) {
  const lang = LANGS[topic.language] ? topic.language : config.defaultLanguage;

  log(`🔎 Researching: ${topic.topic}`);
  const { notes, grounded } = await research(researchPrompt(topic));
  if (!notes || notes.length < 300) throw new Error('Research came back too thin — topic skipped.');
  if (!grounded) log('⚠️  Live Google Search grounding was not used; facts need extra checking.');

  log(`✍️  Writing (${lang})…`);
  let draft = normalize(await askJson(writePrompt(topic, lang, notes)), lang);

  log('🧐 Reviewing…');
  let review = await askJson(reviewPrompt(draft, lang, notes), { temperature: 0.2 });

  for (let i = 0; i < config.maxRevisions && Number(review.overall) < config.minScore; i++) {
    log(`🔁 Score ${review.overall} < ${config.minScore}, revising (round ${i + 1})…`);
    draft = normalize(await askJson(revisePrompt(draft, review, lang, notes)), lang);
    review = await askJson(reviewPrompt(draft, lang, notes), { temperature: 0.2 });
  }
  log(`✅ Final internal score: ${review.overall}/10`);

  return { draft, review, notes, grounded };
}
