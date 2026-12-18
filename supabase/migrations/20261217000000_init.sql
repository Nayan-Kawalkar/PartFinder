-- PartFinder database. Run the whole file once: Supabase dashboard > SQL Editor > New query > paste > Run.
-- It is one transaction, so if anything fails, nothing is changed.
--
-- Only the backend (secret key) can use these tables. Row Level Security is on with no policies,
-- so the public key gets nothing, even if someone copies it from the website.
-- Telegram is not here on purpose. It can add its own columns in a later migration.
begin;

-- ---------- People and places ----------

create table public.factories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text not null,
  address text not null,
  contact_name text not null,
  phone text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  downtime_cost_per_hour int not null default 5000,
  typical_wait_hours int not null default 24,
  created_at timestamptz not null default now()
);

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('dealer', 'repair_shop', 'factory')),
  area text not null,
  address text not null,
  phone text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  verified boolean not null default false, -- switched on by hand after checking the shop
  completed_orders int not null default 0,
  avg_response_minutes int,
  categories text[] not null default '{}',
  -- Set when this row is a factory's own spare stock (Epic H). It shows in search, but gets no alerts: nobody could answer them.
  factory_id uuid unique references public.factories on delete cascade,
  created_at timestamptz not null default now()
);

-- One login can hold a factory, a shop, or both.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  factory_id uuid references public.factories on delete set null,
  seller_id uuid references public.sellers on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Parts, stock, machines ----------

create table public.parts (
  id text primary key,
  name text not null,
  category text not null check (category in ('ball_bearing', 'v_belt', 'contactor', 'mcb', 'proximity_sensor', 'oil_seal')),
  brand text not null,
  part_number text not null,
  specs jsonb not null default '{}',
  image_url text,
  unique (brand, part_number)
);

create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers on delete cascade,
  part_id text references public.parts on delete cascade,
  free_text text, -- kept when an imported row is not in the catalogue (BR-18)
  qty int not null check (qty >= 0),
  price int check (price > 0), -- whole rupees. Empty = call, lend or swap
  condition text not null default 'new' check (condition in ('new', 'used', 'refurbished')),
  min_keep int not null default 0 check (min_keep >= 0),
  available_to_others boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (seller_id, part_id),
  unique (seller_id, free_text), -- importing the same sheet again updates its rows
  check (part_id is not null or free_text is not null)
);
create index inventory_part_idx on public.inventory (part_id);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  factory_id uuid not null references public.factories on delete cascade,
  name text not null,
  model text not null,
  location text not null,
  created_at timestamptz not null default now()
);
create index machines_factory_idx on public.machines (factory_id);

create table public.machine_parts (
  machine_id uuid not null references public.machines on delete cascade,
  part_id text not null references public.parts on delete cascade,
  position int not null default 0,
  primary key (machine_id, part_id)
);

-- ---------- Photos and the AI ----------

-- One scanned photo and what it was matched to.
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  result jsonb not null,
  photo_path text not null,
  created_at timestamptz not null default now()
);

-- What the AI read in a photo, so the same photo is never sent twice.
create table public.ai_cache (
  image_hash text primary key,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table public.ai_usage (
  day date primary key,
  calls int not null
);

-- ---------- Urgent requests ----------

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  factory_id uuid not null references public.factories on delete cascade,
  created_by uuid references auth.users on delete set null,
  part_id text references public.parts,
  description text,
  photo_id uuid references public.scans on delete set null,
  machine_id uuid references public.machines on delete set null,
  allow_substitutes boolean not null default true,
  radius_m int not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'delivered', 'expired', 'cancelled')),
  accepted_seller_id uuid references public.sellers on delete set null,
  breakdown_started_at timestamptz not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  resolved_at timestamptz,
  check (part_id is not null or description is not null)
);
create index requests_factory_idx on public.requests (factory_id, created_at desc);
-- One running request per factory and part (BR-5). The database enforces it, so a double tap cannot alert everyone twice.
create unique index requests_one_running on public.requests (factory_id, part_id) where status in ('open', 'accepted');

-- One row per alerted seller.
create table public.responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests on delete cascade,
  seller_id uuid not null references public.sellers on delete cascade,
  kind text not null check (kind in ('listed', 'ask')),
  status text not null default 'notified' check (status in ('notified', 'viewed', 'accepted', 'declined', 'too_late')),
  offered_part_id text references public.parts,
  condition text check (condition in ('new', 'used', 'refurbished')),
  price int check (price > 0),
  eta_minutes int,
  fulfilment text check (fulfilment in ('deliver', 'pickup')),
  distance_m int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, seller_id)
);
create index responses_seller_idx on public.responses (seller_id, created_at desc);

-- ---------- Functions ----------

-- Straight-line distance in metres. Plain SQL is fast enough for thousands of shops; move to PostGIS after that.
create function public.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns int language sql immutable set search_path = '' as $$
  select round(12742000 * asin(sqrt(least(1,
    sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2
  ))))::int;
$$;

-- Shops that list any of these parts, closest first. Never offers the kept minimum (BR-15) or stock older than 30 days (BR-10).
create function public.nearby_stock(p_parts text[], p_lat double precision, p_lng double precision, p_radius int, p_factory uuid)
returns table (
  part_id text, qty int, price int, condition text, updated_at timestamptz, distance_m int, seller_id uuid, factory_id uuid, name text, type text,
  area text, phone text, lat double precision, lng double precision, verified boolean, completed_orders int, avg_response_minutes int
)
language sql stable set search_path = '' as $$
  select i.part_id, i.qty - i.min_keep, i.price, i.condition, i.updated_at, d.m, s.id, s.factory_id, s.name, s.type,
    s.area, s.phone, s.lat, s.lng, s.verified, s.completed_orders, s.avg_response_minutes
  from public.inventory i
  join public.sellers s on s.id = i.seller_id
  cross join lateral (select public.distance_m(p_lat, p_lng, s.lat, s.lng) as m) d
  where i.part_id = any (p_parts) and i.available_to_others and i.qty > i.min_keep
    and i.updated_at > now() - interval '30 days' and d.m <= p_radius
    and s.factory_id is distinct from p_factory
  order by d.m, i.price nulls last;
$$;

-- Shops to ask "do you have this?", closest first. A shop that has not said what it sells is asked about everything.
create function public.nearby_shops(p_category text, p_lat double precision, p_lng double precision, p_radius int)
returns table (id uuid, distance_m int)
language sql stable set search_path = '' as $$
  select s.id, d.m
  from public.sellers s
  cross join lateral (select public.distance_m(p_lat, p_lng, s.lat, s.lng) as m) d
  where s.factory_id is null and d.m <= p_radius
    and (p_category is null or p_category = any (s.categories) or s.categories = '{}'
      or exists (select 1 from public.inventory i join public.parts p on p.id = i.part_id where i.seller_id = s.id and p.category = p_category))
  order by d.m;
$$;

-- Saves a request and its alerts together. If the same part is already running, it returns that request instead (BR-5).
create function public.create_request(p_factory uuid, p_user uuid, p_request jsonb, p_targets jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  update public.requests set status = 'expired'
  where factory_id = p_factory and status = 'open' and created_at <= now() - interval '30 minutes';

  insert into public.requests (factory_id, created_by, part_id, description, photo_id, machine_id, allow_substitutes, radius_m, breakdown_started_at)
  select p_factory, p_user, r.part_id, r.description, r.photo_id, r.machine_id, r.allow_substitutes, r.radius_m, r.breakdown_started_at
  from jsonb_populate_record(null::public.requests, p_request) r
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    select id into strict v_id from public.requests
    where factory_id = p_factory and part_id = p_request ->> 'part_id' and status in ('open', 'accepted');
    return jsonb_build_object('requestId', v_id, 'existing', true,
      'notifiedSellers', (select count(*) from public.responses where request_id = v_id));
  end if;

  insert into public.responses (request_id, seller_id, kind, offered_part_id, condition, price, distance_m)
  select v_id, t.seller_id, t.kind, t.offered_part_id, t.condition, t.price, t.distance_m
  from jsonb_populate_recordset(null::public.responses, p_targets) t;
  return jsonb_build_object('requestId', v_id, 'notifiedSellers', jsonb_array_length(p_targets));
end;
$$;

-- First seller wins (BR-3). The update locks the row, so a second seller waits, then finds it already taken.
create function public.accept_request(p_request uuid, p_seller uuid, p_price int, p_eta int, p_fulfilment text)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_part text;
begin
  update public.requests set status = 'accepted', accepted_seller_id = p_seller, accepted_at = now()
  where id = p_request and status = 'open' and created_at > now() - interval '30 minutes'
    and exists (select 1 from public.responses where request_id = p_request and seller_id = p_seller)
  returning part_id into v_part;

  if not found then
    update public.responses set status = 'too_late', updated_at = now()
    where request_id = p_request and seller_id = p_seller and status in ('notified', 'viewed');
    -- A second tap by the winner is still a win.
    return exists (select 1 from public.requests where id = p_request and accepted_seller_id = p_seller and status in ('accepted', 'delivered'));
  end if;

  update public.responses
  set status = 'accepted', price = p_price, eta_minutes = p_eta, fulfilment = p_fulfilment,
      offered_part_id = coalesce(offered_part_id, v_part), condition = coalesce(condition, 'new'), updated_at = now()
  where request_id = p_request and seller_id = p_seller;
  return true;
end;
$$;

-- Adds a factory to a login. Safe to call twice: the second call returns the first factory.
create function public.create_factory(p_user uuid, p jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.profiles (id) values (p_user) on conflict do nothing;
  select factory_id into v_id from public.profiles where id = p_user for update;
  if v_id is null then
    insert into public.factories (name, area, address, contact_name, phone, lat, lng, downtime_cost_per_hour, typical_wait_hours)
    select f.name, f.area, f.address, f.contact_name, f.phone, f.lat, f.lng, f.downtime_cost_per_hour, f.typical_wait_hours
    from jsonb_populate_record(null::public.factories, p) f
    returning id into v_id;
    update public.profiles set factory_id = v_id where id = p_user;
  end if;
  return v_id;
end;
$$;

create function public.create_seller(p_user uuid, p jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.profiles (id) values (p_user) on conflict do nothing;
  select seller_id into v_id from public.profiles where id = p_user for update;
  if v_id is null then
    insert into public.sellers (name, type, area, address, phone, lat, lng)
    select s.name, s.type, s.area, s.address, s.phone, s.lat, s.lng
    from jsonb_populate_record(null::public.sellers, p) s
    returning id into v_id;
    update public.profiles set seller_id = v_id where id = p_user;
  end if;
  return v_id;
end;
$$;

-- Counts one photo against today's limit. False = the limit is used up.
create function public.count_ai_call(p_max int)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.ai_usage as u (day, calls) select current_date, 1 where p_max > 0
  on conflict (day) do update set calls = u.calls + 1 where u.calls < p_max;
  return found;
end;
$$;

-- ---------- Kept up to date by the database ----------

-- Every factory has a hidden shop for its own spares, with the factory's own details.
create function public.sync_factory_shop()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.sellers (factory_id, name, type, area, address, phone, lat, lng)
  values (new.id, new.name, 'factory', new.area, new.address, new.phone, new.lat, new.lng)
  on conflict (factory_id) do update
  set name = excluded.name, area = excluded.area, address = excluded.address, phone = excluded.phone, lat = excluded.lat, lng = excluded.lng;
  return null;
end;
$$;
create trigger factories_shop after insert or update on public.factories
  for each row execute function public.sync_factory_shop();

-- Average answering time: a moving average, so a shop that gets faster is seen to be faster.
create function public.count_answer()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_min numeric := greatest(1, extract(epoch from now() - new.created_at) / 60);
begin
  update public.sellers set avg_response_minutes = round(coalesce((avg_response_minutes * 9 + v_min) / 10, v_min)) where id = new.seller_id;
  return null;
end;
$$;
create trigger responses_answered after update of status on public.responses
  for each row when (old.status in ('notified', 'viewed') and new.status in ('accepted', 'declined'))
  execute function public.count_answer();

create function public.count_order()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.sellers set completed_orders = completed_orders + 1 where id = new.accepted_seller_id;
  return null;
end;
$$;
create trigger requests_delivered after update of status on public.requests
  for each row when (old.status = 'accepted' and new.status = 'delivered')
  execute function public.count_order();

-- ---------- Security ----------

alter table public.factories enable row level security;
alter table public.sellers enable row level security;
alter table public.profiles enable row level security;
alter table public.parts enable row level security;
alter table public.inventory enable row level security;
alter table public.machines enable row level security;
alter table public.machine_parts enable row level security;
alter table public.scans enable row level security;
alter table public.ai_cache enable row level security;
alter table public.ai_usage enable row level security;
alter table public.requests enable row level security;
alter table public.responses enable row level security;

revoke all on table
  public.factories, public.sellers, public.profiles, public.parts, public.inventory, public.machines, public.machine_parts,
  public.scans, public.ai_cache, public.ai_usage, public.requests, public.responses
from anon, authenticated;
grant select, insert, update, delete on table
  public.factories, public.sellers, public.profiles, public.parts, public.inventory, public.machines, public.machine_parts,
  public.scans, public.ai_cache, public.ai_usage, public.requests, public.responses
to service_role;

revoke execute on function
  public.distance_m, public.nearby_stock, public.nearby_shops, public.create_request, public.accept_request,
  public.create_factory, public.create_seller, public.count_ai_call, public.sync_factory_shop, public.count_answer,
  public.count_order
from public, anon, authenticated;
grant execute on function
  public.distance_m, public.nearby_stock, public.nearby_shops, public.create_request, public.accept_request,
  public.create_factory, public.create_seller, public.count_ai_call, public.sync_factory_shop, public.count_answer,
  public.count_order
to service_role;

-- Private folder for part photos. Only the backend can read or write it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('part-photos', 'part-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

commit;

select 'PartFinder database is ready' as result;
