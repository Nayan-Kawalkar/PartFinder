# PartFinder — Team Plan (2 members)

> How a team of **two** builds PartFinder, step by step, without getting in each other's way.
> Read with: [`APP_SPEC.md`](./APP_SPEC.md) (what to build) · [`GETTING_STARTED.md`](./GETTING_STARTED.md) (setup & workflow) · [`PLAN.md`](./PLAN.md) (architecture) · [`FRONTEND.md`](./FRONTEND.md) · [`BACKEND.md`](./BACKEND.md) · [`AI_ML.md`](./AI_ML.md)

---

## 1. The three rules

1. **Split by layer, build one feature at a time.** Each person owns a layer, but you finish **one feature end to end** (screen + API + data + test on a phone) before starting the next. You always have something you can demo.
2. **Agree on the API format first, then build in parallel.** The frontend uses mock JSON with the exact agreed shape until the real endpoint is ready.
3. **Cut scope early, freeze features late.** Build P0 + two cheap "wow" features. No new features after Day 13.

---

## 2. Roles

| | **Member A — Frontend + Product** | **Member B — Backend + AI** |
|---|---|---|
| Name | _______________ | _______________ |
| Owns | Everything the user sees and touches | Everything behind the API |
| Code folders | `app/(factory)/`, `app/(seller)/`, `app/machines/`, `components/`, `messages/`, `public/`, `mocks/` | `app/api/`, `lib/` (except `lib/types.ts`), `supabase/`, `scripts/` |
| Shared (agree before changing) | `lib/types.ts`, `.env.example`, `package.json` | same |
| Also responsible for | UI design, demo script, pitch deck, demo video, presenting | Deployment, keys/accounts, Telegram bot, AI accuracy test, technical Q&A at the demo |
| Primary docs | FRONTEND.md, APP_SPEC.md §5, §8 | BACKEND.md, AI_ML.md, APP_SPEC.md §6, §9 |
| Backup for the other | Can run seed script, set env vars, read API logs | Can fix small UI bugs, run the demo |

**Pick by strength:** the stronger AI/ML person is Member B. If both are full-stack, A also takes the seller dashboard's API routes to balance the work.

---

## 3. Scope for a two-person team

### ✅ Build (P0)
| ID | Feature | Main owner |
|---|---|---|
| A1, A2, A3 | Demo sign-in (`/demo`), factory & seller setup (simple forms) | A (UI) / B (tables) |
| A4 | Connect Telegram (deep link) | B |
| B1 | Report breakdown + downtime meter starts | A |
| B2, B3 | Identify by photo + confirm screen | A (UI) / B (AI + API) |
| B4 | Identify by part number (autocomplete) | A (UI) / B (API) |
| C1, C3 | Nearby stock map + list, expand radius | A (UI) / B (SQL + API) |
| C2 | Substitutes: **3 categories only** (ball bearings, contactors, V-belts) | B (rules) / A (cards) |
| D1–D5 | Urgent request → Telegram → first accept wins → live status → received + impact screen | Both (core feature) |
| D6 | Expiry after 30 min | B |
| E1, E2, E5 | Seller inventory (list/add/edit) + incoming requests | A (UI) / B (API) |
| H1, H2 | **Factory spare stock**: factories list idle spares and show on the map as 🏭 sellers | A (UI) / B (data + RLS) |
| I1, I4 | **Upload any messy spreadsheet** (AI column mapping + review table); requests work without listings | A (review UI) / B (parsing + AI + matching) |
| J1, J2 | **Ask nearby** ("Do you have this?" alerts) + trust row on seller cards | B (alerts) / A (cards) |

> These three come straight from the official problem statement (nearby factories, imperfect data, trust). They are **not optional**.

### ✨ Build (cheap "wow")
| Feature | Why it's cheap | Owner |
|---|---|---|
| ⏱️ Live downtime meter + ₹ lost + impact screen | Frontend timer + one number from settings | A |
### ➕ Stretch (only if on schedule after Day 12)
| Feature | Owner |
|---|---|
| 📷 Photo of a paper stock register → rows (I2), reuses the spreadsheet review table | B (AI) / A (reuse UI) |
| 🏷️ QR Machine Passport | A (UI) / B (tables + seed) |

### 🗺️ Pitch as roadmap (don't build)
Voice search · Telegram text/voice stock listing · Shortage heatmap · Hindi/Marathi UI · Ratings (J3) · Procurement export (J4) · Payments · Delivery partners · Failure prediction.

> If you finish early, add in this order: **register photo (I2)** → **QR passport** → **Hindi UI**.

---

## 4. Phase 0 — Before coding (Round 01 shortlisting)

| # | Task | Owner | Output |
|---|---|---|---|
| 0.1 | Fill in the submission (problem, solution, impact, tech) | A writes, B reviews | Submission text |
| 0.2 | Architecture diagram (from PLAN.md §4) | B | Image for submission |
| 0.3 | 3–4 mockup screens (home, confirm, map, live status) | A | Images / Figma |
| 0.4 | Talk to 1–2 dealers or maintenance engineers in Nagpur | Both | 2 real quotes + downtime cost figure |
| 0.4b | Ask them for a sample of how they really keep stock (spreadsheet or a photo of the register, with permission) | Both | Real messy test data for the import feature |
| 0.5 | Answer the open questions in APP_SPEC.md §13 | Both | Decisions written in README |
| 0.6 | Create accounts: GitHub org/repo, Supabase, Vercel, AI Studio, Telegram bot | B | Keys in a shared password manager |

---

## 5. Day-by-day build plan (14 days)

Adjust day numbers to your deadline; **keep the order**. Each day ends with the **checkpoint**. Don't start the next feature until the checkpoint passes on the deployed URL and a real phone.

### Day 1 — Foundation (together)
| Member A | Member B |
|---|---|
| ☐ Create Next.js app (TS, Tailwind, App Router), add shadcn/ui, lucide | ☐ Supabase project (dev) + enable `postgis`, `vector`, `pg_trgm` |
| ☐ PWA manifest + icons, basic layout (header, bottom nav) | ☐ First migration: full schema from BACKEND.md §3 |
| ☐ Empty pages for every route in FRONTEND.md §3 | ☐ Supabase clients (`lib/supabase/server.ts`, `client.ts`) |
| ☐ Connect GitHub → Vercel; first deploy | ☐ Env vars in Vercel; `.env.example` |
| **Together (1 hour):** write `lib/types.ts` + agree on API JSON (BACKEND.md §5). A creates `mocks/*.json` from it. | |

**✔ Checkpoint 1:** App opens on the phone from the Vercel URL; all routes load; database tables exist.

### Days 2–3 — Feature 1: Search + map
| Member A | Member B |
|---|---|
| ☐ Results page: part header, map (Leaflet, `ssr:false`), seller list | ☐ Seed data: ~60 parts (bearings, contactors, V-belts, + a few others), ~15 sellers with real Nagpur coordinates, 3 factories, inventory (some parts deliberately out of stock) |
| ☐ Seller card (distance, price, qty, updated-ago, Call, WhatsApp link) | ☐ `nearby_stock` RPC |
| ☐ Map ↔ list highlight, radius chip (5/10/25 km), empty state | ☐ `GET /api/search?partId&lat&lng&radius` |
| ☐ Part-number search box with autocomplete (mock) | ☐ `GET /api/search?q=` (trigram autocomplete) |
| ☐ Switch from mocks to real API | ☐ `/demo` route: signs in a demo engineer of factory #1 |

**✔ Checkpoint 2:** Type "6205" → pick part → real sellers on the map, sorted by distance.

### Days 4–6 — Feature 2: Identify
| Member A | Member B |
|---|---|
| ☐ Home page: big "Report breakdown" button → starts meter (`breakdown_started_at`) | ☐ `lib/ai/gemini.ts` (client, timeout, retry) |
| ☐ Scan page: Photo tab (camera + gallery), Part number tab | ☐ Identify prompt + `IdentifySchema` (AI_ML.md §3) — test in a script on 5 photos first |
| ☐ Image compression (~1024 px) before upload | ☐ Spec normalization + bearing part-number decoder |
| ☐ Loading state "Reading nameplate…", image-quality tips, error → part number | ☐ `match.ts`: exact → trigram (→ vector later) |
| ☐ Confirm page: result card, specs table, confidence bar, top-3 picker, "None of these" | ☐ `POST /api/identify` + upload to Storage + `ai_cache` by image hash |
| ☐ Confirm → results page | ☐ Combined confidence formula (AI_ML.md §4) |

**✔ Checkpoint 3:** Photo of a real bearing → correct part (or a sensible top 3) → confirm → map. Under 8 s on 4G.

### Days 7–9 — Feature 3: Urgent request (the most important feature)
| Member A | Member B |
|---|---|
| ☐ "Send urgent request" sticky button + confirmation sheet | ☐ Telegram: `setWebhook`, secret check, `/start <token>` linking |
| ☐ Request status page: big downtime meter (HH:MM:SS + ₹), status timeline | ☐ Seller "Connect Telegram" token endpoint |
| ☐ `useRequestLive` hook (Realtime on `requests` + `responses`) | ☐ `POST /api/request` (insert, find sellers, alert ≤ 10) |
| ☐ Accepted seller card (price, ETA, Call, WhatsApp, Directions) | ☐ Telegram message + Accept/Decline buttons + ETA picker (APP_SPEC §8 copy) |
| ☐ "Part received" → impact screen (downtime, ₹ lost, ₹ saved) | ☐ `accept_request` atomic RPC; "Already taken" reply; winner message |
| ☐ Toasts and error states | ☐ `POST /api/request/:id/received`; expiry job (pg_cron, 30 min) |
| | ☐ Add `requests`, `responses` to the Realtime publication + RLS |

**✔ Checkpoint 4 (the big one):** A sends a request from phone #1 → B's phone (as seller) gets a Telegram alert in < 3 s → tap Accept + ETA → phone #1 updates live. **Race test:** two seller phones tap Accept together → exactly one wins.

### Days 10–11 — Feature 4: Substitutes + seller side
| Member A | Member B |
|---|---|
| ☐ Substitutes section + substitute card (✓ reasons, ⚠️ warnings, "check fit" note) | ☐ Embeddings for all seeded parts (`embed.ts`), HNSW index |
| ☐ "Show substitutes" toggle; empty-state buttons | ☐ `similar_parts` RPC + rule engine for 3 categories (unit tests!) |
| ☐ Seller dashboard: Telegram banner, incoming requests (live), Accept/Decline in web | ☐ `/api/search` returns `substitutes[]`; request alerts include substitute sellers |
| ☐ Inventory page: table, search, add part, inline edit, delete | ☐ Inventory API (`GET/POST/PATCH/DELETE`) with RLS |
| ☐ Factory/seller setup forms (name, location pin, downtime cost) | ☐ Vector step in `match.ts` |

**✔ Checkpoint 5:** Search a part with no nearby stock → safe substitute appears with reasons → request includes substitute sellers. Seller can update stock from the dashboard.

### Day 12 — Feature 5: Nearby factories + imperfect data
| Member A | Member B |
|---|---|
| ☐ `/spares` page: factory lists idle spares (available to others, min keep, condition) | ☐ Inventory columns: `condition`, `min_keep`, `available_to_others`, `free_text`, `source`; seed 2 factories with spare stock |
| ☐ Import page: upload → editable column mapping → review table (✅/🟡/❌) → Import | ☐ SheetJS parsing + Gemini column mapping + row cleaning + matching (AI_ML.md §7b); `/import/preview` + `/import/commit` |
| ☐ 🏭 factory pins + trust row on seller cards (verified, orders, response time, condition) | ☐ "Ask nearby" wave in `/api/request` + "I have it / No" Telegram buttons |
| ☐ Prepare 2 deliberately messy demo spreadsheets with B | ☐ Same messy files as test set; measure % rows matched |

**✔ Checkpoint 6:** Upload a messy spreadsheet from "Factory B" → rows matched → request from "Factory A" → Factory B's spare appears on the map and gets the Telegram alert. A seller who never listed the part gets "Do you have this?".

> Day 12 is tight. If needed, take half of Day 13 for it and do less polish. This feature matters more than polish because it answers the official problem statement.

### Day 13 — 🧊 FEATURE FREEZE + polish
| Member A | Member B |
|---|---|
| ☐ Go through FRONTEND.md §9 (loading/empty/error/offline) | ☐ AI accuracy test on 30+ real photos (AI_ML.md §11) → write down numbers |
| ☐ Visual polish, spacing, icons, colours (FRONTEND.md §8) | ☐ Pre-cache all demo photos in `ai_cache` |
| ☐ Test on 2 Android phones + desktop | ☐ Switch to the **demo** Supabase project; run seed; set webhook to demo bot |
| ☐ Fix bugs from B's list | ☐ Security pass: RLS on all tables, no secrets in client, webhook secret |

**✔ Checkpoint 7:** Every item in APP_SPEC.md §12 release checklist is ticked.

### Day 14 — Pitch & rehearsal (together)
| Member A | Member B |
|---|---|
| ☐ Pitch deck (7 slides, PLAN.md §12) | ☐ Architecture + AI slides content, accuracy numbers |
| ☐ Record 90 s backup demo video | ☐ Prepare backup: hotspot, second phone logged in as seller, cached photos |
| ☐ Print QR stickers, set up cardboard "machine" | ☐ Open Supabase dashboard (avoid pause); check Gemini quota |
| **Together:** rehearse the demo 10+ times; practise judge Q&A (PLAN.md §12 table) | |

---

## 6. How you integrate without blocking each other

```
Day 1: agree types + API JSON  ──►  A builds on mocks/   B builds real API
                                         │                     │
                                         └──── swap URL ◄──────┘   (one line in lib/api.ts)
                                                  │
                                         Checkpoint test together on phone
```

- `lib/api.ts` (owned by A) has one function per endpoint. A flag `USE_MOCKS=true` returns mock JSON. Switching to the real API is just setting the flag to false.
- If B changes an API shape, B updates `lib/types.ts` **and** the mock file in the same PR and tells A.
- Integration happens at the end of each feature, **not** at the end of the project.

---

## 7. Daily rhythm

| Time | What |
|---|---|
| Start of day (15 min call) | Each answers: Done yesterday? Doing today? Blocked by? Check yesterday's checkpoint. |
| During the day | Work on your own branch; message the other the moment an API or type changes |
| End of day (15 min) | Merge to `main`, open the Vercel URL on a phone, test the day's work together, update the board |

**Stand-up template (paste in your chat):**
```
✅ Done:
🔨 Today:
⛔ Blocked by:
🔗 Needs from you:
```

---

## 8. Git workflow (2-person version)

- `main` is always deployable. Never push directly. Use small PRs.
- Branches: `a/feat-results-map`, `b/feat-identify-api` (prefix with your letter).
- Each PR: one feature slice, screenshots for UI, which story it closes (e.g. "C1").
- The other person reviews within a few hours; for urgent fixes, a quick look on a call is enough.
- Merge at least once a day so you never have a big painful merge at the end.

---

## 9. Task board setup

GitHub Projects, columns: **Backlog → This feature → In progress → Review → Done**.

One card per story from APP_SPEC.md §4, with labels:
- `A` or `B` (owner) · `P0` / `wow` / `roadmap`
- `feature-1` … `feature-5` (which feature it belongs to)

Only cards for the **current feature** go in "This feature". Everything else waits in Backlog.

---

## 10. If you fall behind (cut in this order)

| Behind by | Cut |
|---|---|
| 1 day | Seller web Accept/Decline (Telegram is enough) · second alert wave (keep one wave) |
| 2 days | AI column mapping (use a fixed spreadsheet template instead, but keep the review table) · seller setup form (seed sellers instead) |
| 3 days | Substitutes for contactors and V-belts (keep bearings only) · request expiry |
| 4+ days | Vector matching (keep exact + trigram) · inventory editing (seed only) |

**Never cut:** photo identify → confirm → map (with at least one 🏭 factory seller) → urgent request → Telegram accept → live update, plus importing one messy spreadsheet. That is the demo, and it covers every point in the problem statement.

---

## 11. Risks for a two-person team

| Risk | What to do |
|---|---|
| One member is sick or busy for a day | The other follows the "Backup for the other" row in §2; all keys in a shared password manager; docs are up to date |
| Too much time on design | A time-boxes polish to Day 13; use shadcn defaults until then |
| AI rabbit hole (prompt tweaking forever) | B time-boxes prompts to Days 4–6; good enough + confirm screen + fallback is fine |
| Telegram webhook problems late | Feature 3 is on Days 7–9 on purpose: early enough to fix |
| Free-tier limits during the demo | Cache, pre-warm, separate demo project, backup video (PLAN.md §13) |
| Merge conflicts | Separate folders (§2), daily merges, agree before touching shared files |

---

## 12. Demo day roles

| Moment | Member A | Member B |
|---|---|---|
| Pitch slides 1–3 (problem, why Vidarbha, solution) | Presents | Holds the phone ready |
| Live demo | Narrates the story | Drives the phone (mirrored to screen), hands a judge the "seller" phone |
| Slides 4–7 (AI, business model, getting started, impact) | Presents business & impact | Presents AI & architecture |
| Q&A | Product, users, business, roadmap | Tech, AI accuracy, security, scaling |

---

## 13. Progress tracker

| Checkpoint | Target day | Done | Notes |
|---|:-:|:-:|---|
| 0. Shortlisting submitted | — | ☐ | |
| 1. Foundation live | 1 | ☐ | |
| 2. Search + map | 3 | ☐ | |
| 3. Identify | 6 | ☐ | |
| 4. Urgent request end to end + race test | 9 | ☐ | |
| 5. Substitutes + seller side | 11 | ☐ | |
| 6. Factory spares + messy import + ask nearby | 12 | ☐ | |
| 7. Release checklist passed | 13 | ☐ | |
| 8. Rehearsed 10+ times | 14 | ☐ | |
