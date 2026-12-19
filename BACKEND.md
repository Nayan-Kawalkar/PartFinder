# PartFinder — Backend Plan

> Owner: Backend dev · See [`PLAN.md`](./PLAN.md) for the overall plan and [`AI_ML.md`](./AI_ML.md) for the AI pieces called from these routes.

## 1. Overview
- **Runtime:** Next.js API routes (Route Handlers) on Vercel Hobby, Node runtime
- **Database:** Supabase Postgres with the `postgis` and `vector` extensions
- **Storage:** Supabase Storage bucket `part-photos` (private, signed URLs)
- **Auth:** Supabase Auth + Row Level Security (RLS)
- **Realtime:** Supabase Realtime on `requests` and `responses`
- **Messaging:** Telegram Bot API (webhook → `/api/telegram`) behind a `notify()` interface

```mermaid
flowchart LR
    C[Clients] --> R[API routes]
    R --> DB[(Postgres + PostGIS + pgvector)]
    R --> S[Storage]
    R --> G[Gemini]
    R --> T[Telegram]
    T -- webhook --> R
    DB -- Realtime --> C
```

## 2. Supabase setup
1. Create a project (choose the Mumbai region `ap-south-1` for low latency, if available)
2. Database → Extensions → enable `postgis`, `vector`, `pg_trgm` (fuzzy part-number search)
3. Storage → create a private bucket `part-photos`
4. Database → Replication → add `requests` and `responses` to the `supabase_realtime` publication
5. Use the Supabase CLI with migrations in `supabase/migrations/`

## 3. Schema (SQL)

> **Built.** The real schema is in [`supabase/migrations/`](supabase/migrations/), and it wins wherever it differs from the plan below. Main differences: distance is plain SQL instead of PostGIS, substitutes come from the rules in `backend/ai/substitutes.ts` instead of embeddings, a request counts as expired after 30 minutes without a timer, the second wave (BR-16) is sent when the factory's app next asks for its requests instead of by `pg_cron`, admins are the emails in `ADMIN_EMAILS` instead of a `role` column, and only the backend can reach the database (Row Level Security on, no policies). Telegram is not built: add its columns in a new migration file.
```sql
create extension if not exists postgis;
create extension if not exists vector;
create extension if not exists pg_trgm;

-- users
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('engineer','seller','admin')),
  full_name text,
  phone text,
  factory_id uuid,
  seller_id uuid,
  created_at timestamptz default now()
);

create table factories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text,
  location geography(Point, 4326) not null,
  downtime_cost_per_hour int default 5000,
  created_at timestamptz default now()
);

create table sellers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text check (type in ('dealer','repair_shop','factory')),
  phone text,
  telegram_chat_id bigint,
  area text,
  location geography(Point, 4326) not null,
  verified boolean default false,
  rating numeric(2,1) default 4.0,
  completed_orders int default 0,          -- trust signal
  avg_response_seconds int,                -- trust signal
  categories text[] default '{}',          -- for "ask nearby" (who might have it)
  factory_id uuid,                         -- set when this seller is a factory offering spares
  created_at timestamptz default now()
);
create index sellers_location_idx on sellers using gist (location);

create table parts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,            -- 'ball_bearing','contactor','v_belt',...
  brand text,
  part_number text,
  specs jsonb not null default '{}', -- normalized keys, see AI_ML.md
  spec_text text,                    -- human-readable text used for the embedding
  embedding vector(768),
  image_url text
);
create index parts_pn_trgm on parts using gin (part_number gin_trgm_ops);
create index parts_embedding_idx on parts using hnsw (embedding vector_cosine_ops);

create table inventory (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references sellers on delete cascade,
  part_id uuid references parts on delete cascade,
  qty int not null default 0,
  price int,                          -- INR; null = "call / lend / swap"
  condition text default 'new' check (condition in ('new','used','refurbished')),
  min_keep int default 0,             -- factory spares: never offer below this
  available_to_others boolean default true,
  free_text text,                     -- raw name when the row didn't match the catalog (part_id null)
  source text default 'manual' check (source in ('manual','spreadsheet','photo','telegram')),
  updated_at timestamptz default now(),
  unique (seller_id, part_id)
);
-- note: make part_id nullable so unmatched imported rows can be kept (BR-18)
create index inventory_free_text_trgm on inventory using gin (free_text gin_trgm_ops);

create table machines (
  id uuid primary key default gen_random_uuid(),
  factory_id uuid references factories on delete cascade,
  name text, model text, qr_code text unique
);
create table machine_parts (
  machine_id uuid references machines on delete cascade,
  part_id uuid references parts on delete cascade,
  primary key (machine_id, part_id)
);

create table requests (
  id uuid primary key default gen_random_uuid(),
  factory_id uuid references factories,
  part_id uuid references parts,
  allow_substitutes boolean default true,
  photo_path text,
  urgency text default 'high',
  radius_m int default 5000,
  status text not null default 'open'
    check (status in ('open','accepted','delivered','expired','cancelled')),
  accepted_seller_id uuid references sellers,
  breakdown_started_at timestamptz,
  created_at timestamptz default now(),
  accepted_at timestamptz,
  resolved_at timestamptz
);

create table responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references requests on delete cascade,
  seller_id uuid references sellers,
  status text check (status in ('notified','viewed','accepted','declined','too_late')),
  price int, eta_minutes int,
  fulfilment text check (fulfilment in ('deliver','pickup')),
  wave int default 1,                 -- 1 = listed stock, 2 = ask nearby / second wave
  telegram_message_id bigint,
  created_at timestamptz default now(),
  unique (request_id, seller_id)
);

create table ai_cache (
  image_hash text primary key,
  result jsonb not null,
  created_at timestamptz default now()
);
```

## 4. Database functions (RPC)

### 4.1 Nearby sellers with stock
```sql
create or replace function nearby_stock(
  p_part_ids uuid[], p_lat double precision, p_lng double precision, p_radius_m int default 5000
) returns table (
  seller_id uuid, seller_name text, seller_type text, phone text,
  part_id uuid, qty int, price int, distance_m double precision,
  lat double precision, lng double precision, updated_at timestamptz
) language sql stable as $$
  select s.id, s.name, s.type, s.phone, i.part_id, i.qty, i.price,
         st_distance(s.location, st_makepoint(p_lng, p_lat)::geography) as distance_m,
         st_y(s.location::geometry), st_x(s.location::geometry), i.updated_at
  from inventory i
  join sellers s on s.id = i.seller_id
  where i.part_id = any(p_part_ids)
    and i.qty > 0
    and st_dwithin(s.location, st_makepoint(p_lng, p_lat)::geography, p_radius_m)
  order by distance_m asc, i.price asc nulls last;
$$;
```
> ⚠️ `st_makepoint` takes **(lng, lat)** in that order. This is the most common bug.

### 4.2 Similar parts (substitute candidates)
```sql
create or replace function similar_parts(p_part_id uuid, p_limit int default 10)
returns table (id uuid, name text, brand text, part_number text, specs jsonb, similarity float)
language sql stable as $$
  select p.id, p.name, p.brand, p.part_number, p.specs,
         1 - (p.embedding <=> (select embedding from parts where id = p_part_id)) as similarity
  from parts p
  where p.id <> p_part_id
    and p.category = (select category from parts where id = p_part_id)
  order by p.embedding <=> (select embedding from parts where id = p_part_id)
  limit p_limit;
$$;
```
The rule-based safety check on these candidates runs in TypeScript (`lib/ai/substitutes.ts`, see `AI_ML.md`).

### 4.3 Accept a request atomically (first seller wins)
```sql
create or replace function accept_request(p_request_id uuid, p_seller_id uuid, p_price int, p_eta int)
returns boolean language plpgsql as $$
declare won boolean;
begin
  update requests
     set status = 'accepted', accepted_seller_id = p_seller_id, accepted_at = now()
   where id = p_request_id and status = 'open';
  won := found;
  update responses
     set status = case when won then 'accepted' else 'too_late' end,
         price = p_price, eta_minutes = p_eta
   where request_id = p_request_id and seller_id = p_seller_id;
  return won;
end $$;
```
If two sellers tap Accept at the same moment, Postgres row locking makes sure only one `UPDATE` matches `status = 'open'`.

## 5. API contract

All responses are JSON. Errors use `{ "error": { "code": "STRING", "message": "..." } }`.

### `POST /api/identify`
Identify a part from a photo, text or audio.
```jsonc
// request (multipart/form-data)
{ "image": <file>?, "text": "6205 bearing"?, "audio": <file>? }
// response 200
{
  "identifyId": "uuid",
  "best": { "partId": "uuid|null", "category": "ball_bearing", "brand": "SKF",
            "partNumber": "6205-2RS", "specs": { "inner_dia_mm": 25, "outer_dia_mm": 52, "width_mm": 15 },
            "confidence": 0.91 },
  "alternatives": [ { "partId": "uuid", "partNumber": "6205-ZZ", "confidence": 0.62 } ],
  "photoPath": "part-photos/…jpg",
  "source": "gemini|cache|ocr_fallback"
}
```

### `GET /api/search?partId=&lat=&lng=&radius=5000&substitutes=true`
```jsonc
{
  "part": { "id": "uuid", "name": "Deep groove ball bearing 6205-2RS", "specs": {…} },
  "exact": [ { "sellerId": "uuid", "name": "Sharma Bearings", "type": "dealer",
               "distanceM": 1200, "qty": 12, "price": 180, "lat": 21.1, "lng": 79.0,
               "phone": "+91…", "updatedAt": "…" } ],
  "substitutes": [ { "part": {…}, "matchReasons": ["inner_dia_mm 25 = 25", "…"],
                     "warnings": ["Different seal type (ZZ vs 2RS)"], "sellers": [ … ] } ]
}
```
`GET /api/search?q=6205` → part-number autocomplete (trigram).

### `POST /api/request`
```jsonc
// request
{ "partId": "uuid", "allowSubstitutes": true, "radiusM": 5000, "breakdownStartedAt": "ISO" }
// response 201
{ "requestId": "uuid", "notifiedSellers": 6 }
```

### `POST /api/request/:id/received` → marks the request delivered, returns `{ downtimeMinutes, savedInr }`

### `POST /api/telegram` (webhook, called by Telegram)
Checks the `X-Telegram-Bot-Api-Secret-Token` header. Handles:
- `/start <sellerLinkToken>` → links `telegram_chat_id` to the seller
- `callback_query` `accept:<requestId>` / `decline:<requestId>`
- Photo / voice messages → stock listing (see `AI_ML.md §5`)

### `GET/POST/PATCH /api/inventory` → seller CRUD (RLS limits each seller to their own rows)
### `POST /api/inventory/extract` → photo/voice → proposed rows (not saved until confirmed)
### `POST /api/inventory/import/preview` → upload Excel/CSV → `{ columnMapping, rows: [{raw, match: {partId|null, status: matched|check|unknown}, qty, price, condition}] }`
### `POST /api/inventory/import/commit` → `{ columnMapping, rows }` → saves rows (unmatched rows saved with `free_text`)
Parse files with SheetJS (`xlsx` npm package, free). Column mapping and row matching come from `AI_ML.md §7b`.

### "Ask nearby" in `/api/request`
After alerting sellers with listed stock (wave 1), also alert up to 10 nearby sellers whose `categories` include the part's category and who didn't list it, with "Do you have this?" + **[I have it] [No]**. A `pg_cron` job sends wave 2 after 10 min with no accept (APP_SPEC BR-16).
### `GET /api/machines/:qr` → machine + parts list
### `GET /api/stats/heatmap` → request counts grouped by area and category

## 6. Request flow: implementation outline
```ts
// app/api/request/route.ts
export async function POST(req: Request) {
  const user = await requireUser(req);                       // Supabase auth
  const body = RequestSchema.parse(await req.json());        // zod
  const factory = await getFactory(user.factory_id);

  const { data: request } = await admin.from('requests').insert({
    factory_id: factory.id, part_id: body.partId, allow_substitutes: body.allowSubstitutes,
    radius_m: body.radiusM, breakdown_started_at: body.breakdownStartedAt,
  }).select().single();

  const partIds = [body.partId, ...(body.allowSubstitutes ? await safeSubstituteIds(body.partId) : [])];
  const { data: stock } = await admin.rpc('nearby_stock', {
    p_part_ids: partIds, p_lat: factory.lat, p_lng: factory.lng, p_radius_m: body.radiusM,
  });

  const sellers = uniqueBy(stock, 'seller_id').slice(0, 10);
  await Promise.allSettled(sellers.map(s => notify.urgentRequest(s, request, factory)));
  return Response.json({ requestId: request.id, notifiedSellers: sellers.length }, { status: 201 });
}
```

## 7. Notifications (`lib/notify/`)
```ts
export interface Notifier {
  urgentRequest(seller: Seller, request: Request, factory: Factory): Promise<void>;
  confirm(seller: Seller, text: string): Promise<void>;
}
export const notify: Notifier = telegramNotifier;   // swap to whatsappNotifier later
```

**Telegram message**
```
🚨 URGENT PART REQUEST
Part: SKF 6205-2RS ball bearing (or equivalent)
Factory: Hingna MIDC · 1.2 km away
Machine stopped 12 min ago
[✅ Accept]  [❌ Decline]
```
Use `sendMessage` with `reply_markup.inline_keyboard` and `callback_data: "accept:<requestId>"` (max 64 bytes). On accept, call `answerCallbackQuery`, then edit the message to "✅ Confirmed — deliver to …" or "⏱️ Already taken".

**Webhook setup (once):**
```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=<APP_URL>/api/telegram&secret_token=<SECRET>
```

**Seller onboarding:** the dashboard "Connect Telegram" button opens `https://t.me/<BotName>?start=<signedToken>`. The webhook reads the token and saves the `chat_id`.

## 8. Security
- **RLS on every table.** Examples:
  - `inventory`: sellers can `select/insert/update` only `where seller_id = (select seller_id from profiles where id = auth.uid())`; engineers can `select` all
  - `requests`: engineers see their own factory's requests; sellers see requests they were notified about (through `responses`)
- **Service role key** used only in server routes, never in the browser
- **Zod validation** on every request body
- **Webhook secret** check on `/api/telegram`
- **Rate limits:** identify ≤ 10/min per user (simple counter table or Upstash free tier)
- **File uploads:** only image/audio MIME types, max 5 MB, re-encoded/compressed on the client
- **Signed URLs** for photos (time-limited)

## 9. Background jobs (free)
- **Expire requests:** a Supabase `pg_cron` job every 5 min sets `status='expired'` for open requests older than 30 min. Alternatively, a Vercel Cron job (Hobby limits apply).
- **Stale stock nudge:** daily Telegram message to sellers whose stock hasn't been updated in more than 7 days.

## 10. Seed data (`supabase/seed/seed.ts`)
- `parts.json`: about 100 parts: bearings (6200–6210 series, 2RS/ZZ), V-belts (A/B section), contactors, relays, MCBs, couplings, oil seals, proximity sensors, limit switches
- `sellers.json`: about 20 sellers at real coordinates around Hingna MIDC, Butibori MIDC, Kalamna, Wadi, Gandhibagh (made-up names)
- 3 factories, 6 machines with QR codes and parts lists
- Random inventory (some parts deliberately out of stock nearby, so the substitute demo works)
- Script: `npm run seed` → truncate + insert + generate embeddings (calls the AI module)

## 11. Testing
- **Unit:** substitute rules, zod schemas, notify formatting (Vitest)
- **SQL:** run `nearby_stock` with known coordinates; check the order and the radius
- **Race test:** fire 2 accepts in parallel → exactly 1 `true`
- **E2E (stretch):** Playwright: scan → confirm → request → simulated accept → status updates

## 12. Build order
1. Supabase project, extensions, schema migration, RLS policies
2. Seed script (without embeddings first)
3. `/api/search` + `nearby_stock` RPC (lets the frontend use real data early)
4. Telegram bot: webhook, `/start` linking, accept/decline, `accept_request` RPC
5. `/api/request` + Realtime publication
6. `/api/identify` (with the AI dev) + `ai_cache`
7. Inventory CRUD + extract
8. Machines/QR, heatmap stats, cron jobs
