import fs from 'node:fs';

// Minimal .env loader (no dependency). Real environment variables win.
(function loadDotEnv() {
  try {
    const txt = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!m || line.trim().startsWith('#')) continue;
      if (process.env[m[1]] === undefined || process.env[m[1]] === '') {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    /* no .env file — fine on GitHub Actions */
  }
})();

export function need(...names) {
  for (const name of names) if (process.env[name]) return process.env[name];
  throw new Error(`Missing environment variable: ${names.join(' or ')} (see _blog-agent/.env.example)`);
}

export const config = {
  get geminiKey() { return need('GEMINI_API_KEY'); },
  get geminiModel() { return process.env.GEMINI_MODEL || 'gemini-flash-latest'; },
  get supabaseUrl() { return need('SUPABASE_URL').replace(/\/$/, ''); },
  // Same secret name the site's other workflows already use.
  get supabaseKey() { return need('SUPABASE_SERVICE_KEY', 'SUPABASE_SERVICE_ROLE_KEY'); },
  get telegramToken() { return need('TELEGRAM_BOT_TOKEN'); },
  get telegramChatId() { return String(need('TELEGRAM_CHAT_ID')); },
  siteName: process.env.SITE_NAME || 'PrimezNews',
  siteUrl: (process.env.SITE_URL || 'https://primeznews.com').replace(/\/$/, ''),
  defaultLanguage: process.env.DEFAULT_LANGUAGE || 'pa',
  postsPerRun: Number(process.env.POSTS_PER_RUN || 1),
  minScore: Number(process.env.MIN_QUALITY_SCORE || 9),
  maxRevisions: Number(process.env.MAX_REVISIONS || 2),
  requireHumanInput: (process.env.REQUIRE_HUMAN_INPUT || 'true') !== 'false',
};

export const dashboardUrl = () => `${config.siteUrl}/blog-management.html`;

// Must match the editorial_blogs.category check in backend/blog-management.sql
export const CATEGORIES = ['General', 'Business & Finance', 'Health & Beauty', 'Technology', 'Insurance & Legal', 'Education', 'Lifestyle'];

export const LANGS = {
  pa: { name: 'Punjabi (Gurmukhi script)', faq: 'ਅਕਸਰ ਪੁੱਛੇ ਜਾਣ ਵਾਲੇ ਸਵਾਲ', sources: 'ਸਰੋਤ' },
  hi: { name: 'Hindi (Devanagari script)', faq: 'अक्सर पूछे जाने वाले सवाल', sources: 'स्रोत' },
  en: { name: 'English (Indian English)', faq: 'Frequently Asked Questions', sources: 'Sources' },
};

export function today() {
  return new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric',
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
