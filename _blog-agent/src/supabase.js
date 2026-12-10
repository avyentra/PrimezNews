import { config } from './config.js';

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: config.supabaseKey,
      Authorization: `Bearer ${config.supabaseKey}`,
      'content-type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${method} ${path} → ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

export const db = {
  select: (table, query = '') => rest(`${table}?${query}`),
  insert: async (table, row) => (await rest(table, { method: 'POST', body: row, prefer: 'return=representation' }))[0],
  update: async (table, id, patch) =>
    (await rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }))[0],
};
