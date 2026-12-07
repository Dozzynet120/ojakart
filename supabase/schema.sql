-- OjaKart initial schema for the Supabase SQL editor.
-- Safe client access is controlled by the grants and RLS policies below.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  category text not null check (category in ('Groceries','Fashion','Home & living','Electronics','Beauty','Food & drink')),
  address text not null default '',
  area text not null check (char_length(area) between 2 and 100),
  city text not null default 'Lagos',
  state text not null default 'Lagos',
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  whatsapp text not null check (whatsapp ~ '^[0-9+() -]{8,24}$'),
  phone text,
  cover_url text,
  is_published boolean not null default false,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  description text not null default '',
  category text not null check (category in ('Groceries','Fashion','Home & living','Electronics','Beauty','Food & drink')),
  price numeric(12,2) check (price is null or price >= 0),
  price_type text not null default 'fixed' check (price_type in ('fixed','quote')),
  image_url text,
  in_stock boolean not null default true,
  is_active boolean not null default false,
  stock_confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint price_type_has_price check ((price_type = 'quote' and price is null) or (price_type = 'fixed' and price is not null))
);

create table if not exists public.contact_events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  contact_type text not null check (contact_type in ('whatsapp','call','directions')),
  visitor_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  code text primary key,
  name text not null,
  description text not null default '',
  price_ngn numeric(12,2),
  product_limit integer,
  paystack_plan_code text unique,
  features jsonb not null default '{}'::jsonb,
  is_available boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_subscriptions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','expired')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  paystack_subscription_code text,
  last_payment_reference text unique,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  unique (shop_id)
);

-- Keep this schema usable as an upgrade on an existing OjaKart database too.
alter table public.shops add column if not exists latitude double precision check (latitude is null or latitude between -90 and 90);
alter table public.shops add column if not exists longitude double precision check (longitude is null or longitude between -180 and 180);
alter table public.subscription_plans add column if not exists paystack_plan_code text unique;
alter table public.shop_subscriptions add column if not exists paystack_subscription_code text;
alter table public.shop_subscriptions add column if not exists last_payment_reference text unique;
alter table public.shop_subscriptions add column if not exists cancel_at_period_end boolean not null default false;

-- Provider cancellation tokens are private and accessible only to service-role Edge Functions.
create table if not exists public.shop_subscription_tokens (
  paystack_subscription_code text primary key,
  shop_id uuid references public.shops(id) on delete cascade,
  paystack_email_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.shop_subscription_tokens enable row level security;

create table if not exists public.subscription_checkout_refs (
  reference text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  customer_email text not null,
  paystack_subscription_code text unique,
  created_at timestamptz not null default now()
);
alter table public.subscription_checkout_refs enable row level security;
alter table public.subscription_checkout_refs add column if not exists customer_email text;
alter table public.subscription_checkout_refs add column if not exists paystack_subscription_code text unique;

create or replace function public.apply_verified_shop_payment(
  p_shop_id uuid, p_plan_code text, p_reference text, p_paystack_subscription_code text default null
)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  current_end timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_shop_id::text, 0));
  if exists (select 1 from public.shop_subscriptions ss where ss.last_payment_reference = p_reference) then
    return true;
  end if;
  if not exists (
    select 1 from public.shops s where s.id = p_shop_id and s.review_status = 'approved' and s.is_published
  ) or not exists (
    select 1 from public.subscription_plans sp where sp.code = p_plan_code and sp.is_available and sp.price_ngn > 0
  ) then return false; end if;
  select ss.ends_at into current_end from public.shop_subscriptions ss where ss.shop_id = p_shop_id for update;
  insert into public.shop_subscriptions (shop_id, plan_code, status, starts_at, ends_at, last_payment_reference, paystack_subscription_code, cancel_at_period_end)
  values (
    p_shop_id, p_plan_code, 'active', now(), greatest(coalesce(current_end, now()), now()) + interval '1 month',
    p_reference, p_paystack_subscription_code, false
  )
  on conflict (shop_id) do update set
    plan_code = excluded.plan_code, status = 'active', starts_at = excluded.starts_at,
    ends_at = excluded.ends_at, last_payment_reference = excluded.last_payment_reference,
    paystack_subscription_code = coalesce(excluded.paystack_subscription_code, public.shop_subscriptions.paystack_subscription_code),
    cancel_at_period_end = false;
  return true;
end;
$$;
revoke all on function public.apply_verified_shop_payment(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.apply_verified_shop_payment(uuid, text, text, text) to service_role;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.touch_product_stock_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.in_stock is distinct from old.in_stock or new.price is distinct from old.price then
    new.stock_confirmed_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists shops_set_updated_at on public.shops;
create trigger shops_set_updated_at before update on public.shops
for each row execute function public.set_updated_at();
drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();
drop trigger if exists products_touch_stock_confirmation on public.products;
create trigger products_touch_stock_confirmation before insert or update of in_stock, price on public.products
for each row execute function public.touch_product_stock_confirmation();

create index if not exists shops_owner_id_idx on public.shops(owner_id);
create index if not exists shops_public_discovery_idx on public.shops(state, city, area) where is_published and review_status = 'approved';
create index if not exists products_shop_id_idx on public.products(shop_id);
create index if not exists products_public_discovery_idx on public.products(category, stock_confirmed_at desc) where is_active and in_stock;
create index if not exists contact_events_shop_created_idx on public.contact_events(shop_id, created_at desc);
create index if not exists contact_events_visitor_created_idx on public.contact_events(visitor_hash, created_at desc);

create or replace function public.shop_has_product_capacity(p_shop_id uuid, p_exclude_product_id uuid default null)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shops s where s.id = p_shop_id and s.owner_id = (select auth.uid())
  ) and (
    select count(*) from public.products p where p.shop_id = p_shop_id and p.is_active
      and (p_exclude_product_id is null or p.id <> p_exclude_product_id)
  ) < coalesce((
    select sp.product_limit from public.shop_subscriptions ss
    join public.subscription_plans sp on sp.code = ss.plan_code
    where ss.shop_id = p_shop_id and ss.status = 'active' and (ss.ends_at is null or ss.ends_at > now())
  ), 10);
$$;
revoke all on function public.shop_has_product_capacity(uuid, uuid) from public, anon;
grant execute on function public.shop_has_product_capacity(uuid, uuid) to authenticated;

-- Geographic search uses a PostGIS geography point, so distances are returned in metres.
create extension if not exists postgis with schema extensions;
grant usage on schema extensions to anon, authenticated;
alter table public.shops add column if not exists location extensions.geography(point, 4326)
  generated always as (
    case when latitude is not null and longitude is not null
      then extensions.st_setsrid(extensions.st_makepoint(longitude, latitude), 4326)::extensions.geography
      else null end
  ) stored;
create index if not exists shops_location_idx on public.shops using gist (location);

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.products enable row level security;
alter table public.contact_events enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.shop_subscriptions enable row level security;

drop policy if exists "Users can read their profile" on public.profiles;
create policy "Users can read their profile" on public.profiles
for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users can create their profile" on public.profiles;
create policy "Users can create their profile" on public.profiles
for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users can update their profile" on public.profiles;
create policy "Users can update their profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Public can browse approved published shops" on public.shops;
create policy "Public can browse approved published shops" on public.shops
for select to anon, authenticated using (is_published and review_status = 'approved');
drop policy if exists "Owners can view their shops" on public.shops;
create policy "Owners can view their shops" on public.shops
for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists "Owners can create shops for themselves" on public.shops;
create policy "Owners can create shops for themselves" on public.shops
for insert to authenticated with check ((select auth.uid()) = owner_id and review_status = 'pending' and verified_at is null and not is_published);
drop policy if exists "Owners can update their shops" on public.shops;
create policy "Owners can update their shops" on public.shops
for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
drop policy if exists "Admins can read own admin membership" on public.admin_users;
create policy "Admins can read own admin membership" on public.admin_users
for select to authenticated using (user_id = (select auth.uid()));
grant select on public.admin_users to authenticated;
drop policy if exists "Admins can review all shops" on public.shops;
create policy "Admins can review all shops" on public.shops
for select to authenticated using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

drop policy if exists "Public can browse active products at approved shops" on public.products;
create policy "Public can browse active products at approved shops" on public.products
for select to anon, authenticated using (
  is_active and in_stock and exists (
    select 1 from public.shops s where s.id = products.shop_id and s.is_published and s.review_status = 'approved'
  )
);
drop policy if exists "Owners can view products in their shops" on public.products;
create policy "Owners can view products in their shops" on public.products
for select to authenticated using (
  exists (select 1 from public.shops s where s.id = products.shop_id and s.owner_id = (select auth.uid()))
);
drop policy if exists "Owners can create products in their shops" on public.products;
create policy "Owners can create products in their shops" on public.products
for insert to authenticated with check (
  exists (select 1 from public.shops s where s.id = products.shop_id and s.owner_id = (select auth.uid()))
  and (not is_active or public.shop_has_product_capacity(products.shop_id, null))
);
drop policy if exists "Owners can update products in their shops" on public.products;
create policy "Owners can update products in their shops" on public.products
for update to authenticated
using (exists (select 1 from public.shops s where s.id = products.shop_id and s.owner_id = (select auth.uid())))
with check (exists (select 1 from public.shops s where s.id = products.shop_id and s.owner_id = (select auth.uid()))
  and (not is_active or public.shop_has_product_capacity(products.shop_id, products.id)));
drop policy if exists "Owners can remove products in their shops" on public.products;
create policy "Owners can remove products in their shops" on public.products
for delete to authenticated using (
  exists (select 1 from public.shops s where s.id = products.shop_id and s.owner_id = (select auth.uid()))
);

drop policy if exists "Shop owners can read their contact activity" on public.contact_events;
create policy "Shop owners can read their contact activity" on public.contact_events
for select to authenticated using (
  exists (select 1 from public.shops s where s.id = contact_events.shop_id and s.owner_id = (select auth.uid()))
);

drop policy if exists "Plans are publicly readable" on public.subscription_plans;
create policy "Plans are publicly readable" on public.subscription_plans
for select to anon, authenticated using (is_available);
drop policy if exists "Owners can read their subscription" on public.shop_subscriptions;
create policy "Owners can read their subscription" on public.shop_subscriptions
for select to authenticated using (
  exists (select 1 from public.shops s where s.id = shop_subscriptions.shop_id and s.owner_id = (select auth.uid()))
);

grant usage on schema public to anon, authenticated;
grant select on public.shops, public.products, public.subscription_plans to anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant insert (owner_id, name, slug, description, category, address, area, city, state, latitude, longitude, whatsapp, phone, cover_url, is_published) on public.shops to authenticated;
grant update (name, slug, description, category, address, area, city, state, latitude, longitude, whatsapp, phone, cover_url, is_published) on public.shops to authenticated;
grant insert (shop_id, name, description, category, price, price_type, image_url, in_stock, is_active) on public.products to authenticated;
grant update (name, description, category, price, price_type, image_url, in_stock, is_active) on public.products to authenticated;
grant delete on public.products to authenticated;
grant select on public.contact_events, public.shop_subscriptions to authenticated;

-- Product media is public to view but uploads must live in a seller-owned folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Product images are publicly viewable" on storage.objects;
create policy "Product images are publicly viewable" on storage.objects
for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "Sellers can upload their product images" on storage.objects;
create policy "Sellers can upload their product images" on storage.objects
for insert to authenticated with check (
  bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Pilot prices are configurable here; update before enabling real paid checkout.
insert into public.subscription_plans (code, name, description, price_ngn, product_limit, features, is_available)
values
  ('free', 'Free listing', 'A simple starting profile for local shops.', null, 10, '{"basic_profile":true,"whatsapp_contact":true}'::jsonb, true),
  ('starter', 'Starter', 'More room for products and a stronger local presence.', 5000, 50, '{"analytics":true}'::jsonb, true),
  ('growth', 'Growth', 'Expanded catalogue space and lead insights.', 15000, 250, '{"analytics":true,"featured_campaigns":true}'::jsonb, true)
on conflict (code) do update set name = excluded.name, description = excluded.description, price_ngn = excluded.price_ngn, product_limit = excluded.product_limit, features = excluded.features, is_available = excluded.is_available;

-- Run once after creating the first admin account. Replace the UUID with auth.users.id.
-- insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-000000000000');

create or replace function public.find_nearby_products(p_lat double precision, p_lng double precision, p_radius_meters integer default 25000)
returns table (
  id uuid, shop_id uuid, name text, description text, category text, price numeric, price_type text,
  image_url text, in_stock boolean, is_active boolean, stock_confirmed_at timestamptz,
  shop_name text, shop_area text, shop_address text, shop_whatsapp text, shop_phone text,
  shop_verified boolean, distance_meters double precision
)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.shop_id, p.name, p.description, p.category, p.price, p.price_type, p.image_url,
         p.in_stock, p.is_active, p.stock_confirmed_at, s.name, s.area, s.address, s.whatsapp, s.phone,
         (s.verified_at is not null), extensions.st_distance(s.location,
           extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography)
  from public.products p join public.shops s on s.id = p.shop_id
  where p.is_active and p.in_stock and s.is_published and s.review_status = 'approved'
    and s.location is not null
    and p_lat between -90 and 90 and p_lng between -180 and 180
    and extensions.st_dwithin(s.location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      least(greatest(p_radius_meters, 1000), 100000))
  order by distance_meters asc, p.stock_confirmed_at desc
  limit 200;
$$;
grant execute on function public.find_nearby_products(double precision, double precision, integer) to anon, authenticated;
