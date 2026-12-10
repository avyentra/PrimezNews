-- PrimezNews blog agent: working tables. Run once in Supabase → SQL Editor
-- (after backend/blog-management.sql, which creates public.editorial_blogs).
-- The agent writes finished drafts into editorial_blogs with status 'draft';
-- editors publish them from blog-management.html as usual.

create table if not exists public.blog_topics (
  id          bigint generated always as identity primary key,
  topic       text not null,
  category    text not null default 'General'
              check (category in ('General','Business & Finance','Health & Beauty','Technology','Insurance & Legal','Education','Lifestyle')),
  language    text not null default 'pa' check (language in ('pa','hi','en')),
  notes       text,
  status      text not null default 'pending'
              check (status in ('pending','in_progress','done','failed')),
  created_at  timestamptz not null default now()
);

create table if not exists public.blog_drafts (
  id                      bigint generated always as identity primary key,
  topic_id                bigint references public.blog_topics(id) on delete set null,
  editorial_blog_id       uuid references public.editorial_blogs(id) on delete set null,
  language                text not null,
  title                   text,
  slug                    text,
  focus_keyword           text,
  meta_description        text,
  excerpt                 text,
  body_html               text,
  faq                     jsonb not null default '[]',
  sources                 jsonb not null default '[]',
  image_suggestions       jsonb not null default '[]',
  human_input_needed      jsonb not null default '[]',
  human_input             text,
  research_notes          text,
  quality_score           numeric,
  quality_report          jsonb,
  status                  text not null default 'awaiting_review'
                          check (status in ('awaiting_review','needs_work','approved','rejected','published')),
  telegram_message_id     bigint,
  telegram_doc_message_id bigint,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists blog_topics_status_idx on public.blog_topics (status, created_at);
create index if not exists blog_drafts_tg_idx on public.blog_drafts (telegram_message_id);
create index if not exists blog_drafts_tgdoc_idx on public.blog_drafts (telegram_doc_message_id);

-- Private: no policies, so only the server-side service key (GitHub Actions) can use them.
alter table public.blog_topics enable row level security;
alter table public.blog_drafts enable row level security;
revoke all on public.blog_topics, public.blog_drafts from anon, authenticated;

-- Starter topics (edit / add your own anytime)
insert into public.blog_topics (topic, category, language, notes) values
  ('Punjab mein gehun ki MSP aur mandi mein fasal bechne ki poori guide', 'Business & Finance', 'pa', 'Kisaan ke liye step-by-step, documents, J-form, direct payment'),
  ('Punjab ki sarkari yojanayein: kaun apply kar sakta hai aur kaise', 'General', 'pa', 'Sirf chalu schemes, official links ke saath'),
  ('NRI Punjab mein zameen ki Jamabandi/Fard online kaise check karein', 'Insurance & Legal', 'en', 'Step-by-step, PLRS portal'),
  ('PSEB result ke baad re-evaluation aur re-checking ka process', 'Education', 'pa', null);
