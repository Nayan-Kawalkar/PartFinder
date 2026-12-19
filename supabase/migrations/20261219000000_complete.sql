-- The rest of the brief: a second wave of alerts, ratings, a per-minute photo limit, editing machines,
-- the shortage map and an event log for the pitch numbers. Run with `npm run db:migrate` in backend/.
-- It only adds. Nothing that exists is deleted, and it is one transaction, so a failure changes nothing.
begin;

-- ---------- Second wave of alerts (BR-16) ----------

alter table public.responses add column wave int not null default 1 check (wave in (1, 2));
alter table public.requests add column waves int not null default 1 check (waves in (1, 2));

-- Ten minutes without an accept: the next shops are alerted. Only once per request, even when two screens ask at the same moment,
-- because the update locks the row and the second caller then finds waves = 2.
create function public.send_next_wave(p_request uuid, p_targets jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  v_count int;
begin
  update public.requests set waves = 2
  where id = p_request and status = 'open' and waves = 1
    and created_at <= now() - interval '10 minutes' and created_at > now() - interval '30 minutes';
  if not found then
    return 0;
  end if;
  insert into public.responses (request_id, seller_id, kind, offered_part_id, condition, price, distance_m, wave)
  select p_request, t.seller_id, t.kind, t.offered_part_id, t.condition, t.price, t.distance_m, 2
  from jsonb_populate_recordset(null::public.responses, p_targets) t
  on conflict (request_id, seller_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------- Ratings (J3) ----------

-- One rating per delivered request, by the factory that received the part.
create table public.ratings (
  request_id uuid primary key references public.requests on delete cascade,
  seller_id uuid not null references public.sellers on delete cascade,
  stars int not null check (stars between 1 and 5),
  wrong_part boolean not null default false,
  created_at timestamptz not null default now()
);
create index ratings_seller_idx on public.ratings (seller_id);

alter table public.sellers
  add column rating numeric(2, 1),
  add column rating_count int not null default 0,
  -- Two "wrong or bad part" flags hide a shop from search and alerts until an admin looks. The admin page sets this back to 0.
  add column wrong_part_flags int not null default 0,
  add column hidden boolean not null default false;

create function public.count_rating()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.sellers s
  set rating = a.avg, rating_count = a.n,
      wrong_part_flags = s.wrong_part_flags + new.wrong_part::int,
      hidden = s.hidden or s.wrong_part_flags + new.wrong_part::int >= 2
  from (select round(avg(stars), 1) as avg, count(*)::int as n from public.ratings where seller_id = new.seller_id) a
  where s.id = new.seller_id;
  return null;
end;
$$;
create trigger ratings_counted after insert on public.ratings
  for each row execute function public.count_rating();

-- Search and "ask nearby" now leave out hidden shops, and search also returns the rating.
drop function public.nearby_stock(text[], double precision, double precision, int, uuid);
create function public.nearby_stock(p_parts text[], p_lat double precision, p_lng double precision, p_radius int, p_factory uuid)
returns table (
  part_id text, qty int, price int, condition text, updated_at timestamptz, distance_m int, seller_id uuid, factory_id uuid, name text, type text,
  area text, phone text, lat double precision, lng double precision, verified boolean, completed_orders int, avg_response_minutes int, rating numeric
)
language sql stable set search_path = '' as $$
  select i.part_id, i.qty - i.min_keep, i.price, i.condition, i.updated_at, d.m, s.id, s.factory_id, s.name, s.type,
    s.area, s.phone, s.lat, s.lng, s.verified, s.completed_orders, s.avg_response_minutes, s.rating
  from public.inventory i
  join public.sellers s on s.id = i.seller_id
  cross join lateral (select public.distance_m(p_lat, p_lng, s.lat, s.lng) as m) d
  where i.part_id = any (p_parts) and i.available_to_others and i.qty > i.min_keep
    and i.updated_at > now() - interval '30 days' and d.m <= p_radius
    and s.factory_id is distinct from p_factory and not s.hidden
  order by d.m, i.price nulls last;
$$;

drop function public.nearby_shops(text, double precision, double precision, int);
create function public.nearby_shops(p_category text, p_lat double precision, p_lng double precision, p_radius int)
returns table (id uuid, distance_m int)
language sql stable set search_path = '' as $$
  select s.id, d.m
  from public.sellers s
  cross join lateral (select public.distance_m(p_lat, p_lng, s.lat, s.lng) as m) d
  where s.factory_id is null and not s.hidden and d.m <= p_radius
    and (p_category is null or p_category = any (s.categories) or s.categories = '{}'
      or exists (select 1 from public.inventory i join public.parts p on p.id = i.part_id where i.seller_id = s.id and p.category = p_category))
  order by d.m;
$$;

-- ---------- Photos: at most a few a minute per person (BACKEND.md section 8) ----------

create table public.scan_minutes (
  user_id uuid not null references auth.users on delete cascade,
  minute timestamptz not null,
  calls int not null,
  primary key (user_id, minute)
);

-- Counts one photo for this person in this minute. False = too many this minute.
create function public.count_scan(p_user uuid, p_max int)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.scan_minutes as m (user_id, minute, calls) values (p_user, date_trunc('minute', now()), 1)
  on conflict (user_id, minute) do update set calls = m.calls + 1 where m.calls < p_max;
  if not found then
    return false;
  end if;
  delete from public.scan_minutes where user_id = p_user and minute < now() - interval '1 hour';
  return true;
end;
$$;

-- ---------- Machines (F1) ----------

-- Adds a machine, or changes one and replaces its parts list, in one go. Null p_id = a new machine.
-- Returns null when the machine is not this factory's.
create function public.save_machine(p_factory uuid, p_id uuid, p jsonb, p_parts text[])
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  if v_id is null then
    insert into public.machines (factory_id, name, model, location)
    values (p_factory, p ->> 'name', p ->> 'model', p ->> 'location')
    returning id into v_id;
  else
    update public.machines set name = p ->> 'name', model = p ->> 'model', location = p ->> 'location'
    where id = v_id and factory_id = p_factory;
    if not found then
      return null;
    end if;
    delete from public.machine_parts where machine_id = v_id;
  end if;
  insert into public.machine_parts (machine_id, part_id, position)
  select v_id, x.part, x.n - 1 from unnest(p_parts) with ordinality as x(part, n);
  return v_id;
end;
$$;

-- ---------- Shortage map (G1) ----------

-- Requests per industrial area and part type. Parts that are not in the catalogue count as "other".
create function public.shortage_map(p_since timestamptz, p_category text)
returns table (area text, category text, requests int, lat double precision, lng double precision)
language sql stable set search_path = '' as $$
  select f.area, coalesce(p.category, 'other'), count(*)::int, avg(f.lat), avg(f.lng)
  from public.requests r
  join public.factories f on f.id = r.factory_id
  left join public.parts p on p.id = r.part_id
  where r.created_at >= p_since and (p_category is null or p.category = p_category)
  group by f.area, coalesce(p.category, 'other')
  order by 3 desc, 1;
$$;

-- ---------- Event log for the pitch numbers (APP_SPEC section 11) ----------

create table public.events (
  id bigint generated always as identity primary key,
  name text not null,
  user_id uuid references auth.users on delete set null,
  props jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index events_name_idx on public.events (name, created_at desc);

-- ---------- Security: the same rules as the first file ----------

alter table public.ratings enable row level security;
alter table public.scan_minutes enable row level security;
alter table public.events enable row level security;

revoke all on table public.ratings, public.scan_minutes, public.events from anon, authenticated;
grant select, insert, update, delete on table public.ratings, public.scan_minutes, public.events to service_role;

revoke execute on function
  public.send_next_wave, public.count_rating, public.nearby_stock, public.nearby_shops, public.count_scan, public.save_machine, public.shortage_map
from public, anon, authenticated;
grant execute on function
  public.send_next_wave, public.count_rating, public.nearby_stock, public.nearby_shops, public.count_scan, public.save_machine, public.shortage_map
to service_role;

commit;
