<div align="center">

<img src="frontend/app/icon.png" width="96" alt="PartFinder logo">

# PartFinder

**When a machine breaks down, find the spare part nearby, in minutes, not days.**

Vidarbha Junction Hackathon 2027 · Problem 02: *The Missing Spare Part*

[Try the live app](https://partfinder-app.vercel.app/demo) · [How it works](#4-how-it-works-step-by-step) · [Every page](#5-every-page) · [Run it locally](#12-run-it-locally)

<img src="docs/media/main-flow.gif" width="270" alt="The engineer's phone: report a breakdown, photograph the bearing, see nearby stock, send an urgent request, the shop accepts, part received">

<sub>The real app, sped up 4×: breakdown → photo → nearby stock → urgent request → accepted → running again.</sub>

</div>

---

## Contents

1. [The problem](#1-the-problem)
2. [What PartFinder does](#2-what-partfinder-does)
3. [Try it](#3-try-it)
4. [How it works, step by step](#4-how-it-works-step-by-step)
5. [Every page](#5-every-page)
6. [Features in detail](#6-features-in-detail)
7. [Architecture](#7-architecture)
8. [Tech stack](#8-tech-stack)
9. [Database](#9-database)
10. [API](#10-api)
11. [Security, privacy and fair use](#11-security-privacy-and-fair-use)
12. [Run it locally](#12-run-it-locally)
13. [Deploy](#13-deploy)
14. [Tests](#14-tests)
15. [Project structure and other docs](#15-project-structure-and-other-docs)
16. [What comes next](#16-what-comes-next)

---

## 1. The problem

One broken part, such as a bearing, a contactor, a belt or a sensor, can stop a whole production line. Every hour of downtime costs money.

The part often exists a few kilometres away: at a dealer, at a repair shop, or idle in another factory's stores. But nobody knows where, because that stock is not listed anywhere. Engineers find parts by phone calls, WhatsApp groups and visits to the market. That takes hours or days, and when the exact part number is unknown, the wrong part gets ordered.

The official problem statement adds three points that shaped the app:

| The problem statement says | How PartFinder answers |
|---|---|
| Many small factories keep stock **on paper or in basic spreadsheets** | Upload any Excel or CSV sheet as it is (AI names the messy columns), or photograph a page of the paper stock book |
| **Urgency** matters, from request to delivery | Photo → part → nearby stock → alert in seconds. The first shop to accept wins. A downtime meter runs until the part is in hand |
| **Start with a few factories in one area, then grow** | Pilot in Hingna MIDC, Nagpur. Every factory is also a seller of its idle spares, so each new member makes the network more useful |

## 2. What PartFinder does

> **Photo or QR code → AI identifies the part → nearby stock on a map → one-tap urgent request → first shop to accept wins → the machine runs again.**

It is built for three kinds of people:

| Who | What they need | Where they use it |
|---|---|---|
| **Factory maintenance engineer** | The right part, fast | Phone, on the shop floor |
| **Shop**: a spare-part dealer, a repair shop, or another factory with idle stock | More orders, with no extra typing | Computer dashboard, and Telegram on the phone |
| **Factory owner or manager** | Downtime cost and a record of what happened | History, insights and CSV export |

## 3. Try it

- **Live app:** <https://partfinder-app.vercel.app/demo>. Choose **I'm the engineer** or **I'm the seller**. To see a request arrive live, open both sides on two phones or in two browser windows.
- **The demo account** is shared. It belongs to the demo factory *Orange City Plastics* (Hingna MIDC) and the demo shop *Sharma Bearings*. All shops and stock in it are made up.
- **Sign in with Google** to create your own factory or shop.
- **Sample part photos** to try the AI: [frontend/public/test-photos](frontend/public/test-photos) (open `index.html` there to see what each photo should give).

## 4. How it works, step by step

This is the main story, filmed from the real app with the demo data.

### The engineer: from breakdown to request

<table>
<tr>
<td align="center" width="25%"><img src="docs/screenshots/phone-home.webp" width="200"><br><b>1. All running</b><br><sub>The factory home shows the machine status.</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-home-stopped.webp" width="200"><br><b>2. Report breakdown</b><br><sub>The downtime meter starts and shows the money lost so far.</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-scan-photo.webp" width="200"><br><b>3. Photo of the old part</b><br><sub>Or type the number, or scan the machine's QR sticker.</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-confirm.webp" width="200"><br><b>4. Is this your part?</b><br><sub>Gemini reads the markings. The engineer confirms, with specs and a match score.</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/phone-results.webp" width="200"><br><b>5. Who has it nearby</b><br><sub>Map and list: dealers, repair shops and other factories, with price, stock, distance and trust.</sub></td>
<td align="center"><img src="docs/screenshots/phone-results-substitutes.webp" width="200"><br><b>6. Safe substitutes</b><br><sub>Equivalent parts pass every spec rule, and differences are flagged ("Different seal").</sub></td>
<td align="center"><img src="docs/screenshots/phone-send-sheet.webp" width="200"><br><b>7. Send urgent request</b><br><sub>Shows who gets it: shops that list it, and shops asked if they have it.</sub></td>
<td align="center"><img src="docs/screenshots/phone-request-waiting.webp" width="200"><br><b>8. Waiting for the first seller</b><br><sub>Live list of who was alerted and who has seen it.</sub></td>
</tr>
</table>

### The shop: accept in seconds

On the dashboard (or in Telegram, [below](#telegram-bot)), the request appears by itself. The shop sees the part, the area and the distance, but not the factory's address yet.

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/desk-dashboard-new.webp"><br><b>New request</b><br><sub>"You have a substitute: NTN 6205LLU", with Accept or Decline.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/desk-accept.webp"><br><b>Accept</b><br><sub>We deliver or ready for pickup, how soon, and the price.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/desk-dashboard-won.webp"><br><b>Order confirmed</b><br><sub>Only now the shop sees the address, the contact and directions.</sub></td>
</tr>
</table>

If two shops accept at the same moment, only one wins: the database decides in one atomic step, and the other shop is told "Already taken by another seller".

### The engineer: part on the way, then running again

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/phone-request-accepted.webp" width="200"><br><b>Accepted</b><br><sub>Who is coming, price, arrival time, and call, WhatsApp or directions.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/phone-received.webp" width="200"><br><b>Running again</b><br><sub>The meter stops. It shows the money saved compared with the usual wait, and the engineer rates the shop.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/phone-history.webp" width="200"><br><b>History</b><br><sub>Every breakdown, its downtime and who supplied the part. CSV download for records.</sub></td>
</tr>
</table>

### The same story as a diagram

```mermaid
sequenceDiagram
    actor E as Engineer (phone)
    participant P as PartFinder
    participant AI as Gemini AI
    participant DB as Supabase
    actor S as Nearby shops
    E->>P: Report breakdown (meter starts)
    E->>P: Photo of the old part
    P->>AI: Read brand and number
    AI-->>P: SKF 6205-2RS
    P->>DB: Match the catalogue, find stock within 5 km
    P-->>E: Exact stock, safe substitutes, factory spares
    E->>P: Send urgent request
    P->>DB: Pick up to 10 shops, closest first
    P->>S: Dashboard and Telegram alert
    S->>P: Accept with price, time, deliver or pickup
    P->>DB: accept_request (first one wins)
    P-->>E: Accepted by Sharma Bearings, ₹180, ~30 min
    P-->>S: Everyone else: "Already taken"
    E->>P: Part received (meter stops, rating)
```

If nobody accepts in 10 minutes, a second wave of up to 10 more shops is alerted automatically. A request that nobody accepts in 30 minutes expires, and the engineer can resend it wider or call shops directly.

## 5. Every page

The app has **24 pages**. Factory pages are designed for a phone first. Shop pages work best on a computer, and both work on either.

### Factory (engineer and manager)

| Page | Address | What it does |
|---|---|---|
| Home | `/` | Machine status (andon lamp), downtime meter, **Report breakdown**, active requests, parts asked for before |
| Which part failed? | `/scan` | Find the part by **photo**, by **number** (search as you type), or by **QR code**, and pick the machine |
| Is this your part? | `/confirm/[id]` | The AI's answer next to the catalogue drawing, specs, match score, other matches, or "none of these" |
| Nearby stock | `/results/[partId]` | Map and list of exact stock, then substitutes. Radius 5, 10 or 25 km. Call, WhatsApp, or **Send urgent request** |
| Live request | `/request/[id]` | Downtime meter, who was alerted and who has seen it, the winning shop, part received, rating, cancel |
| History | `/history` | Past breakdowns with downtime and supplier, money saved, average downtime, CSV download |
| Downtime and shortages | `/insights` | The last 7, 30 or 90 days, and a map of parts in short supply around you |
| Machines | `/machines` | Every machine and its number of wearing parts. Print QR stickers |
| Machine | `/machines/[id]` | "Which part do you need?" (the machine's wearing parts), and breakdowns on this machine |
| New / edit machine | `/machines/new`, `/machines/[id]/edit` | Name, make and model, location, and the parts that wear out |
| QR stickers | `/admin/machines` | A printable sheet with one QR sticker per machine. Scanning it opens that machine's parts |
| Our spares | `/spares` | The factory's own idle spares. Share them with other factories, or keep them private, with a minimum to keep |
| Import spares | `/spares/import` | The same sheet and stock-book import as shops use |
| Factory details | `/settings` | Name, area, address, contact, location, downtime cost per hour, usual wait for a part |

<table>
<tr>
<td align="center" width="25%"><img src="docs/screenshots/phone-scan.webp" width="190"><br><sub><b>/scan</b>: photo, number or QR</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-scan-number.webp" width="190"><br><sub><b>/scan</b>: search by number</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-machines.webp" width="190"><br><sub><b>/machines</b></sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-machine.webp" width="190"><br><sub><b>/machines/[id]</b>: its wearing parts</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/phone-machine-new.webp" width="190"><br><sub><b>/machines/new</b></sub></td>
<td align="center"><img src="docs/screenshots/phone-spares.webp" width="190"><br><sub><b>/spares</b>: shared or private</sub></td>
<td align="center"><img src="docs/screenshots/phone-insights.webp" width="190"><br><sub><b>/insights</b></sub></td>
<td align="center"><img src="docs/screenshots/phone-settings.webp" width="190"><br><sub><b>/settings</b>: cost per hour</sub></td>
</tr>
</table>

On a computer, the factory pages get a side menu:

<table>
<tr>
<td align="center" width="50%"><img src="docs/screenshots/desk-factory-home.webp"><br><sub><b>/</b> on a computer</sub></td>
<td align="center" width="50%"><img src="docs/screenshots/desk-insights.webp"><br><sub><b>/insights</b>: the last 30 days and the shortage map</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/desk-history.webp"><br><sub><b>/history</b> with CSV download</sub></td>
<td align="center"><img src="docs/screenshots/desk-qr-stickers.webp"><br><sub><b>/admin/machines</b>: QR stickers to print</sub></td>
</tr>
</table>

### Shop (dealer, repair shop, or factory selling spares)

| Page | Address | What it does |
|---|---|---|
| Requests | `/dashboard` | New requests with a live timer, Accept or Decline, "Yours to supply" with address and directions, totals and earlier requests |
| Stock | `/dashboard/inventory` | Every stock line with quantity, price, condition and age. Search, add, edit, remove |
| Import stock | `/dashboard/import` | Upload an Excel or CSV sheet as it is, or a photo of a stock book page. Check every row, then import |
| Demand nearby | `/dashboard/demand` | Which parts factories around you asked for, on a map, so you know what to keep in stock |
| Your shop | `/dashboard/profile` | Connect Telegram, shop type, name, area, address, phone and map location, and the account |

<table>
<tr>
<td align="center" width="50%"><img src="docs/screenshots/desk-inventory.webp"><br><sub><b>/dashboard/inventory</b></sub></td>
<td align="center" width="50%"><img src="docs/screenshots/desk-import.webp"><br><sub><b>/dashboard/import</b>: sheet or stock book photo</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/desk-import-sheet.webp"><br><sub>A messy Excel sheet: AI named the columns (Saman, Kitna, Bhav)</sub></td>
<td align="center"><img src="docs/screenshots/desk-import-photo.webp"><br><sub>A stock book photo read into rows, matched to the catalogue</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/desk-demand.webp"><br><sub><b>/dashboard/demand</b></sub></td>
<td align="center"><img src="docs/screenshots/desk-profile.webp"><br><sub><b>/dashboard/profile</b>: connect Telegram</sub></td>
</tr>
</table>

### Everyone

| Page | Address | What it does |
|---|---|---|
| Sign in | `/login` | **Continue with Google**, or use the demo account |
| Demo | `/demo` | Enter the demo as the engineer or as the seller |
| Welcome | `/welcome` | After the first Google sign-in: choose factory or shop and fill in the basics |
| Admin | `/admin` | Only for emails in `ADMIN_EMAILS`: verify and hide shops, totals and events of the last 30 days |
| Not found | any other address | A friendly page with a way back |

<table>
<tr>
<td align="center" width="25%"><img src="docs/screenshots/phone-login.webp" width="190"><br><sub><b>/login</b></sub></td>
<td align="center" width="25%"><img src="docs/screenshots/phone-demo.webp" width="190"><br><sub><b>/demo</b></sub></td>
<td align="center" width="25%"><img src="docs/screenshots/desk-machine.webp" width="320"><br><sub><b>/machines/[id]</b> on a computer</sub></td>
<td></td>
</tr>
</table>

## 6. Features in detail

### Find the part from a photo (AI)
1. The engineer takes a photo of the old part. The backend sends it to **Google Gemini** (`gemini-3.5-flash-lite`, with a backup model when it is busy), which reads the brand, the printed number and how sure it is.
2. The number is looked up in the parts catalogue (114 parts in the demo). Standard bearing and belt numbers are decoded by fixed rules, not by AI.
3. A part is only pre-selected when its number is really printed in the photo and fits one part. Otherwise the engineer chooses from the closest matches. Confidence ≥ 0.85 pre-selects, 0.70 to 0.85 also shows alternatives, below 0.70 the engineer must choose.
4. Answers are cached, so the same photo is never sent twice. A blurry, dark or unclear photo gets a tip to take a better one.
5. A part that is not in the list can still be requested: describe it, add the photo, and nearby shops are asked if they have it.

### Nearby stock, substitutes and factory spares
- Stock within **5 km** by default (10 or 25 km on request), sorted by distance, with price incl. GST, quantity, condition (new, used, refurbished) and trust: verified badge, completed orders, reply time and star rating.
- Stock older than **7 days** is marked "may be outdated". Stock older than **30 days** is hidden.
- **Substitutes** must pass **every** hard spec rule for their category (for a bearing: bore, outer diameter, width, load). Any difference, like a different seal, is shown in orange with "Check fit and rating before installing".
- **Other factories' idle spares** appear next to dealers, marked *Factory*, only when that factory shares them, and never below its minimum to keep.

### Urgent request
- One open request per part per factory at a time.
- Up to **10 shops** per wave, closest first: shops that list the part, then shops in the same trade that might have it ("Do you have this?").
- No accept in 10 minutes → a **second wave** of up to 10 more. No accept in 30 minutes → the request expires.
- **First valid accept wins**, decided by the database function `accept_request` in one atomic step. It is tested 8 times out of 8 with two shops accepting at the same moment.
- The shop gets the factory's exact address and phone **only after winning**. Before that, only the area and distance.

### Telegram bot
Shops can connect their Telegram in one tap from **Your shop**: the app gives a one-time link that works for 15 minutes. After that:

```text
🚨 URGENT PART REQUEST
Part: SKF 6205-2RS — Deep groove ball bearing
You listed: NTN 6205LLU (equivalent part)
Equivalent parts OK
Factory area: Hingna MIDC · 1.1 km from you
Machine stopped 2 min ago
        [ ✅ Accept ]   [ ❌ Decline ]
```

- **Accept** asks how soon (15 min, 30 min, 1 h, 2 h), the price (change it, or keep the listed one), and *We deliver* or *Ready for pickup*. It then uses the same "first one wins" rule as the dashboard.
- Every message updates by itself to *Order confirmed* (with address, contact and directions), *Already taken*, *Cancelled* or *Expired*.
- **Stock by chat:** send `6205 2RS x12 @180`, or a photo of a stock book page. The bot shows what it read, and nothing is saved until **Save all**.
- `/stop` turns alerts off. A shop that blocks the bot is disconnected automatically.
- Locally it runs with `npm run telegram:poll`. Hosted, Telegram calls the `/api/telegram` webhook, protected by a secret header.

### Messy stock data
- **Excel (.xlsx) or CSV, up to 1,000 rows**, uploaded as it is: any column names, mixed units, Hindi words, blank cells. Fixed rules guess the columns first. Only when they cannot find the item or the quantity is Gemini asked, with the headings and five rows.
- **A photo of a paper stock book page** is read by Gemini into the same review table.
- Every row is matched to the catalogue (matched, check, or not in the catalogue). Rows that match nothing are kept as text stock and are still found by search, never silently dropped. **Nothing is saved until Import is pressed**, and importing the same sheet twice adds no doubles.

### Machines and QR passports
Each machine has a list of the parts that wear out. A printed **QR sticker** on the machine opens that list, so the engineer taps the part instead of searching. Requests remember the machine, so each machine has its breakdown history.

### Downtime meter and money saved
- **Downtime cost** = hours stopped × the factory's cost per hour (₹5,000 in the demo), rounded to ₹10.
- **Money saved** = (the usual wait − the actual downtime) × cost per hour. The usual wait is 24 h by default, editable in settings, and the result is never negative.

### Ratings and trust
After the part arrives, the engineer rates the shop from 1 to 5 stars and can report "They sent the wrong part". Ratings show on the shop's card. **Two wrong-part reports hide a shop** until an admin shows it again.

### Insights
- **Factories:** requests, parts received, time until the first shop accepts, average downtime, money saved, and requests nobody accepted, for 7, 30 or 90 days.
- **Shortage map:** which parts are short around you. Bigger circles mean more requests, and no factory names are shown.
- **Shops:** *Demand nearby* shows the same picture, so the right part is already on the shelf.
- **CSV export** of the request history for the factory's records.

## 7. Architecture

```mermaid
flowchart LR
    subgraph People
        E["Engineer<br/>phone (installable web app)"]
        S["Shop<br/>computer dashboard"]
        T["Shop<br/>Telegram"]
    end
    E -->|HTTPS| F
    S -->|HTTPS| F
    F["Frontend<br/>Next.js 16 · React 19<br/>Tailwind CSS 4"] -->|"passes every /api call on"| B["Backend API<br/>Next.js route handlers<br/>zod checks"]
    B --> DB[("Supabase Postgres<br/>row level security<br/>SQL functions")]
    B --> ST[("Supabase Storage<br/>private part photos")]
    B --> AU["Supabase Auth<br/>Google + demo account"]
    B --> G["Google Gemini<br/>part photos · sheet columns<br/>stock book pages"]
    B <-->|"Bot API and webhook"| TG["Telegram"]
    TG <--> T
```

- **Two apps, one address.** The frontend has no server logic of its own: it passes every `/api` call on to the backend (`BACKEND_URL`), so the browser only ever talks to one address and the login cookie works.
- **The backend holds every secret** (Supabase service key, Gemini key, Telegram token). The browser never gets them.
- **The rules live in the database.** "First shop wins", the alert waves, nearby search and the counters are SQL functions, so the dashboard and Telegram use exactly the same rules.
- **Live updates** come from the app re-asking every few seconds, so the request page, the dashboard and the meters stay current without a page reload.
- **One copy of the types.** The backend imports the frontend's `lib/types.ts`, so both sides always agree on the data shape.

## 8. Tech stack

| Area | What | Why |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 | Fast phone-first pages, installable as an app |
| Data in the browser | TanStack Query | Caching, live re-asking, retries |
| Maps | Leaflet with OpenStreetMap | Free, no key needed |
| QR codes | `qrcode` | Printable machine stickers |
| Backend | Next.js 16 route handlers, zod 4 | One small API app, every input checked |
| Database, login, files | Supabase: Postgres, Auth (Google), Storage | Row level security, SQL functions, free tier |
| AI | Google Gemini via `@google/genai` | Reads part photos, names sheet columns, reads stock book pages |
| Sheets | `read-excel-file` | Reads .xlsx without a server-side Excel |
| Chat | Telegram Bot API (no extra package) | Most shops already use it on their phone |
| Tests | Node test runner, PGlite (Postgres in memory) | The database rules are tested without any account |
| Hosting | Vercel (frontend and backend), Supabase | Free tiers, push to deploy |

## 9. Database

Postgres on Supabase. Every table has **row level security on, with no policies**: only the backend's service role can read or write, so the public key can read nothing. The SQL is in [`supabase/migrations/`](supabase/migrations).

| Table | Holds |
|---|---|
| `profiles` | Which factory and which shop a login belongs to |
| `factories` | Name, area, location, downtime cost per hour, usual wait |
| `sellers` | Shops (dealer, repair shop, factory spares), trust numbers, rating, Telegram chat |
| `parts` | The catalogue: brand, part number, category, specs |
| `inventory` | Stock lines: part or free text, quantity, price, condition, shared or private, minimum to keep |
| `machines`, `machine_parts` | Machines and their wearing parts |
| `requests` | Urgent requests: part or description, radius, status, winner, timestamps |
| `responses` | Who was alerted for a request, what they have, and what they answered |
| `ratings` | Stars and wrong-part reports |
| `scans`, `scan_minutes` | Part photos and the per-person photo limit |
| `ai_cache`, `ai_usage` | Cached AI answers, and the daily AI limit |
| `events` | Product events for the admin page (request sent, accepted, stock imported…) |
| `telegram_links`, `telegram_chats`, `telegram_updates` | One-time connect links (only their hash), chat state, and handled updates |

Main SQL functions: `create_request`, `send_next_wave`, `accept_request`, `nearby_stock`, `nearby_shops`, `shortage_map`, `save_machine`, `create_factory`, `create_seller`, `use_telegram_link`.

## 10. API

All under `/api`. Each route checks who is signed in (`signedIn()`, `engineer()` or `seller()`) and only touches that person's rows.

| Group | Routes |
|---|---|
| Login | `GET /auth/google`, `GET /auth/callback`, `POST /auth/demo`, `POST /auth/signout`, `GET /me`, `POST /profile` |
| Factory | `GET/PATCH /factory`, `GET/POST /machines`, `GET/PATCH/DELETE /machines/[id]` |
| Find a part | `POST /identify`, `GET /identify/[id]`, `GET /photo/[id]`, `GET /search` |
| Requests | `GET/POST /request`, `GET /request/[id]`, `POST /request/[id]/accept`, `/decline`, `/cancel`, `/received`, `/rate`, `GET /request/export` (CSV) |
| Shop | `GET/PATCH /seller`, `GET /seller/requests`, `POST/DELETE /seller/telegram` |
| Stock | `GET/POST/PATCH/DELETE /inventory`, `POST /inventory/import/preview`, `/import/photo`, `/import/commit` |
| Insights | `GET /stats`, `GET /stats/shortage` |
| Admin | `GET /admin/stats`, `GET/PATCH /admin/shops` |
| Telegram | `POST /telegram` (webhook, secret header required) |
| Health | `GET /health`: is the database, the AI, the demo login and Telegram ready |

## 11. Security, privacy and fair use

- **Secrets stay on the server.** The Supabase service key, the Gemini key and the Telegram token are only in the backend's environment. `.env*` files are git-ignored.
- **Nobody reads another person's data.** The public database key can read nothing. Every backend query filters by the signed-in person's own factory or shop, never by an id the browser sent.
- **The factory's address is shared only with the shop that won** the request.
- **Part photos are private.** They are stored in a private bucket and shown only to the person who took them, and to shops when the part is unknown and the engineer asks shops to look at it.
- **Telegram:** the webhook needs a secret header, and connect links are one-time, expire in 15 minutes, and only their hash is stored.
- **Fair use of the AI:** each person can read up to `AI_PER_MINUTE` photos a minute (10 by default), and everyone together up to `AI_DAILY_LIMIT` a day.
- **Trust:** shops can be verified by an admin. Two wrong-part reports hide a shop.
- **Nonsense input is refused politely:** every request body is checked with zod, with clear error codes.

## 12. Run it locally

You need Node.js 20 or newer.

### Option A: only the frontend, with demo data (no keys at all)

```powershell
cd frontend
npm install
copy .env.example .env.local   # keep NEXT_PUBLIC_USE_MOCKS=true
npm run dev
```

Open <http://localhost:3000/demo>. Everything runs in the browser with made-up shops and stock, and photo results are simulated.

### Option B: the full app

1. **Backend settings.** In `backend/`, copy `.env.example` to `.env.local` and fill it in:

   | Setting | What it is |
   |---|---|
   | `GEMINI_API_KEY` | A free key from <https://aistudio.google.com> |
   | `GEMINI_MODEL`, `GEMINI_BACKUP_MODEL` | Which Gemini models to use |
   | `AI_DAILY_LIMIT`, `AI_PER_MINUTE` | AI limits for everyone and per person |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | From the Supabase dashboard |
   | `SUPABASE_SERVICE_ROLE_KEY` | The secret key (backend only) |
   | `SUPABASE_DB_URL` | Session pooler connection string, for the migrations |
   | `DEMO_PASSWORD` | Turns the shared demo account on |
   | `ADMIN_EMAILS` | Google emails that may open `/admin` |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `APP_URL` | The Telegram bot (optional) |

2. **Database and demo data:**

   ```powershell
   cd backend
   npm install
   npm run db:migrate
   npm run seed
   npm run dev
   ```

   <http://127.0.0.1:4000/api/health> should say `"aiReady":true` and `"databaseReady":true`.

3. **Frontend.** In `frontend/.env.local` set `NEXT_PUBLIC_USE_MOCKS=false` and `NEXT_PUBLIC_DEMO_LOGIN=true`, then:

   ```powershell
   cd frontend
   npm run dev
   ```

4. **Telegram (optional).** With `TELEGRAM_BOT_TOKEN` set, run `npm run telegram:poll` in `backend/`. It passes messages from Telegram to your local backend.

5. **Google login (optional).** In Supabase, open **Authentication → Sign In / Providers → Google** and paste a Google OAuth client. Under **URL Configuration**, add your app's address followed by `/**`.

> **Before a demo:** run `npm run seed`. It resets the demo data, and stock older than 30 days is hidden from search.

## 13. Deploy

The repository deploys as **two Vercel projects** from the same GitHub repository:

| Project | Root folder | Settings |
|---|---|---|
| Frontend | `frontend` | `BACKEND_URL` (the backend's address), `NEXT_PUBLIC_USE_MOCKS=false`, `NEXT_PUBLIC_DEMO_LOGIN`, `NEXT_PUBLIC_APP_URL`, the two public Supabase values |
| Backend | `backend` | Everything in the backend table above |

Then:
1. **Supabase → Authentication → URL Configuration:** Site URL = the frontend's address. Add `https://<frontend>/**` to the Redirect URLs.
2. **Telegram:** set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `APP_URL` on the backend, then run `npm run telegram:webhook` once from `backend/`. It tells Telegram to call `<APP_URL>/api/telegram`.

## 14. Tests

| Command (in `backend/`) | What it checks |
|---|---|
| `npm test` | 64 tests with no key or internet: every migration runs on an in-memory Postgres; the database rules (first shop wins, waves, limits, Telegram links); part number rules; substitute rules; sheet reading; Telegram messages; and that the public key reaches nothing |
| `npm run check:live` | 20 end-to-end steps against the running backend with throw-away accounts: sign-up, stock, search, 8 accept races, decline and cancel, sheet and photo import, AI reading, machines, Telegram (with a fake Telegram), second wave, rate limits, ratings, stats, admin and bad input. The accounts are deleted afterwards |
| `npm run typecheck`, `npm run lint` | In both apps |

## 15. Project structure and other docs

```text
Part-finder/
├── frontend/              Next.js app: all pages and components
│   ├── app/(factory)/     Engineer and manager pages
│   ├── app/(seller)/      Shop dashboard pages
│   ├── components/        Shared UI (meter, map, part cards, importer…)
│   ├── lib/               API client, types, hooks, money and time
│   ├── messages/en.json   Every text in the app
│   └── mocks/             Demo data and the in-browser demo backend
├── backend/               Next.js API only
│   ├── app/api/           One folder per route
│   ├── ai/                Gemini, part matching, substitute rules, sheet reading
│   ├── lib/               Login, database, Telegram bot, events
│   ├── scripts/           Migrate, seed, live checks, Telegram scripts
│   └── tests/             npm test
├── supabase/migrations/   The database as SQL files
├── demo-video/            Scripts that film the demo video and these screenshots
└── docs/                  Screenshots and media for this README
```

| Document | What is in it |
|---|---|
| [APP_SPEC.md](APP_SPEC.md) | Users, permissions, user stories, screens, business rules, edge cases |
| [PLAN.md](PLAN.md) | Architecture, demo script, pitch outline, growth plan |
| [FRONTEND.md](FRONTEND.md) | Screens, components, UI states |
| [BACKEND.md](BACKEND.md) | Database, API routes, Telegram, security |
| [AI_ML.md](AI_ML.md) | Part identification, substitutes, stock import |
| [GETTING_STARTED.md](GETTING_STARTED.md) | Accounts, setup, team workflow |
| [TEAM_PLAN.md](TEAM_PLAN.md) | Who does what, day-by-day plan |
| [backend/README.md](backend/README.md) | Backend setup and rules to keep |

## 16. What comes next

**Growing area by area:**

| Stage | Who | Goal |
|---|---|---|
| 1. Seed (month 1–2) | 5 factories and 15 dealers and repair shops in **Hingna MIDC** | The first 50 requests, measuring time to find a part |
| 2. Fill the area (month 3–6) | 30+ factories in Hingna, each also selling its idle spares | Most common parts available within 5 km |
| 3. Next clusters | Butibori MIDC, MIHAN, Kalamna | Requests across clusters (25 km radius) |
| 4. Vidarbha and beyond | Amravati, Chandrapur, Wardha | A regional parts network |

**Features on the roadmap:** UPI payments, delivery partners, failure prediction from maintenance logs, ERP integration, the official WhatsApp Business API, and voice search in Hindi and Marathi.

---

<div align="center">
<sub>Built for the Vidarbha Junction Hackathon 2027. All shops, factories and stock in the demo are made up.</sub>
</div>
