import { config, sleep } from './config.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function call(body, { retries = 3 } = {}) {
  const url = `${BASE}/${config.geminiModel}:generateContent`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const text = await res.text();
    const retriable = res.status === 429 || res.status >= 500;
    if (retriable && attempt < retries) {
      // free tier: back off longer on rate limits
      const wait = (res.status === 429 ? 20000 : 3000) * 2 ** attempt;
      console.warn(`Gemini ${res.status}, retrying in ${wait / 1000}s…`);
      await sleep(wait);
      continue;
    }
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 600)}`);
  }
}

function textOf(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('').trim();
}

/** Research with Google Search grounding. Falls back to no-search if grounding is unavailable. */
export async function research(prompt) {
  const contents = [{ role: 'user', parts: [{ text: prompt }] }];
  try {
    const data = await call({ contents, tools: [{ google_search: {} }], generationConfig: { temperature: 0.3 } });
    const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    return { notes: textOf(data), grounded: chunks.length > 0 };
  } catch (e) {
    console.warn('Search grounding failed, continuing without live search:', e.message);
    const data = await call({ contents, generationConfig: { temperature: 0.3 } });
    return { notes: textOf(data), grounded: false };
  }
}

/** Ask for a JSON object back. */
export async function askJson(prompt, { temperature = 0.6 } = {}) {
  const data = await call({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature },
  });
  const t = textOf(data);
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Gemini did not return valid JSON: ' + t.slice(0, 300));
  }
}
