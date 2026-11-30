create table if not exists public.health_blog_reserve (
  slot text primary key,
  post jsonb not null
);
alter table public.health_blog_reserve enable row level security;
revoke all on public.health_blog_reserve from public, anon, authenticated;
grant select, insert, delete on public.health_blog_reserve to service_role;
