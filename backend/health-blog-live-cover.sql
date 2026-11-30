create or replace function public.save_live_health_blog_cover(blog_slot text, expected_revision integer, updated_post jsonb, published_date date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare saved_slot text;
begin
  if not (coalesce(newsroom_private.is_newsroom_editor(), false) or coalesce(newsroom_private.is_super_admin(), false)) then
    raise exception 'Newsroom editor access required' using errcode = '42501';
  end if;
  if published_date is null or published_date > (now() at time zone 'Asia/Kolkata')::date
     or coalesce(updated_post->>'image', '') !~ '^https://ahontyzdvnvsygyswwyl[.]supabase[.]co/storage/v1/object/public/newsroom-media/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$' then
    raise exception 'Invalid published date or cover URL' using errcode = '22023';
  end if;
  update public.health_blog_reviews
  set post = updated_post, first_public_date = coalesce(first_public_date, published_date)
  where slot = blog_slot and revision = expected_revision and status = 'approved'
  returning slot into saved_slot;
  return saved_slot;
end;
$$;
revoke all on function public.save_live_health_blog_cover(text, integer, jsonb, date) from public, anon, authenticated;
grant execute on function public.save_live_health_blog_cover(text, integer, jsonb, date) to authenticated;

create or replace function public.live_health_blog_covers(blog_slugs text[])
returns table(slug text, image text)
language sql
stable
security definer
set search_path = ''
as $$
  select post->>'slug', post->>'image'
  from public.health_blog_reviews
  where cardinality(blog_slugs) between 1 and 30
    and post->>'slug' = any(blog_slugs)
    and status = 'approved' and first_public_date is not null
    and post->>'image' ~ '^https://ahontyzdvnvsygyswwyl[.]supabase[.]co/storage/v1/object/public/newsroom-media/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$';
$$;
revoke all on function public.live_health_blog_covers(text[]) from public, anon, authenticated;
grant execute on function public.live_health_blog_covers(text[]) to anon, authenticated;
