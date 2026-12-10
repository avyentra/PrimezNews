// Runs hourly: reads Telegram button presses and replies, updates drafts.
// The agent never publishes. "Ready" tells the editor to finish and publish in blog-management.html.
import { config, dashboardUrl } from './config.js';
import { db } from './supabase.js';
import * as tg from './telegram.js';
import { askJson } from './gemini.js';
import { integratePrompt } from './prompts.js';
import { renderPreview, placeholdersIn, sanitizeHtml } from './render.js';
import { updateEditorialDraft, deleteEditorialDraft } from './editorial.js';

const fromOwner = (chatId) => String(chatId) === config.telegramChatId;
const now = () => new Date().toISOString();

async function getDraft(id) {
  return (await db.select('blog_drafts', `id=eq.${Number(id)}&limit=1`))[0];
}

async function topicCategory(d) {
  if (!d.topic_id) return 'General';
  return (await db.select('blog_topics', `id=eq.${d.topic_id}&select=category&limit=1`))[0]?.category || 'General';
}

async function handleButton(q) {
  if (!fromOwner(q.message?.chat?.id)) return;
  const [action, idStr] = String(q.data || '').split(':');
  const d = await getDraft(idStr);
  if (!d) return tg.answerCallback(q.id, 'Draft nahi mila.');
  if (['approved', 'rejected', 'published'].includes(d.status)) return tg.answerCallback(q.id, `Ye draft pehle se ${d.status} hai.`);

  if (action === 'approve') {
    const left = placeholdersIn(d.body_html).length;
    if (config.requireHumanInput && !d.human_input) {
      return tg.answerCallback(q.id, 'Pehle is message pe Reply karke apna local input (quote / ground info) bhejo, phir Ready dabao.');
    }
    if (left > 0) {
      return tg.answerCallback(q.id, `Abhi ${left} [[ADD]] jagah khaali hai. Reply karke wo info bhejo, ya dashboard mein edit karke hatao.`);
    }
    await db.update('blog_drafts', d.id, { status: 'approved', updated_at: now() });
    await tg.removeButtons(q.message.chat.id, q.message.message_id);
    await tg.answerCallback(q.id, '✅ Ready! Ab dashboard mein publish karo.');
    return tg.sendMessage(
      `✅ Draft #${d.id} ready: <b>${tg.esc(d.title)}</b>\n\n` +
        `<a href="${dashboardUrl()}">Blogs dashboard</a> kholo → Drafts → Edit, phir:\n` +
        `1. Apni cover photo + alt text lagao\n2. Author ka naam bharo\n3. Source links khol ke check karo\n` +
        `4. "Claims reviewed" tick karo\n5. Publish — 10 minute mein page live ho jayega`,
    );
  }

  if (action === 'reject' || action === 'rewrite') {
    await db.update('blog_drafts', d.id, { status: 'rejected', updated_at: now() });
    await deleteEditorialDraft(db, d.editorial_blog_id);
    if (action === 'rewrite' && d.topic_id) await db.update('blog_topics', d.topic_id, { status: 'pending' });
    await tg.removeButtons(q.message.chat.id, q.message.message_id);
    return tg.answerCallback(q.id, action === 'rewrite'
      ? '🔁 Topic dobara queue mein daal diya. Agle run mein naya draft aayega.'
      : '❌ Reject kar diya (dashboard draft bhi hata diya).');
  }
}

async function handleReply(msg) {
  if (!fromOwner(msg.chat?.id) || !msg.reply_to_message || !msg.text) return;
  const rid = msg.reply_to_message.message_id;
  const d =
    (await db.select('blog_drafts', `telegram_message_id=eq.${rid}&limit=1`))[0] ||
    (await db.select('blog_drafts', `telegram_doc_message_id=eq.${rid}&limit=1`))[0];
  if (!d) return;
  if (['approved', 'rejected', 'published'].includes(d.status)) {
    return tg.sendMessage(`Draft #${d.id} ab ${d.status} hai — badlaav dashboard mein karo.`);
  }

  const { body_html } = await askJson(integratePrompt(d, msg.text), { temperature: 0.2 });
  if (!body_html || body_html.length < d.body_html.length * 0.7) {
    return tg.sendMessage(`⚠️ Draft #${d.id}: input jodne mein dikkat aayi, dobara bhejo ya dashboard mein khud edit karo.`);
  }
  const human_input = [d.human_input, msg.text].filter(Boolean).join('\n---\n');
  const updated = await db.update('blog_drafts', d.id, { body_html: sanitizeHtml(body_html), human_input, updated_at: now() });
  const ed = await updateEditorialDraft(db, d.editorial_blog_id, updated, await topicCategory(d));
  const left = placeholdersIn(updated.body_html).length;

  const m = await tg.sendMessage(
    `🧩 Draft #${d.id} mein aapka input jod diya.\n` +
      (ed && ed.status !== 'draft' ? '⚠️ Dashboard wala blog pehle se published hai, isliye wahan nahi badla.\n' : '') +
      (left ? `Abhi ${left} [[ADD]] jagah baaki hai — isi message pe reply karke bhejo.\n` : 'Sab jagah bhar gayi ✅\n') +
      'Updated preview neeche hai. Theek lage to ✅ Ready dabao.',
    { reply_markup: tg.draftButtons(d.id) },
  );
  const doc = await tg.sendHtmlFile(`draft-${d.id}-v2.html`, renderPreview(updated), `Draft #${d.id} updated`);
  await db.update('blog_drafts', d.id, { telegram_message_id: m.message_id, telegram_doc_message_id: doc.message_id });
}

async function main() {
  const updates = await tg.getUpdates();
  if (!updates.length) return console.log('No new Telegram updates.');
  for (const u of updates) {
    try {
      if (u.callback_query) await handleButton(u.callback_query);
      else if (u.message) await handleReply(u.message);
    } catch (e) {
      console.error('Update failed:', e);
      await tg.sendMessage(`⚠️ Error: <code>${tg.esc(e.message.slice(0, 400))}</code>`).catch(() => {});
    }
  }
  // Acknowledge processed updates so Telegram doesn't resend them (no local state needed).
  await tg.getUpdates(updates.at(-1).update_id + 1);
  console.log(`Processed ${updates.length} update(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
