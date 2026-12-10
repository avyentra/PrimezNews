# PrimezNews Blog Agent 🤖✍️

Ye agent roz research karke blog **draft** likhta hai aur use aapke **Blogs dashboard** (`blog-management.html`, table `editorial_blogs`) mein `draft` status mein daal deta hai. Saath mein Telegram pe aapko batata hai ki kahan aapka local input chahiye.

**Agent kabhi khud publish nahi karta.** Publish aap dashboard se karte ho, jaise abhi karte ho. Uske baad `editorial-blogs.yml` 10 minute mein page live kar deta hai.

```
05:40 IST roz (.github/workflows/blog-agent.yml)
  blog_topics queue → Research (Gemini + Google Search) → Draft → Review (score)
     → score < 9 ? rewrite (max 2) → editorial_blogs (status: draft) + Telegram message

Har ghante
  Aap Telegram pe Reply karo (quote/ground info) → agent dono copies update karta hai
  ✅ Ready → Telegram pe checklist → aap dashboard mein cover photo, author,
             "claims reviewed" karke Publish karte ho
```

Folder ka naam `_blog-agent` isliye rakha hai taaki GitHub Pages (Jekyll) ise website pe publish na kare.

---

## Ek baar ka setup (~20 min)

### 1. Supabase tables
Supabase → **SQL Editor** → `_blog-agent/supabase/schema.sql` paste karke **Run** karo.
Isse agent ki 2 private tables (`blog_topics`, `blog_drafts`) aur 4 starter topics ban jaayenge. `editorial_blogs` table ka structure nahi badalta.

### 2. Telegram bot
1. Telegram pe **@BotFather** → `/newbot` → token copy karo
2. Apne naye bot ko "hi" bhejo
3. Browser mein kholo `https://api.telegram.org/bot<TOKEN>/getUpdates` aur `"chat":{"id": …}` wala number copy karo
4. Bot pe webhook set nahi hona chahiye

### 3. GitHub secrets
Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Status |
|---|---|
| `SUPABASE_URL` | ✅ pehle se hai (doosre workflows use karte hain) |
| `SUPABASE_SERVICE_KEY` | ✅ pehle se hai |
| `GEMINI_API_KEY` / `GEMINI_API_KEY_BLOGS` | ✅ pehle se hai (`_BLOGS` wali ho to wo pehle use hoti hai) |
| `TELEGRAM_BOT_TOKEN` | ➕ naya daalo |
| `TELEGRAM_CHAT_ID` | ➕ naya daalo |

**Variables** tab mein (optional):
- `BLOG_AGENT_GEMINI_MODEL`: AI Studio se exact Flash model ID. Khaali chhodoge to `gemini-flash-latest` use hoga.
- `BLOG_AGENT_LANGUAGE`: `pa` (default), `hi` ya `en`
- `BLOG_AGENT_POSTS_PER_RUN`: `1` (default)

Jab tak Telegram secrets nahi daaloge, workflow chalega lekin warning deke ruk jayega. Isse koi nuksaan nahi hota.

### 4. Pehla run
**Actions** tab → **Blog agent (research drafts)** → **Run workflow** → `generate`.
3–5 minute mein Telegram pe draft aayega, aur dashboard ke **Blogs → Drafts** mein bhi dikhega.

---

## Roz ka kaam (10–15 min)

1. Telegram pe draft aaye to `.html` preview kholo.
2. Peeli **✍️ ADD** jagah dekho: kisi kisaan/arhtiya/officer ka 1–2 line ka quote, ya mandi/gaon ki asli jaankari.
3. Draft wale message pe **Reply** karo, Hinglish mein bhi chalega:
   `Gurpreet Singh, arhtiya, Khanna mandi: aaj gehun ki aamad pichle hafte se zyada hai`
   Agent use translate karke sahi jagah quote banake jod dega. Telegram aur dashboard dono copies update hongi.
4. ✅ **Ready** dabao. Telegram pe publish checklist aa jayegi.
5. Dashboard mein **Edit** → cover photo + alt text → author → source links check karo → **Claims reviewed** tick karo → **Publish**.

Agent ke drafts mein `studio_id` set hota hai, isliye database "claims reviewed" tick ke bina publish hone hi nahi deta. Ye ek safety lock hai.

🔁 **Rewrite** = draft hata ke topic dobara queue mein. ❌ **Reject** = draft hata do.

**Naye topics daalna:** Supabase → `blog_topics` → Insert row (`topic`, `category`, `language`, `notes`). Category dashboard wali hi honi chahiye: General, Business & Finance, Health & Beauty, Technology, Insurance & Legal, Education, Lifestyle. Queue khaali hogi to agent khud Google Search se Punjab ke topics dhoondh lega.

---

## Local test (optional)
```bash
cd _blog-agent
cp .env.example .env     # GEMINI_API_KEY bharo
node src/generate.js --dry "Topic" pa   # out/ mein .html preview banega, database ko nahi chhoota
node test/smoke.js                      # offline test, koi key nahi chahiye
```
Node 20+ chahiye, koi npm package nahi.

## Zaroori baatein
- **Score agent ka apna internal check hai, AdSense ka nahi.** Approval sirf Google deta hai.
- Prompts mein `AGENTS.md` ke rules daale gaye hain: har fact ka source, vaade/aarop alag, aur "newsroom ne confirm kiya" kabhi nahi likhna. Phir bhi **AI galti kar sakta hai**, isliye numbers, dates aur links publish se pehle check karo.
- Agent sirf `draft` rows likhta hai aur published blog ko kabhi overwrite nahi karta.
- Free Gemini tier mein ek blog pe 4–7 calls lagti hain. Actions ka kharcha lagbhag 1 min/ghanta + ~5 min/din hai.

## Files
| File | Kaam |
|---|---|
| `src/generate.js` | Roz: topic → research → likhna → review → dashboard draft → Telegram |
| `src/approvals.js` | Telegram replies aur buttons |
| `src/editorial.js` | `editorial_blogs` draft banana/update/hatana |
| `src/prompts.js` | Saare AI rules (quality yahin badlo) |
| `src/pipeline.js` | Research → write → review → revise loop |
| `src/render.js` | Preview HTML, FAQ (h3/p, site builder ise FAQ schema banata hai) |
| `supabase/schema.sql` | Agent tables + starter topics |
| `test/smoke.js` | Offline test |
