import { config, LANGS, CATEGORIES, today } from './config.js';

const SITE_CONTEXT = () => `${config.siteName} (${config.siteUrl}) is a Punjabi-first regional news portal ("Pulse of Pind") for readers across Punjab's 23 districts and Punjabi NRIs. Sections include Agriculture, Mandi Bhav, Government Schemes, Education, NRI News, Faith & Culture, Health & Beauty and Punjab.`;

export function researchPrompt(topic) {
  return `You are the research desk of ${SITE_CONTEXT()}
Today's date is ${today()}.

Research this blog topic thoroughly using Google Search:
TOPIC: "${topic.topic}"
${topic.category ? `CATEGORY: ${topic.category}` : ''}
${topic.notes ? `EDITOR NOTES: ${topic.notes}` : ''}

Prefer official sources first (punjab.gov.in and its department sites, pib.gov.in, india.gov.in, agmarknet.gov.in, enam.gov.in, pseb.ac.in, pau.edu, rbi.org.in, official notification PDFs), then reputable news outlets (The Tribune, Indian Express, Hindustan Times, Jagbani, Ajit, Dainik Bhaskar).

Write research notes in English with these sections:
1. KEY FACTS — bullets; put the source URL after each fact in brackets.
2. LATEST UPDATES — what changed in the last 12 months, with exact dates.
3. NUMBERS — every figure with its date and source. Never estimate or round from memory.
4. WHAT READERS ASK — 6–10 real questions people in Punjab search about this.
5. GAPS — what existing articles miss or get wrong, and which local angle (district-level, mandi-level, village-level, NRI) would add real value.
6. UNVERIFIED — anything you could not confirm.
7. SOURCES — one per line as "- Title | full URL". Use the original page URL, never a redirect or search link.

If you cannot find something, say so plainly. Do not fill gaps from memory.`;
}

const JSON_SCHEMA = `{
  "title": "headline in the article language, honest and specific, ideally <= 65 characters, contains the focus keyword",
  "slug": "lowercase-english-words-with-hyphens, max 70 chars",
  "focus_keyword": "main search phrase in the article language",
  "meta_description": "120–155 characters in the article language, states what the reader will get",
  "excerpt": "1–2 sentence summary in the article language",
  "body_html": "the article body as HTML (rules below)",
  "faq": [{ "q": "question", "a": "2–4 sentence answer" }],
  "sources": [{ "title": "source title", "url": "exact URL from the research notes" }],
  "image_suggestions": ["what original photo/graphic the editor should add, and where"],
  "human_input_needed": ["specific local input the editor should add, e.g. 'Call one arhtiya at Khanna mandi: today's wheat rate and one line on arrivals'"]
}`;

const WRITING_RULES = (lang) => `WRITING RULES
- Language: write everything reader-facing in ${LANGS[lang].name}, natural and simple, the way people in Punjab actually speak and read. Do not mix scripts. Official scheme names may appear once in English in brackets.
- Answer the reader's main question in the first 2–3 sentences. No generic intros ("In today's world…"), no filler, no repetition. Every section must add new information.
- Length: 1,000–1,800 words in body_html.
- Facts: use ONLY facts present in the research notes. Never invent numbers, dates, names, eligibility rules, quotes or testimonials. If an important fact is missing, write around it and add it to human_input_needed.
- Original value: include at least one HTML table that organises the research in a way readers can't easily find elsewhere (comparison, district-wise data, documents checklist, timeline, fee/rate table), plus a practical step-by-step section for Punjab readers.
- Local ground input: put 1–2 placeholders in the exact form [[ADD: what the editor should add here]] where a local quote, mandi/village observation or own photo would fit best. Never fake this content yourself.
- Health, money, legal topics: be careful and precise, no guarantees, point readers to the official office/doctor/expert where appropriate.
- Attribution: tie every material fact to the notice, report or named speaker that supports it ("according to the Punjab Mandi Board…"). Clearly separate announcements, political promises, allegations and proposals from services that are actually running. Never write that the newsroom has confirmed or verified something.
- Local claims: only name a district, mandi or village if the research notes establish that the fact applies there.
- No clickbait. The headline must match what the article delivers.
- HTML: use only <h2>, <h3>, <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <em>, <blockquote>, <a href>. No <h1>. Do NOT include an FAQ section or a sources list inside body_html (they are separate fields). Inline links may only use URLs from the research notes.
- FAQ: 4–6 questions taken from "WHAT READERS ASK", each question ending with "?", answers consistent with the body.`;

export function writePrompt(topic, lang, notes) {
  return `You are a senior editor at ${SITE_CONTEXT()}
Today's date is ${today()}.

Write a publish-quality blog post on: "${topic.topic}"${topic.category ? ` (category: ${topic.category})` : ''}.
${topic.notes ? `Editor notes: ${topic.notes}` : ''}

RESEARCH NOTES (your only source of facts):
"""
${notes}
"""

${WRITING_RULES(lang)}

Return ONLY a JSON object with exactly this shape:
${JSON_SCHEMA}`;
}

export function reviewPrompt(draft, lang, notes) {
  return `You are a strict reviewer combining Google's Search Quality Rater guidelines (helpful, people-first content; E-E-A-T) with AdSense publisher policies (no low-value, thin, copied or misleading content). The article is for ${SITE_CONTEXT()}
It is written in ${LANGS[lang].name}. Today's date is ${today()}.

Be harsh. Give 9 or above only if this would genuinely be the most useful page on the internet for a Punjabi reader searching this topic.

Check:
- Does it answer the main question in the first 2–3 sentences?
- Is every fact, number and date supported by the research notes? List each unsupported claim.
- Any invented quotes, testimonials or statistics?
- Are material facts attributed to their source? Are promises/allegations/proposals kept separate from running services? Any claim that the newsroom "confirmed" something?
- Filler, generic sentences, repetition, thin sections?
- Original value: useful table, Punjab-specific steps, local angle?
- Language quality: natural ${LANGS[lang].name}, no script mixing, no machine-translation feel?
- Headline honest (no clickbait)? Meta description 120–155 chars?
- Health/money/legal caution where needed?
- Placeholders [[ADD: …]] are allowed (editor will fill them) — do not penalise them.

RESEARCH NOTES:
"""
${notes}
"""

ARTICLE JSON:
${JSON.stringify(draft)}

Return ONLY JSON:
{
  "overall": number 1–10 with one decimal,
  "criteria": { "helpfulness": n, "accuracy": n, "originality": n, "structure": n, "language": n, "seo": n, "trust": n },
  "unsupported_claims": ["…"],
  "must_fix": ["concrete fix instructions"],
  "nice_to_have": ["…"]
}`;
}

export function revisePrompt(draft, review, lang, notes) {
  return `You are the senior editor at ${SITE_CONTEXT()}
Revise the article below so it fixes every item in the review. Remove or correct every unsupported claim. Keep everything that already works.

RESEARCH NOTES (only source of facts):
"""
${notes}
"""

REVIEW:
${JSON.stringify(review)}

CURRENT ARTICLE JSON:
${JSON.stringify(draft)}

${WRITING_RULES(lang)}

Return ONLY the full revised JSON object with exactly this shape:
${JSON_SCHEMA}`;
}

export function integratePrompt(draft, humanInput) {
  return `You are the editor of ${config.siteName}. The reporter has sent local ground input for this article (it may be in Hinglish, Hindi, Punjabi or English).

LOCAL INPUT FROM REPORTER:
"""
${humanInput}
"""

ARTICLE LANGUAGE: ${LANGS[draft.language]?.name || draft.language}

CURRENT body_html:
"""
${draft.body_html}
"""

Task:
- Translate the input faithfully into the article language. Do not add any fact, number or quote that is not in the input.
- Put it in place of the most relevant [[ADD: …]] placeholder. Quotes go in <blockquote> with the attribution exactly as the reporter gave it (name/role/place).
- If the input covers several placeholders, fill each. If it doesn't match any placeholder, add it in the most relevant section.
- Leave placeholders the input does not cover untouched.
- Keep the rest of the HTML unchanged.

Return ONLY JSON: { "body_html": "…" }`;
}

export function suggestTopicsPrompt(count, existingTitles, lang) {
  return `You plan the blog calendar for ${SITE_CONTEXT()}
Today's date is ${today()}.

Use Google Search to find ${count} blog topics that Punjab readers are actively searching for now or will search for in the next 4 weeks (seasonal farming work, mandi/MSP, government schemes and deadlines, exams and results, gurpurab and festivals, NRI paperwork, health seasons). Prefer evergreen "how-to / guide / explained" topics over breaking news. Avoid politics and crime.

Do not repeat or closely overlap these existing titles:
${existingTitles.slice(0, 150).map((t) => `- ${t}`).join('\n') || '- (none yet)'}

Output exactly ${count} lines and nothing else, in this format:
TOPIC: <topic in English> | CATEGORY: <exactly one of ${CATEGORIES.join(', ')}> | WHY: <one short reason>

Category guide: farming, mandi, MSP, prices, schemes with money → Business & Finance; exams, results, admissions → Education; health → Health & Beauty; land records, legal paperwork, insurance → Insurance & Legal; apps and portals → Technology; festivals, gurpurab, culture, travel → Lifestyle; anything else → General.`;
}
