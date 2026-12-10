import { config } from './config.js';

const api = (method) => `https://api.telegram.org/bot${config.telegramToken}/${method}`;

async function tg(method, payload) {
  const res = await fetch(api(method), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
  return data.result;
}

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sendMessage(text, extra = {}) {
  return tg('sendMessage', {
    chat_id: config.telegramChatId,
    text: text.slice(0, 4000),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function sendHtmlFile(filename, html, caption = '', extra = {}) {
  const form = new FormData();
  form.append('chat_id', config.telegramChatId);
  form.append('caption', caption.slice(0, 1000));
  form.append('parse_mode', 'HTML');
  for (const [k, v] of Object.entries(extra)) form.append(k, typeof v === 'string' ? v : JSON.stringify(v));
  form.append('document', new Blob([html], { type: 'text/html' }), filename);
  const res = await fetch(api('sendDocument'), { method: 'POST', body: form });
  const data = await res.json();
  if (!data.ok) throw new Error(`Telegram sendDocument: ${data.description}`);
  return data.result;
}

export const getUpdates = (offset) =>
  tg('getUpdates', { offset, timeout: 0, allowed_updates: ['message', 'callback_query'] });

export const answerCallback = (id, text) => tg('answerCallbackQuery', { callback_query_id: id, text, show_alert: true });

export const removeButtons = (chatId, messageId) =>
  tg('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }).catch(() => {});

export const draftButtons = (id) => ({
  inline_keyboard: [[
    { text: '✅ Ready', callback_data: `approve:${id}` },
    { text: '🔁 Rewrite', callback_data: `rewrite:${id}` },
    { text: '❌ Reject', callback_data: `reject:${id}` },
  ]],
});
