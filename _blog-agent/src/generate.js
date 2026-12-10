// Daily job: pick topics → research → write → review → save a dashboard draft → notify on Telegram.
// Dry run (only needs GEMINI_API_KEY):  node src/generate.js --dry "Topic here" [pa|hi|en]
import fs from 'node:fs';
import { config, dashboardUrl, CATEGORIES } from './config.js';
import { createArticle } from './pipeline.js';
import { research } from './gemini.js';
import { suggestTopicsPrompt } from './prompts.js';
import { renderPreview, placeholdersIn } from './render.js';
import { createEditorialDraft } from './editorial.js';

const args = process.argv.slice(2);
const DRY = args.includes('--dry');

async function dryRun() {
  const rest = args.filter((a) => a !== '--dry');
  const topic = { topic: rest[0] || 'Punjab mein gehun ki MSP aur mandi mein bechne ki poori guide', language: rest[1] || config.defaultLanguage };
  const { draft, review, notes } = await createArticle(topic);
  const full = { ...draft, id: 'dry', quality_score: review.overall, quality_report: review };
  fs.mkdirSync('out', { recursive: true });
  const base = `out/${draft.slug || 'draft'}`;
  fs.writeFileSync(`${base}.html`, renderPreview(full));
  fs.writeFileSync(`${base}.json`, JSON.stringify({ ...full, research_notes: notes }, null, 2));
  console.log(`\n📄 Preview: ${base}.html\n🗂  Data:    ${base}.json`);
}

async function pickTopics(db) {
  const q = `status=eq.pending&order=created_at.asc&limit=${config.postsPerRun}`;
  let topics = await db.select('blog_topics', q);
  if (topics.length) return topics;

  console.log('📭 Topic queue empty — asking the agent to suggest topics…');
  const existing = (await db.select('blog_drafts', 'select=title&order=created_at.desc&limit=150')).map((r) => r.title);
  const { notes } = await research(suggestTopicsPrompt(5, existing, config.defaultLanguage));
  const parsed = notes
    .split('\n')
    .map((l) => l.match(/TOPIC:\s*(.+?)\s*\|\s*CATEGORY:\s*(.+?)\s*\|\s*WHY:\s*(.+)/i))
    .filter(Boolean)
    .map((m) => ({
      topic: m[1].replace(/^[-*\d.\s]+/, ''),
      category: CATEGORIES.includes(m[2].trim()) ? m[2].trim() : 'General',
      notes: `Suggested by agent: ${m[3]}`,
      language: config.defaultLanguage,
    }));
  for (const t of parsed) await db.insert('blog_topics', t);
  return db.select('blog_topics', q);
}

async function liveRun() {
  const { db } = await import('./supabase.js');
  const tg = await import('./telegram.js');

  const topics = await pickTopics(db);
  if (!topics.length) return console.log('No topics to process.');

  for (const topic of topics) {
    await db.update('blog_topics', topic.id, { status: 'in_progress' });
    try {
      const { draft, review, notes, grounded } = await createArticle(topic);
      const score = Number(review.overall) || 0;
      const saved = await db.insert('blog_drafts', {
        ...draft,
        topic_id: topic.id,
        research_notes: notes,
        quality_score: score,
        quality_report: review,
        status: score >= config.minScore - 1 ? 'awaiting_review' : 'needs_work',
      });

      const editorial = await createEditorialDraft(db, saved, topic.category);
      await db.update('blog_drafts', saved.id, { editorial_blog_id: editorial.id });

      const ph = placeholdersIn(saved.body_html).length;
      const asks = (saved.human_input_needed || []).slice(0, 5).map((x) => `• ${tg.esc(x)}`).join('\n');
      const msg =
        `📝 <b>Naya blog draft #${saved.id}</b> (${saved.language} · ${tg.esc(editorial.category)})\n` +
        `<b>${tg.esc(saved.title)}</b>\n\n` +
        `Quality (internal): <b>${score}/10</b>${score < config.minScore ? ' ⚠️ kam hai, dhyan se padhein' : ''}\n` +
        (grounded ? '' : '⚠️ Live search use nahi hua — facts double-check karein\n') +
        `\n✍️ <b>Aapka local input (${ph} jagah):</b>\n${asks || '—'}\n\n` +
        `👉 Is message pe <b>Reply</b> karke apna quote/ground info bhejo — agent use article mein jod dega.\n` +
        `📋 Draft aapke <a href="${dashboardUrl()}">Blogs dashboard</a> mein bhi aa gaya hai.\n` +
        `Poora preview neeche .html file mein hai.`;

      const m = await tg.sendMessage(msg, { reply_markup: tg.draftButtons(saved.id) });
      const doc = await tg.sendHtmlFile(`draft-${saved.id}.html`, renderPreview(saved), `Draft #${saved.id} preview`);
      await db.update('blog_drafts', saved.id, { telegram_message_id: m.message_id, telegram_doc_message_id: doc.message_id });
      await db.update('blog_topics', topic.id, { status: 'done' });
      console.log(`📨 Draft #${saved.id} saved to dashboard and sent to Telegram.`);
    } catch (e) {
      console.error(e);
      await db.update('blog_topics', topic.id, { status: 'failed', notes: `${topic.notes || ''}\nERROR: ${e.message}`.trim() });
      await tg.sendMessage(`❌ Topic fail hua: <b>${tg.esc(topic.topic)}</b>\n<code>${tg.esc(e.message.slice(0, 500))}</code>`).catch(() => {});
    }
  }
}

(DRY ? dryRun() : liveRun()).catch((e) => {
  console.error(e);
  process.exit(1);
});
