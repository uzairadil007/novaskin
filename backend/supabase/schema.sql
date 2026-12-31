-- Nova Skin — creators, orders and affiliate bonus.
-- Run once in Supabase: SQL Editor -> New query -> paste everything -> Run.
-- Before you run it, change YOUR_ADMIN_EMAIL (near the bottom) to the email you will log in to the admin panel with.

create table if not exists public.admins (
  email text primary key
);

create table if not exists public.creators (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  code       text not null unique check (code = upper(code) and char_length(code) between 2 and 24),
  name       text not null check (char_length(name) between 1 and 60),
  email      text unique,                                       -- the email the creator logs in with
  rate       numeric(5,2) not null default 0 check (rate between 0 and 100),   -- bonus, % of the order's goods value
  active     boolean not null default true
);

create table if not exists public.orders (
  id               bigint generated always as identity primary key,
  created_at       timestamptz not null default now(),
  order_no         text not null unique,
  channel          text not null default 'email' check (channel in ('email', 'whatsapp')),
  is_test          boolean not null default false,
  customer_name    text not null,
  customer_phone   text not null default '',
  customer_city    text not null default '',
  customer_address text not null default '',
  notes            text not null default '',
  items            jsonb not null default '[]'::jsonb,
  subtotal         int not null default 0,          -- before discounts
  discount         int not null default 0,
  delivery         int not null default 0,
  total            int not null default 0,          -- what the customer pays
  goods            int not null default 0,          -- items after discounts, without delivery: the bonus is worked out on this
  pay_method       text not null default '',
  txn              text not null default '',
  creator_code     text,
  creator_id       bigint references public.creators(id) on delete set null,
  status           text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  commission       int not null default 0,          -- fixed when you approve the order
  commission_paid  boolean not null default false,
  approved_at      timestamptz,
  ip               text default ((nullif(current_setting('request.headers', true), '')::json) ->> 'x-forwarded-for')
);
create index if not exists orders_creator_idx on public.orders (creator_id, status);
create index if not exists orders_created_idx on public.orders (created_at desc);

alter table public.admins   enable row level security;
alter table public.creators enable row level security;
alter table public.orders   enable row level security;

-- ── who is the admin? ─────────────────────────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ── permissions: nothing by default, then only what is needed ─────
revoke all on public.admins, public.creators, public.orders from anon, authenticated;

-- the public website can only place an order (it can never read any)
grant insert (order_no, channel, is_test, customer_name, customer_phone, customer_city, customer_address, notes,
              items, subtotal, discount, delivery, total, goods, pay_method, txn, creator_code)
  on public.orders to anon;
create policy "shop can place orders" on public.orders for insert to anon with check (true);

-- the admin (signed in) can see and change everything
grant select, delete on public.orders to authenticated;
grant update (status, commission, commission_paid) on public.orders to authenticated;
create policy "admin reads orders"   on public.orders for select to authenticated using (public.is_admin());
create policy "admin updates orders" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes orders" on public.orders for delete to authenticated using (public.is_admin());

grant select, delete on public.creators to authenticated;
grant insert (code, name, email, rate, active), update (code, name, email, rate, active) on public.creators to authenticated;
create policy "admin reads creators"   on public.creators for select to authenticated using (public.is_admin());
create policy "admin adds creators"    on public.creators for insert to authenticated with check (public.is_admin());
create policy "admin edits creators"   on public.creators for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes creators" on public.creators for delete to authenticated using (public.is_admin());

-- ── when an order is placed: link it to the creator, force a safe starting state, slow down spam ──
create or replace function public.orders_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.creator_code := nullif(upper(btrim(coalesce(new.creator_code, ''))), '');
  new.creator_id := (select c.id from public.creators c where c.code = new.creator_code and c.active);
  new.status := 'pending'; new.commission := 0; new.commission_paid := false; new.approved_at := null;
  new.goods := greatest(new.goods, 0);
  if new.ip is not null and (select count(*) from public.orders where ip = new.ip and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Too many orders, please try again later';
  end if;
  if (select count(*) from public.orders where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many orders right now, please try again later';
  end if;
  return new;
end $$;
drop trigger if exists orders_before_insert on public.orders;
create trigger orders_before_insert before insert on public.orders for each row execute function public.orders_before_insert();

-- ── when you approve / reject an order: fix the creator's bonus at the creator's current rate ──
create or replace function public.orders_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare r numeric;
begin
  if new.status is distinct from old.status then
    if old.commission_paid then
      raise exception 'This bonus is already marked as paid. Un-mark it as paid first.';
    end if;
    if new.status = 'approved' then
      select c.rate into r from public.creators c where c.id = new.creator_id;
      new.commission := case when new.is_test then 0 else round(new.goods * coalesce(r, 0) / 100.0)::int end;
      new.approved_at := now();
    else
      new.commission := 0; new.approved_at := null; new.commission_paid := false;
    end if;
  end if;
  if new.commission_paid and new.status <> 'approved' then new.commission_paid := false; end if;
  return new;
end $$;
drop trigger if exists orders_before_update on public.orders;
create trigger orders_before_update before update on public.orders for each row execute function public.orders_before_update();

-- ── the website asks which creator codes are active (codes only, nothing else) ──
create or replace function public.public_creator_codes() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(code order by code), '{}') from public.creators where active;
$$;

-- ── a creator's own panel: their totals and their orders, without any customer details ──
create or replace function public.creator_dashboard() returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.creators;
begin
  select * into c from public.creators where email is not null and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1;
  if not found then return json_build_object('found', false); end if;
  return json_build_object(
    'found', true, 'name', c.name, 'code', c.code, 'rate', c.rate, 'active', c.active,
    'totals', (select json_build_object(
        'orders',          count(*) filter (where o.status <> 'rejected'),
        'pending_orders',  count(*) filter (where o.status = 'pending'),
        'approved_orders', count(*) filter (where o.status = 'approved'),
        'sales',           coalesce(sum(o.goods) filter (where o.status <> 'rejected'), 0),
        'pending_bonus',   coalesce(sum(round(o.goods * c.rate / 100.0)) filter (where o.status = 'pending'), 0),
        'approved_bonus',  coalesce(sum(o.commission) filter (where o.status = 'approved' and not o.commission_paid), 0),
        'paid_bonus',      coalesce(sum(o.commission) filter (where o.status = 'approved' and o.commission_paid), 0))
      from public.orders o where o.creator_id = c.id and not o.is_test),
    'orders', (select coalesce(json_agg(x order by x.created_at desc), '[]'::json) from (
        select o.order_no, o.created_at, o.goods, o.status, o.approved_at, o.commission_paid,
               case when o.status = 'pending' then round(o.goods * c.rate / 100.0)::int else o.commission end as bonus,
               (select string_agg((i ->> 'name') || ' × ' || (i ->> 'qty'), ', ') from jsonb_array_elements(o.items) i) as items
        from public.orders o where o.creator_id = c.id and not o.is_test
        order by o.created_at desc limit 200) x));
end $$;

-- ── admin: leaderboard of every creator ──
create or replace function public.admin_leaderboard() returns table (
  id bigint, code text, name text, email text, rate numeric, active boolean,
  orders bigint, pending_orders bigint, approved_orders bigint, sales bigint,
  pending_bonus bigint, approved_bonus bigint, paid_bonus bigint, earned bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query
  select c.id, c.code, c.name, c.email, c.rate, c.active,
    count(o.id) filter (where o.status <> 'rejected'),
    count(o.id) filter (where o.status = 'pending'),
    count(o.id) filter (where o.status = 'approved'),
    coalesce(sum(o.goods) filter (where o.status = 'approved'), 0)::bigint,
    coalesce(sum(round(o.goods * c.rate / 100.0)) filter (where o.status = 'pending'), 0)::bigint,
    coalesce(sum(o.commission) filter (where o.status = 'approved' and not o.commission_paid), 0)::bigint,
    coalesce(sum(o.commission) filter (where o.status = 'approved' and o.commission_paid), 0)::bigint,
    coalesce(sum(o.commission) filter (where o.status = 'approved'), 0)::bigint
  from public.creators c
  left join public.orders o on o.creator_id = c.id and not o.is_test
  group by c.id
  order by 14 desc, c.name;
end $$;

create or replace function public.admin_check() returns boolean
language sql stable security definer set search_path = public as $$ select public.is_admin(); $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin()            to authenticated;
grant execute on function public.public_creator_codes() to anon, authenticated;
grant execute on function public.creator_dashboard()   to authenticated;
grant execute on function public.admin_leaderboard()   to authenticated;
grant execute on function public.admin_check()         to authenticated;

-- ── your admin login (change the email, keep the quotes) ──
insert into public.admins (email) values ('YOUR_ADMIN_EMAIL') on conflict do nothing;

-- ── your current creators (the codes already on the website). Set each one's bonus % and email in the admin panel. ──
insert into public.creators (code, name) values
  ('MARWA10','Marwa'),('RIMSHA10','Rimsha'),('NOORIE10','Noorie'),('FIYA10','Fiya'),('ANUM10','Anum'),('NOOR10','Noor'),
  ('DRSUNDAS10','Dr Sundas'),('AJ10','AJ'),('VELVET10','Velvet'),('RR10','RR'),('MOMI10','Momi'),('LAIBA10','Laiba'),
  ('NAVEED10','Naveed'),('MERIUM10','Merium'),('ALINA10','Alina'),('BUSHRA10','Bushra'),('RUBAY10A','Rubay'),('SV10','SV'),
  ('KAINAT10','Kainat'),('AYRA10','Ayra'),('CORE10','Core'),('AYAT10','Ayat'),('FATIMA10','Fatima'),('SHEHREEN10','Shehreen'),
  ('ALEENA10','Aleena'),('ANU10','Anu'),('BI10','Bi'),('GM10','GM')
on conflict (code) do nothing;
