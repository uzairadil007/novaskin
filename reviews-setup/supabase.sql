-- Nova Skin reviews: run this once in Supabase (SQL Editor -> New query -> paste -> Run).
create table if not exists public.reviews (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null check (char_length(name) between 1 and 40),
  city       text not null default '' check (char_length(city) <= 40),
  rating     int  not null check (rating between 1 and 5),
  product    text not null default '' check (char_length(product) <= 10),
  text       text not null check (char_length(text) between 15 and 800),
  ip         text default ((current_setting('request.headers', true)::json) ->> 'x-forwarded-for')
);
alter table public.reviews enable row level security;

-- everyone can read and write reviews; only the signed-in admin can delete
create policy "anyone can read"   on public.reviews for select to anon, authenticated using (true);
create policy "anyone can post"   on public.reviews for insert to anon, authenticated with check (true);
create policy "admin can delete"  on public.reviews for delete to authenticated using (true);

-- the public never sees the visitor's IP address
revoke all on public.reviews from anon;
grant select (id, created_at, name, city, rating, product, text) on public.reviews to anon;
grant insert (name, city, rating, product, text) on public.reviews to anon;
grant select, delete on public.reviews to authenticated;
grant insert (name, city, rating, product, text) on public.reviews to authenticated;

-- spam brake: at most 3 reviews per visitor per 10 minutes, and 60 per hour overall
create or replace function public.reviews_throttle() returns trigger language plpgsql as $$
begin
  if new.ip is not null and (select count(*) from public.reviews where ip = new.ip and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Too many reviews, please try again later';
  end if;
  if (select count(*) from public.reviews where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many reviews right now, please try again later';
  end if;
  return new;
end $$;
drop trigger if exists reviews_throttle on public.reviews;
create trigger reviews_throttle before insert on public.reviews for each row execute function public.reviews_throttle();
