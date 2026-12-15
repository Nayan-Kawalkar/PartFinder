# PartFinder — Application Specification (Handover Document)

> **Read this first if you are building PartFinder.** It describes *what* the app must do, for whom, on every screen, with the rules and acceptance criteria. *How* to build it is in the technical files:
> [`PLAN.md`](./PLAN.md) (overview) · [`FRONTEND.md`](./FRONTEND.md) · [`BACKEND.md`](./BACKEND.md) · [`AI_ML.md`](./AI_ML.md) · [`GETTING_STARTED.md`](./GETTING_STARTED.md) (dev setup)
>
> If this spec and a technical file disagree, **this spec wins** for behaviour, and the technical file wins for implementation details. Raise the conflict with the project lead.

---

## 1. Product summary

**PartFinder** helps factory maintenance teams find a missing spare part nearby and get a stopped machine running again.

**The promise:** *"Machine stopped → right part located and confirmed by a seller in under 15 minutes."*

**How it works in five steps**
1. The engineer reports the broken part (photo, QR on the machine, part number or voice).
2. AI identifies the exact part and the engineer confirms it.
3. The app shows nearby sellers who have it in stock, or a safe substitute.
4. The engineer sends an urgent request; nearby sellers get a Telegram alert.
5. The first seller to accept gets the order; the factory sees it live.

**Three things the official problem statement asks for, and must be visible in the demo:**
- **Nearby factories are sources too**, not only dealers (Epic H).
- **Works with imperfect data** from paper and basic spreadsheets (Epic I).
- **Starts in one industrial area and grows** (see PLAN.md §12b).

**Out of scope for version 1:** payments, delivery tracking, seller ratings written by users, ERP integration, iOS/Android store apps (the app is a PWA).

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Engineer** | Factory maintenance person who reports breakdowns and requests parts |
| **Seller** | Anyone who supplies parts: a dealer, repair shop, or another factory with spare stock |
| **Factory admin** | Manages a factory's machines, users and settings |
| **Platform admin** | PartFinder team member; manages the catalog and verifies sellers |
| **Part** | An item in the master catalog (e.g. "SKF 6205-2RS deep groove ball bearing") |
| **Specs** | Measurable properties of a part (bore 25 mm, coil voltage 24 VDC…) |
| **Substitute** | A different part that matches all *hard* specs of the requested part |
| **Breakdown** | An event where a machine stops; starts the downtime meter |
| **Urgent request** | A request for a part, sent to nearby sellers |
| **Machine Passport** | A page for one machine, opened by scanning its QR sticker, listing its parts |
| **Downtime meter** | Timer + money lost since the breakdown started |
| **Radius** | Search distance from the factory (default 5 km) |
| **Confidence** | AI's score (0–1) of how sure it is about the identified part |
| **Factory spare stock** | Idle parts in a factory's own stores that it is willing to sell or lend to other factories |
| **Ask nearby** | Part of an urgent request that also alerts likely holders who never listed the part |
| **Condition** | New, used (working) or refurbished, shown on every stock item |
| **Procurement** | The person in a factory who approves purchases; sees prices and seller details on the request |

---

## 3. Users and permissions

| Action | Engineer | Factory admin | Seller | Platform admin |
|---|:-:|:-:|:-:|:-:|
| Report breakdown / identify part | ✅ | ✅ | – | ✅ |
| Search stock, see sellers | ✅ | ✅ | – | ✅ |
| Send urgent request | ✅ | ✅ | – | – |
| See own factory's requests and history | ✅ | ✅ | – | ✅ (all) |
| Manage machines + print QR | – | ✅ | – | ✅ |
| Set downtime cost per hour | – | ✅ | – | – |
| Manage own inventory | – | – | ✅ | ✅ (all) |
| See requests sent to them, accept/decline | – | – | ✅ | – |
| Edit master parts catalog | – | – | – | ✅ |
| Verify sellers | – | – | – | ✅ |
| See shortage heatmap | – | ✅ (own area) | ✅ | ✅ |

A factory acting as a seller has **both** a factory account and a seller profile linked to the same login.

---

## 4. User stories with acceptance criteria

Priority: **P0** = must have for the demo · **P1** = should have · **P2** = nice to have.

### Epic A — Accounts & onboarding

**A1 (P0) Sign in.** As any user, I can sign in with my phone number (OTP) or email magic link.
- Given a new phone number, when OTP is verified, then I'm asked to choose a role: *Factory* or *Seller*.
- Session lasts 30 days on the same device.
- A `/demo` route signs in a prepared demo account (demo builds only).

**A2 (P0) Factory setup.** As a factory admin, I set my factory name, area, and location.
- Location is set by "Use my current location" or dropping a pin on a map.
- Downtime cost per hour defaults to ₹5,000 and can be edited (₹500–₹5,00,000).

**A3 (P0) Seller setup.** As a seller, I set shop name, type (dealer / repair shop / factory), phone, address, and pin location.
- New sellers are marked **Unverified** until a platform admin verifies them. Unverified sellers still get requests but show an "Unverified" tag to factories.

**A4 (P0) Connect Telegram.** As a seller, I tap "Connect Telegram", which opens the bot with a one-time link; after tapping **Start**, my dashboard shows "Telegram connected ✅".
- Link expires after 15 minutes.
- A seller without Telegram still appears in search results (factories can call or WhatsApp them) but gets no automatic alerts. Dashboard shows a yellow banner: "Connect Telegram to receive urgent orders."

### Epic B — Report & identify a part

**B1 (P0) Report breakdown.** As an engineer, I tap **Report breakdown** on the home screen.
- The downtime meter starts immediately (time saved on device and server).
- I can optionally pick which machine stopped (list of my factory's machines).

**B2 (P0) Identify by photo.** As an engineer, I take or upload a photo and get the identified part.
- Result appears within **5 seconds** on 4G for a typical photo (p95 ≤ 8 s).
- Result shows: photo, part name, brand, part number, key specs, confidence bar.
- If the photo is blurry/dark/part not visible, I see a specific tip and a **Retake** button.

**B3 (P0) Confirm part.** As an engineer, I must confirm the part before searching.
- Confidence ≥ 0.85: best match pre-selected, one tap to confirm.
- 0.70–0.85: best match pre-selected, two alternatives visible below.
- < 0.70: nothing pre-selected; I must pick one of the top 3 or choose "None of these".
- "None of these" opens part-number entry; if still unknown, I can send an **Unknown part request** with the photo and a short description.

**B4 (P0) Identify by part number.** Typing at least 3 characters shows up to 8 matching catalog parts (tolerant to spaces, dashes, and O/0 mix-ups).

**B5 (P1) Identify by QR.** Scanning a machine's QR opens its Machine Passport; tapping a part goes straight to search (no AI needed, confidence = 1).

**B6 (P1) Identify by voice.** Hold the mic for up to 10 s, speak in Hindi, Marathi or English; the transcript is shown, then the normal confirm screen.

### Epic C — Find stock

**C1 (P0) Nearby exact matches.** After confirming, I see sellers within 5 km with the part in stock (qty > 0).
- Sorted by distance, then price.
- Each seller card: name, type, verified tag, distance (km, 1 decimal), price (₹), quantity, "stock updated X ago", Call and WhatsApp buttons.
- Map shows the factory and all sellers; tapping a pin highlights the card and vice versa.

**C2 (P0) Substitutes.** If there are no exact matches (or I toggle "Show substitutes"), I see safe substitutes with sellers.
- Each substitute shows ✓ match reasons and ⚠️ warnings.
- Every substitute card shows: "⚠️ Check fit and rating before installing."
- A part that fails any hard spec rule must **never** be shown.

**C3 (P0) Expand radius.** If nothing is found, I can expand to 10 km, then 25 km.

**C4 (P1) Stale stock.** Stock not updated for 7+ days shows "Stock may be outdated" in grey.

### Epic D — Urgent request

**D1 (P0) Send request.** I tap **Send urgent request**; a confirmation sheet shows: part, substitutes allowed (toggle, default on), radius, and "N sellers will be alerted". Tap **Send**.
- Maximum 10 sellers alerted per request (closest first).
- Only one open request per part per factory at a time; a second attempt opens the existing request.

**D2 (P0) Seller alert.** Each alerted seller gets a Telegram message within **3 seconds** with Accept / Decline buttons (text in §8).

**D3 (P0) Accept.** A seller taps Accept, then picks an ETA (15 / 30 / 60 / 120 min) and confirms price (pre-filled from inventory, editable).
- The seller also chooses **We deliver** or **Ready for pickup**; pickup shows the shop address and a directions link to the factory after the seller wins.
- The **first** seller to complete Accept wins. All others who tap Accept later see "Already taken by another seller."
- The winning seller's Telegram message changes to show the factory name, address, map link and contact number.

**D4 (P0) Live status.** As the engineer, my request screen updates without refresh: sent → delivered to N → each decline/accept appears as it happens.
- On accept: seller card with price, ETA, Call, WhatsApp, Directions.

**D5 (P0) Mark received.** I tap **Part received**; the meter stops; I see the impact screen: total downtime, estimated money lost, and estimated money saved compared with the factory's typical wait (default 24 h).

**D6 (P1) Expiry.** If nobody accepts within 30 minutes, status becomes **Expired**; I get options: *Widen radius & resend*, *Call sellers*, *Cancel*.

**D7 (P1) Cancel.** I can cancel an open or accepted request; alerted sellers get "Request cancelled by factory".

### Epic E — Seller tools

**E1 (P0) Inventory list.** Table of my stock: part, part number, qty, price, last updated; search box; edit qty/price inline; delete with confirmation.

**E2 (P0) Add stock manually.** Search the catalog, pick a part, enter qty (≥ 0) and price (₹1–₹10,00,000).

**E3 (P1) Add stock by Telegram.** Send the bot a photo, voice note or text; the bot replies with extracted rows and **Save all / Edit**; nothing is saved without confirmation.

**E4 (P0) Spreadsheet upload.** Replaced by **I1** below (any messy spreadsheet, not only a fixed template).

**E5 (P0) Incoming requests.** Dashboard lists requests sent to me, live, with the same Accept/Decline as Telegram.

### Epic F — Machines (factory admin)

**F1 (P1) Add machine.** Name, model, location in plant, and its parts (pick from catalog).
**F2 (P1) Print QR.** Generate a printable A4 sheet of QR stickers (6 per page) with machine name under each code.
**F3 (P2) Replacement history.** Machine page shows past requests for that machine.

### Epic G — Insights

**G1 (P2) Shortage heatmap.** Map of request counts by area and part category for the last 30 days; filter by category.
**G2 (P2) Factory stats.** Total requests, average time to accept, total downtime saved this month.

### Epic H — Factory spare stock (factories as sellers)

**H1 (P0) List idle spares.** As a factory admin, I can mark parts in my stores as **Available to others**, with qty, price (or "Lend / swap — call me") and condition.
- My factory then appears on other factories' maps with a 🏭 *Factory* tag.
- Only items marked available are shown; the rest of my store stays private.

**H2 (P0) Receive requests as a factory.** When another factory needs a part I listed, I get the same Telegram alert and can accept like any seller.

**H3 (P1) Reserve for own use.** I can set a minimum quantity to keep (e.g. keep 2); only stock above that is offered.

### Epic I — Works with imperfect data

**I1 (P0) Upload any spreadsheet.** As a seller or factory, I upload an Excel/CSV in *my own format* (any column names, mixed units, Hindi words, blank cells).
- AI suggests a column mapping (e.g. "Item" → name, "Qty." → quantity, "Rate" → price); I can change it before import.
- Each row is matched to the catalog; rows show ✅ matched · 🟡 please check · ❌ unknown.
- Unknown rows are still saved as **free-text stock** (searchable by text) instead of being thrown away.
- Nothing is saved until I press **Import**.

**I2 (P1) Photo of a paper register.** I photograph a page of my stock book; AI turns it into the same review table as I1.

**I3 (P1) Quick add by Telegram text.** `6205 2RS x12 @180` → bot confirms and saves.

**I4 (P0) Requests work without listings.** Even if nobody has listed the part, an urgent request still reaches nearby sellers of that category (see J1).

### Epic J — Ask nearby & trust

**J1 (P0) Ask nearby.** An urgent request alerts (a) sellers with the part listed, then (b) other nearby dealers, repair shops and factories in the same category who *might* have it, marked "Do you have this?".
- (b) sellers reply **I have it** (then the normal Accept flow) or **No**.
- A seller who says "I have it" is asked "Add it to your stock list?" so listings improve over time.

**J2 (P0) Trust signals.** Every seller card shows: Verified badge, completed orders count, typical response time, condition of the item, "stock updated X ago".

**J3 (P1) Rate after delivery.** After "Part received", the engineer gives a 1–5 rating and can flag "Wrong / bad part". Two flags hide a seller until an admin reviews.

**J4 (P1) Procurement view.** The factory admin sees all requests with seller, price, condition and ETA, and can export them as a CSV for records.

---

## 5. Screen specifications

Each screen lists: purpose · content · actions · states. Field validation is in §7.

### 5.1 Home — engineer (`/`)
- **Content:** factory name; big **🔧 Report breakdown** button (orange, full width); "Active requests" cards (part, status pill, live meter); "Recent parts" chips (tap = search again).
- **Actions:** Report breakdown → §5.2. Tap active request → §5.6.
- **Empty state:** "No breakdowns right now 👍".

### 5.2 Report part (`/scan`)
- **Content:** downtime meter (small, top); machine picker (optional); 4 tabs: Photo · QR · Part number · Voice.
- **Photo tab:** camera button, gallery button, preview, **Identify** button, tip text.
- **States:** uploading (progress), identifying ("Reading nameplate…" skeleton), error (AI unavailable → "Type the part number instead" link opens Part number tab).

### 5.3 Confirm part (`/confirm/[id]`)
- **Content:** photo thumbnail; best match card (name, brand, part number, specs table, confidence bar with %); alternatives (radio cards); "None of these" link.
- **Actions:** **Confirm & find nearby** (disabled until a part is selected); Retake.

### 5.4 Nearby stock (`/results/[partId]`)
- **Content:** part header; toggle *Map / List*; radius chip (5 km ▾); "Show substitutes" toggle; exact match section; substitutes section; sticky **🚨 Send urgent request (N sellers)** button.
- **Empty state:** "No one within 5 km has this part" + *Search 10 km* + *Show substitutes* + *Send request anyway* (alerts sellers of that category who may stock it without listing).

### 5.5 Send request sheet (bottom sheet)
- Part, substitutes toggle, radius, number of sellers, **Send** / Cancel.

### 5.6 Request status (`/request/[id]`)
- **Content:** big downtime meter `00:14:32 · ₹1,210 lost`; status timeline; responses list (live); accepted seller card; **Part received ✅** button; Cancel request (text button).
- **After received:** impact screen with downtime, ₹ lost, ₹ saved, "Back to home".

### 5.7 Machine Passport (`/machines/[id]`)
- Machine name, model, photo, location; parts list grouped by category; each row → search. Factory admin sees Edit.

### 5.8 Seller dashboard (`/dashboard`)
- **Content:** Telegram status banner; today's stats (requests received, accepted, revenue estimate); incoming requests list (newest first, live); quick link to inventory.
- **Request row:** part, factory area, distance, time since sent, Accept / Decline (or final status).

### 5.9 Inventory (`/dashboard/inventory`)
- Table, search, **+ Add part**, **Upload CSV**, inline edit, delete.

### 5.10 Settings / profile
- Engineer: name, phone, language (English / हिंदी / मराठी).
- Factory admin: factory details, location, downtime cost, users (invite by phone).
- Seller: shop details, location, Telegram connect/disconnect.

---

## 6. Business rules

| ID | Rule |
|---|---|
| BR-1 | Default search radius 5 km; options 5 / 10 / 25 km. |
| BR-2 | Max 10 sellers alerted per request; closest first; exact-stock sellers before substitute-stock sellers. |
| BR-3 | First valid Accept wins; enforced by an atomic database update. |
| BR-4 | Open requests expire after 30 minutes without an accept. |
| BR-5 | One open request per (factory, part) at a time. |
| BR-6 | Substitutes must pass **all** hard spec rules for their category; a missing spec counts as a fail. |
| BR-7 | AI confidence thresholds: ≥ 0.85 pre-select · 0.70–0.85 pre-select + show alternatives · < 0.70 user must choose. |
| BR-8 | Downtime cost = elapsed hours × factory's cost per hour; shown rounded to nearest ₹10. |
| BR-9 | "Money saved" = (typical wait − actual downtime) × cost per hour; typical wait defaults to 24 h, editable in factory settings; never shown as negative. |
| BR-10 | Stock older than 7 days is flagged "may be outdated"; older than 30 days is hidden from search. |
| BR-11 | A seller's quantity is **not** reduced automatically on accept in v1 (seller updates stock themselves). Bot reminds them: "Update your stock?". |
| BR-12 | Sellers only see the factory's exact address and phone **after** they win the request; before that, only area and distance. |
| BR-13 | All prices are in INR, whole rupees, including GST (shown as "incl. GST"). |
| BR-14 | Times are shown in IST; stored in UTC. |
| BR-15 | Factory spare stock is only visible when marked *Available to others*; minimum-keep quantity is never offered. |
| BR-16 | Alert order: sellers with listed stock first, then "ask nearby" sellers in the same category; total still ≤ 10 per wave. If no accept in 10 min, a second wave of up to 10 more goes out automatically. |
| BR-17 | Condition must be shown on every stock item; default "new" for dealers, "used" for factory spare stock unless changed. |
| BR-18 | Imported rows that don't match the catalog are kept as free-text stock and are found by text search, never silently dropped. |

---

## 7. Field validation

| Field | Rule |
|---|---|
| Phone | Indian mobile: `+91` + 10 digits starting 6–9 |
| Factory / shop name | 2–80 characters |
| Location | Required; must be inside India's bounding box |
| Downtime cost / hour | Integer ₹500–₹5,00,000 |
| Part number search | 3–40 characters |
| Photo | JPEG/PNG/WebP/HEIC, ≤ 5 MB after compression; resized to max 1024 px |
| Voice | ≤ 10 seconds, ≤ 2 MB |
| Quantity | Integer 0–100,000 |
| Price | Integer ₹1–₹10,00,000 |
| ETA | One of 15, 30, 60, 120 minutes |
| CSV | Columns `part_number,qty,price`; max 1,000 rows |

---

## 8. Messages and notifications (exact copy)

**Telegram — urgent request**
```
🚨 URGENT PART REQUEST
Part: {brand} {part_number} — {part_name}
{substitutes_line}            ← "Equivalent parts OK" or "Exact part only"
Factory area: {area} · {distance} km from you
Machine stopped {minutes} min ago
[✅ Accept]  [❌ Decline]
```

**Telegram — after Accept tap (ETA picker)**
```
How soon can you deliver?
[15 min] [30 min] [1 hour] [2 hours]
Price: ₹{price}  [✏️ Change price]
```

**Telegram — winner**
```
✅ Order confirmed!
Deliver to: {factory_name}, {address}
Contact: {engineer_name} {phone}
Map: {maps_link}
Please update your stock after delivery.
```

**Telegram — too late:** `⏱️ Already taken by another seller. Thanks for responding quickly!`
**Telegram — cancelled:** `❌ Request for {part_number} was cancelled by the factory.`
**Telegram — expired (to engineer, optional):** `No seller accepted within 30 min. Open PartFinder to widen the search.`

**In-app toasts**
- Request sent: "Alert sent to {n} sellers"
- Accepted: "🎉 {seller} accepted — arriving in ~{eta} min"
- Error: "Something went wrong. Your request was saved — try again." (never lose user input)

**WhatsApp click-to-chat (pre-filled text)**
```
Hi, I found your shop on PartFinder. Do you have {part_number} ({part_name}) in stock? Our machine is down at {area}. Need it urgently.
```

---

## 9. Edge cases

| Case | Expected behaviour |
|---|---|
| Two sellers accept at the same moment | Exactly one wins; other sees "Already taken" |
| Seller accepts after request cancelled/expired | "This request is no longer open" |
| Engineer has no internet when sending | Request queued on device; sent automatically when back online; banner shows "Waiting for internet" |
| AI service down or quota exhausted | Show "AI is busy — enter part number" and fall back to on-device OCR |
| Part not in catalog | Unknown-part request with photo + description goes to sellers of the closest category |
| Seller blocked the bot | Mark `telegram_chat_id` as inactive; show "Telegram disconnected" banner on their dashboard |
| Factory location not set | Block search; prompt to set location |
| Duplicate request for same part | Open the existing request (BR-5) |
| Photo contains people/faces | No special handling in v1; photos stay private (signed URLs) |
| Seller edits price during accept | Factory sees the new price before the seller is confirmed as the winner |

---

## 10. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Identify p95 ≤ 8 s; search ≤ 1.5 s; Telegram alert ≤ 3 s; live update ≤ 2 s |
| Devices | Mid-range Android (Chrome), 360 px wide screens; desktop Chrome/Edge for sellers |
| Network | Usable on 3G/4G; images compressed before upload |
| Availability | Demo-grade (free tiers); no SLA in v1 |
| Security | RLS on all tables; server-only secrets; webhook secret; HTTPS only |
| Privacy | Photos private; factory address only revealed to the winning seller; demo data only on free AI tier |
| Accessibility | Touch targets ≥ 48 px; contrast WCAG AA; status never shown by colour alone |
| Languages | English (v1 required); Hindi (P1); Marathi (P2) |
| Logging | AI calls, request lifecycle events, and errors logged with timestamps |

---

## 11. Analytics events (for the pitch numbers)

`breakdown_reported`, `identify_started`, `identify_completed {confidence, source, latency_ms}`, `part_confirmed {method: photo|qr|number|voice}`, `search_completed {exact_count, substitute_count, radius}`, `request_sent {sellers_alerted}`, `seller_response {accepted|declined, response_seconds}`, `request_accepted {minutes_since_breakdown}`, `part_received {downtime_minutes}`, `request_expired`.

Store in a simple `events` table; show totals on an admin page.

---

## 12. Release checklist (demo build)

- [ ] All P0 stories pass their acceptance criteria
- [ ] Seed data loaded; demo accounts work (`/demo`)
- [ ] Telegram webhook set to production URL and tested from two phones
- [ ] Demo photos pre-cached in `ai_cache`
- [ ] Supabase project opened in the last 24 h (not paused)
- [ ] QR stickers printed and tested
- [ ] Backup video recorded
- [ ] No secrets in the repo; `.env.example` up to date

---

## 13. Open questions for the project lead

1. Final product name and logo?
2. Which 2–3 "wow" features are in scope for the final round?
3. Will real dealers be onboarded before the event (needs consent for their names)?
4. Hindi/Marathi UI required for the demo, or English only?
5. Who owns the Telegram bot account and the Supabase/Vercel accounts after the hackathon?
