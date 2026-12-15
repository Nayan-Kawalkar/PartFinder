# PartFinder — Master Architecture & Working Plan

> **Vidarbha Junction Hackathon 2027 · Problem 02: The Missing Spare Part**
> *How can factories find the right spare part nearby and get production running again?*

**PartFinder** (working name) is a platform that connects factories to nearby dealers, repair shops and other factories that have a spare part in stock. AI identifies the part from a photo, a QR code or a part number, finds safe substitutes, and sends an urgent request to sellers within a few kilometres. The goal is to cut machine downtime from **days to minutes**.

Related files (suggested reading order for a new team member):
1. [`APP_SPEC.md`](./APP_SPEC.md): **start here.** Users, permissions, user stories with acceptance criteria, screen-by-screen spec, business rules, messages, edge cases
2. [`GETTING_STARTED.md`](./GETTING_STARTED.md): accounts, local setup, scripts, team workflow, code conventions, troubleshooting, handover notes
3. [`TEAM_PLAN.md`](./TEAM_PLAN.md): who does what in a 2-person team, day-by-day build plan, checkpoints, what to cut if behind
4. This file (`PLAN.md`): architecture and the overall plan

Technical files by area:
- [`FRONTEND.md`](./FRONTEND.md): PWA, screens, components, UI states
- [`BACKEND.md`](./BACKEND.md): database, API routes, Telegram bot, security
- [`AI_ML.md`](./AI_ML.md): part identification, substitute matching, seller stock listing, voice

---

## 1. Problem

| Fact | Effect |
|---|---|
| One broken part (bearing, contactor, belt, sensor) can stop a whole production line | Every hour of downtime loses money |
| The part often exists nearby, at a dealer, a repair shop or another factory | But nobody knows where, because stock is not listed anywhere |
| Engineers find parts by phone calls, WhatsApp groups and visiting markets | This takes hours or days |
| Engineers often don't know the exact part number | The wrong part is ordered and more time is lost |

**Target users**
1. **Factory maintenance engineer.** Needs the part fast. Uses a phone on the shop floor.
2. **Seller.** A spare-part dealer, repair shop, or another factory with idle stock. Wants more orders without extra effort.
3. **Factory owner or manager.** Cares about downtime cost and wants a record of what happened.

**Pilot area:** Nagpur industrial areas (Hingna MIDC, Butibori MIDC, MIHAN, Kalamna, Wadi) and the Gandhibagh market for spares.

### Official problem statement (summary)
> Spare parts exist in the local industrial ecosystem, but there is no fast, trusted way to find them, so lines wait days for a part that is available nearby. **How can we help a factory quickly find the part it needs from nearby factories, dealers or repair shops, so that downtime is cut?**
>
> Keep in mind: (1) many small factories keep stock on paper or basic spreadsheets, so the solution must work with **imperfect data**; (2) **urgency** matters, from request to delivery; (3) show how it could **start with a handful of factories in one industrial area and then grow**.

### How PartFinder answers each point
| Problem statement says | PartFinder feature |
|---|---|
| Part is often **unused in a nearby factory's stores** | **Factory spare stock**: every factory can also list idle spares; factories appear on the map next to dealers and repair shops |
| "The one that has it **doesn't know anyone needs it**" | **Ask nearby** broadcast: urgent requests also reach factories and shops that *might* have the part, even if they never listed it; one tap "I have it" |
| No **fast** way | Photo/QR → AI identify → map → Telegram alert in seconds; first seller to accept wins; live status |
| No **trusted** way | Verified badge, completed-order count, response time, part condition (new / used / refurbished) shown up front, "check fit" warnings on substitutes |
| Stock records on **paper or basic spreadsheets** | Upload any Excel/CSV (AI maps messy columns), photo of a paper stock register → rows, text/voice on Telegram; fuzzy part-number matching; requests work even with no listed stock |
| **Urgency from request to delivery** | Seller picks *We deliver* or *Ready for pickup* + ETA; directions link; downtime meter measures request → part in hand |
| Maintenance **and procurement** teams | Engineer requests; price, ETA and seller details are visible to the factory admin/procurement on the request page; history for records |
| **Start small, then grow** | Pilot: 5 factories + 15 dealers/shops in Hingna MIDC → add Butibori, MIHAN → other Vidarbha clusters. Growth plan in §12b |

---

## 2. Solution in one line

> **Photo or QR → AI identifies the part → nearby stock on a map → one-tap urgent request → first seller accepts → production restarts.**

### Core features (MVP)
1. **Identify the part** from a photo (AI vision + OCR), a QR "Machine Passport", or a typed part number
2. **Confirm screen** with a confidence score and the top 3 guesses (a person confirms the AI's answer)
3. **Nearby stock search** on a map, sorted by distance, price and stock
4. **AI substitutes** when the exact part is not available (spec-safe, checked by rules)
5. **Urgent request broadcast** to sellers within 5 km by Telegram, where the first seller to accept wins
6. **Live status** in the factory app (Supabase Realtime)
7. **Seller dashboard** to manage stock and requests
8. **Factory spare stock:** factories list idle spares and act as sellers too
9. **Messy-data import:** Excel/CSV with AI column mapping; photo of a paper register → stock rows
10. **Ask nearby:** requests also go to likely holders who never listed the part ("I have it" button)
11. **Trust signals:** verified badge, completed orders, response time, part condition

### Extra "wow" features (pick 2–3)
- 🏷️ **Machine Passport:** a QR sticker on each machine that opens its list of parts
- ⏱️ **Live downtime meter:** shows money lost so far (₹), and stops when the part is found
- 🗣️ **Voice search in Hindi or Marathi**
- 📊 **Shortage heatmap:** which parts are requested most, by area

### Future roadmap (pitch only)
Payments (UPI), delivery partners, failure prediction from maintenance logs, ERP integration, the official WhatsApp Business API.

---

## 3. Tech stack (all free)

| Layer | Choice | Notes |
|---|---|---|
| Frontend | **Next.js 14+ (App Router) + TypeScript + Tailwind** as a **PWA** | One codebase for the engineer's phone and the seller's web dashboard. No Play Store needed. |
| UI kit | shadcn/ui + lucide icons | Free, looks good quickly |
| Maps | **Leaflet + OpenStreetMap** (`react-leaflet`) | No API key, no billing |
| Backend | **Next.js API routes** on **Vercel Hobby** | Server-side keys, one deploy |
| Database | **Supabase Free**: Postgres + **PostGIS** + **pgvector** | Geo search and AI similarity in one database |
| File storage | Supabase Storage | Part photos |
| Auth | Supabase Auth (phone OTP or email magic link) | Row Level Security |
| Realtime | Supabase Realtime | Live request status |
| AI | **Gemini API free tier** (Flash model for vision; Gemini embedding model) | Structured JSON output |
| Backup OCR | Tesseract.js (in the browser) | Used if the AI quota runs out |
| Messaging | **Telegram Bot API** (free) + WhatsApp `wa.me` click-to-chat links | No per-message cost |
| QR | `qrcode` (generate) + `html5-qrcode` (scan) | Free npm packages |
| Repo / CI | GitHub + Vercel auto-deploy | Push to deploy |

**Free-tier limits to watch:**
- Supabase Free: 2 projects, 500 MB database, 1 GB storage. **Projects pause after about a week of inactivity**, so open the dashboard the day before the demo.
- Gemini free tier: limits are per project, and the daily limit resets at midnight Pacific (about 1:30 PM IST). Free-tier data may be used by Google, so use only demo data and plan to move to the paid tier for real factories.
- WhatsApp Business API is paid per message, so use Telegram for automatic alerts and `wa.me` links for manual WhatsApp contact.

---

## 4. System architecture

```mermaid
flowchart TB
    subgraph Clients
        PWA[Factory app - PWA<br/>engineer phone]
        SD[Seller dashboard<br/>Next.js web]
        TG[Telegram bot chat<br/>seller phone]
    end

    subgraph API[Next.js API routes - Vercel]
        ID[/api/identify/]
        SR[/api/search/]
        RQ[/api/request/]
        TW[/api/telegram webhook/]
        INV[/api/inventory/]
    end

    subgraph SB[Supabase]
        PG[(Postgres<br/>PostGIS + pgvector)]
        ST[Storage<br/>photos]
        RT[Realtime]
        AU[Auth + RLS]
    end

    GM[Gemini API<br/>vision + embeddings]
    TGAPI[Telegram Bot API]

    PWA --> ID & SR & RQ
    SD --> INV & RQ
    TG --> TGAPI --> TW
    ID --> GM
    ID --> ST
    SR --> PG
    RQ --> PG
    RQ --> TGAPI
    TW --> PG
    TW --> GM
    INV --> PG
    RT -. live status .-> PWA
    RT -. new requests .-> SD
```

**Rule:** client apps never call Gemini or Telegram directly. Everything goes through the API routes, so keys stay on the server and rules are enforced in one place. The one exception is Realtime, which pushes changes to clients and is protected by RLS.

---

## 5. End-to-end user workflow

```mermaid
flowchart TD
    A[Machine stops<br/>downtime meter starts] --> B[Engineer reports part<br/>QR / photo / part no.]
    B --> C[AI identifies part<br/>Gemini vision + OCR]
    C --> D{Confidence ≥ 0.7?}
    D -- No --> E[Show top 3 guesses<br/>engineer picks one]
    D -- Yes --> F[Engineer confirms]
    E --> F
    F --> G[Search stock within 5 km]
    G --> H{In stock nearby?}
    H -- No --> I[AI substitutes<br/>spec-safe matches]
    I --> J
    H -- Yes --> J[Sellers on map<br/>distance · price · stock]
    J --> K[Send urgent request]
    K --> L[Sellers get Telegram alert]
    L --> M[First seller accepts]
    M --> N[Part delivered<br/>meter stops, line restarts]
```

## 6. Urgent request: backend sequence

```mermaid
sequenceDiagram
    participant F as Factory app
    participant API as Next.js API
    participant DB as Supabase Postgres
    participant T as Telegram
    participant S as Seller

    F->>API: POST /api/request {part_id, urgency}
    API->>DB: INSERT request (status = open)
    API->>DB: find sellers within 5 km with stock
    DB-->>API: seller list
    API->>T: sendMessage + [Accept] [Decline]
    T->>S: alert
    S->>T: taps Accept
    T->>API: webhook /api/telegram
    API->>DB: UPDATE ... WHERE status = 'open' (atomic)
    alt first to accept
        DB-->>API: 1 row updated
        API->>T: "Order confirmed ✅"
        DB-->>F: Realtime: status = accepted
    else someone else already accepted
        DB-->>API: 0 rows updated
        API->>T: "Already taken"
    end
```

---

## 7. Data model (summary)

Full SQL is in [`BACKEND.md`](./BACKEND.md).

| Table | Purpose |
|---|---|
| `profiles` | Users (engineer, seller, admin) linked to Supabase Auth |
| `factories` | Factory name and location |
| `sellers` | Dealers, repair shops and factories that sell. Location and Telegram chat id |
| `parts` | Master catalog with specs (`jsonb`) and an `embedding vector` |
| `inventory` | Seller × part × quantity × price |
| `machines` | Machines in each factory, with a QR code |
| `machine_parts` | Bill of materials (parts per machine) |
| `requests` | Urgent requests: status and timing |
| `responses` | Seller responses: price and ETA |
| `ai_cache` | Cached AI results by image hash, to save quota |

---

## 8. Repository structure

```
partfinder/
├── app/
│   ├── (factory)/            # engineer PWA screens
│   │   ├── page.tsx          # home: report breakdown
│   │   ├── scan/             # QR + camera
│   │   ├── confirm/[id]/     # AI result + confirm
│   │   ├── results/[partId]/ # map + list + substitutes
│   │   └── request/[id]/     # live status + downtime meter
│   ├── (seller)/dashboard/   # seller web dashboard
│   ├── machines/[id]/        # machine passport page (QR target)
│   └── api/
│       ├── identify/route.ts
│       ├── search/route.ts
│       ├── request/route.ts
│       ├── telegram/route.ts
│       └── inventory/route.ts
├── components/               # UI components
├── lib/
│   ├── supabase/             # client + server clients
│   ├── ai/                   # gemini.ts, prompts.ts, schemas.ts, substitutes.ts
│   ├── notify/               # notify.ts (Telegram now, WhatsApp later)
│   └── geo.ts
├── supabase/
│   ├── migrations/           # SQL schema
│   └── seed/                 # seed.ts + parts.json + sellers.json
├── public/manifest.json      # PWA manifest + icons
├── docs/                     # PLAN.md, FRONTEND.md, BACKEND.md, AI_ML.md
└── .env.example
```

### Environment variables (`.env.example`)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only, never expose
GEMINI_API_KEY=                   # server only
TELEGRAM_BOT_TOKEN=               # server only
TELEGRAM_WEBHOOK_SECRET=          # random string, checks webhook calls are from Telegram
NEXT_PUBLIC_APP_URL=
```

---

## 9. Team roles (4 people)

> **Team of two?** Use [`TEAM_PLAN.md`](./TEAM_PLAN.md) instead of this section. It has the 2-person split, reduced scope and a day-by-day plan.

| Role | Owns | Main file |
|---|---|---|
| **Frontend dev** | PWA, screens, map, camera/QR, live status, design | `FRONTEND.md` |
| **Backend dev** | Schema, RPCs, API routes, Telegram bot, RLS, seed | `BACKEND.md` |
| **AI/ML dev** | Gemini prompts, JSON schemas, substitutes, stock-listing bot, voice, testing | `AI_ML.md` |
| **Product / pitch** (shared) | Seed data, talking to dealers, deck, demo script, video | `PLAN.md` |

**API contract first:** on day 1, agree on the request and response shapes in `BACKEND.md §5`. The frontend then builds against mock data while the backend is being built.

---

## 10. Timeline

| Phase | When | Deliverables |
|---|---|---|
| **0. Shortlisting (Round 01)** | Now | Problem framing, solution, architecture diagram, mockups, 1–2 interviews with dealers or engineers |
| **1. Foundation** | Days 1–3 | Repo, Next.js PWA shell, Supabase project, schema + seed, Vercel deploy, agreed API contract |
| **2. Core flow** | Days 4–8 | Identify → confirm → search → map → request → Telegram → live status |
| **3. AI depth + wow** | Days 9–12 | Substitutes, QR passport, downtime meter, stock listing by Telegram, voice |
| **4. Polish** | Last 2–3 days | **Feature freeze.** Bug fixes, loading and empty states, rehearse 10+ times, record a backup video |

### Definition of done for the MVP
- [ ] Photo of a bearing → correct part in under 5 s
- [ ] Map shows 3+ sellers with stock within 5 km
- [ ] Out-of-stock part → at least one valid substitute
- [ ] Urgent request → Telegram alert in under 3 s
- [ ] Accept on Telegram → factory app updates live
- [ ] Two sellers accept at the same time → only one wins
- [ ] Works on a mid-range Android phone on 4G
- [ ] Seed script resets the demo in one command

---

## 11. Demo script (about 90 seconds)

1. "2 PM, a plastics factory in Hingna MIDC. The injection molding machine stops." Tap **Report breakdown**. The **downtime meter starts** at ₹0.
2. Scan the machine's **QR passport** → tap *Bearing 6205-2RS*. Or photograph the worn bearing → AI identifies it in about 2 s, with 92% confidence.
3. The map shows sellers nearby. The closest dealer is out of stock, but **another factory 2 km away has one idle in its stores** (it uploaded its messy spreadsheet yesterday). AI also suggests a **spec-equivalent substitute** from a dealer 1.2 km away.
4. Tap **Send urgent request**. **A judge's phone gets the Telegram alert.** Ask them to tap *Accept*.
5. The app updates instantly: *Accepted — Sharma Bearings, ₹180, 25 min*. The meter stops.
6. Closing line: "Downtime: **14 minutes instead of 2 days.**"

**Backups:** a recorded video, hotspot internet, seeded AI results in cache, and the Telegram bot already running.

---

## 12. Pitch outline (7 slides)

1. **Problem:** one missing part stops a production line. Use a real quote from a Nagpur engineer.
2. **Why Vidarbha:** many MSMEs, spare stock spread across shops and not listed anywhere
3. **Solution + live demo**
4. **The AI advantage:** identification, spec-safe substitutes, stock listing through chat
5. **Business model:** factory subscription (₹999–2,999/month) + 2–5% commission per order from sellers
6. **Getting started:** pilot with 20 dealers in one MIDC area; sellers list stock through Telegram or WhatsApp, with no app to install
7. **Impact + roadmap:** downtime cut from days to hours; payments, delivery, failure prediction

### Questions judges will ask
| Question | Answer |
|---|---|
| How do you get sellers to list stock? | Chat-based listing (photo or voice note), no app needed. Start with dealers in one area, visited in person. |
| What if the AI is wrong? | Confidence score, human confirmation, fallback to part number. Substitutes are checked by rules, not just AI. |
| How is this different from IndiaMART? | IndiaMART is a directory for bulk buying. We handle **urgent, nearby, in-stock** emergencies, with AI identification and live acceptance. |
| Data privacy? | Free tier only holds demo data. Production uses paid AI tiers (no training on data), with RLS for each seller. |
| Scaling? | Messaging sits behind a `notify()` interface (switch Telegram → WhatsApp API); Supabase Pro; caching. |

---

## 12b. Start small, then grow (go-to-market)

| Stage | Who | How | Goal |
|---|---|---|---|
| **1. Seed (month 1–2)** | 5 factories + 15 dealers/repair shops in **Hingna MIDC** | Visit in person; upload their existing spreadsheets or photograph their stock registers for them; connect Telegram | First 50 requests; measure time to find a part |
| **2. Fill the area (month 3–6)** | 30+ factories in Hingna | Every factory is both buyer and seller (idle spares); referral: "invite a supplier" | Most common parts available within 5 km |
| **3. Next clusters** | **Butibori MIDC, MIHAN**, Kalamna | Same playbook; local association (e.g. MIDC industries association) as partner | Requests cross clusters (radius 25 km) |
| **4. Vidarbha + beyond** | Amravati, Chandrapur, Wardha industrial areas | Self-serve sign-up; dealer subscriptions | Regional parts network |

**Why it grows:** each new factory is both a buyer and a seller, so every sign-up makes the network more useful for everyone (network effect). The data model already has `area` on factories and sellers, so new clusters need no code changes.

**Metrics to track from day one:** time from request to accept, time from request to part in hand, % of requests fulfilled, parts found from factory stores vs dealers, active sellers per area.

## 13. Risks & mitigations

| Risk | Mitigation |
|---|---|
| AI quota runs out during the demo | Cache by image hash; preload demo images; Tesseract.js fallback; manual part number entry |
| Supabase project paused | Open the dashboard the day before; keep the seed script ready |
| Venue Wi-Fi fails | Phone hotspot + recorded backup video |
| Telegram webhook unreachable | Deploy on Vercel (HTTPS); test the webhook on the morning of the demo; polling as a backup |
| Wrong substitute could damage a machine | Hard spec rules + "verify before fitting" warning + seller confirmation |

## 14. Upgrade path (after the hackathon)
Free tier → Gemini paid tier (privacy) → Supabase Pro → official WhatsApp Business API → UPI payments → delivery partner integration → failure prediction from maintenance logs.
