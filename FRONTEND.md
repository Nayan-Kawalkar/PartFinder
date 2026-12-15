# PartFinder — Frontend Plan

> Owner: Frontend dev · See [`PLAN.md`](./PLAN.md) for the overall plan and [`BACKEND.md`](./BACKEND.md) for the API contract.

## 1. Goals
- **Phone first:** the engineer uses one hand on a noisy shop floor. Big buttons, few steps.
- **Three taps to request:** report → confirm part → send request.
- **Feels instant:** loading skeletons, optimistic updates, live status.
- **Installable PWA:** works from the home screen, with no Play Store.
- **Works on a slow connection:** catalog cached, photos compressed before upload.

## 2. Stack
| Need | Choice |
|---|---|
| Framework | Next.js 14+ App Router, TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Icons | lucide-react |
| Map | `react-leaflet` + OpenStreetMap tiles |
| QR scan | `html5-qrcode` |
| QR generate | `qrcode` |
| Camera | `<input type="file" accept="image/*" capture="environment">` (most reliable on mobile) |
| Image compression | `browser-image-compression` (resize to ~1024 px, about 200 KB) |
| Data fetching | TanStack Query |
| Realtime | `@supabase/supabase-js` channel subscriptions |
| Forms | react-hook-form + zod |
| PWA | `@ducanh2912/next-pwa` (or Serwist) + `manifest.json` |
| Backup OCR | `tesseract.js` (loaded only when needed) |
| Voice | Browser `MediaRecorder` → upload to `/api/identify` (audio) |

## 3. App areas & routes

### A. Factory app (engineer, phone)
| Route | Screen | Purpose |
|---|---|---|
| `/` | Home | Big **"Report breakdown"** button, active requests, recent parts |
| `/scan` | Report part | 3 tabs: 📷 Photo · 🏷️ Scan QR · ⌨️ Part number · 🎤 Voice |
| `/confirm/[identifyId]` | Confirm part | AI result, confidence bar, specs, top-3 options, **Confirm** |
| `/results/[partId]` | Nearby stock | Map + list, filters, **Substitutes** section, **Send urgent request** |
| `/request/[id]` | Live status | Downtime meter, seller responses arriving live, accepted card, call / WhatsApp buttons |
| `/machines/[id]` | Machine passport | Machine info + list of parts → tap one to search |
| `/history` | History | Past requests, downtime saved |
| `/spares` | Our spare stock | Factory admin lists idle spares (available to others, min keep, condition) and imports a spreadsheet or register photo |

### B. Seller dashboard (web, also works on mobile)
| Route | Screen |
|---|---|
| `/dashboard` | Incoming requests (live), accept/decline, today's stats |
| `/dashboard/inventory` | Stock table: add/edit, condition, "add by photo" |
| `/dashboard/import` (also `/spares/import`) | Upload any Excel/CSV or register photo → column mapping (editable dropdowns) → review table (✅ / 🟡 / ❌ per row, editable) → **Import** |
| `/dashboard/profile` | Shop details, location pin, **Connect Telegram** button (deep link to the bot) |

### C. Admin / demo
| Route | Screen |
|---|---|
| `/admin/heatmap` | Shortage heatmap (wow feature) |
| `/admin/machines` | Create machines + print QR stickers |

## 4. Screen details

### 4.1 Home (`/`)
- Header: factory name, a small Telegram/online status dot
- **Primary CTA:** a large red "🔧 Report breakdown" button
- Cards for active requests with live status
- "Quick reorder": parts this factory requested recently

### 4.2 Report part (`/scan`)
- **Photo tab:** camera → compress → preview → "Identify". Tip: "Include the nameplate or any printed number."
- **QR tab:** live camera scanner → goes to `/machines/[id]`
- **Part number tab:** text input with autocomplete (`/api/search?q=`)
- **Voice tab:** hold to record (max 10 s) → shows the transcript → identify
- When a breakdown starts, save `breakdown_started_at` (in `localStorage` and the backend) for the downtime meter

### 4.3 Confirm (`/confirm/[id]`)
- Part photo + AI result card: category, brand, part number, specs table
- **Confidence bar:** green ≥ 0.85, amber 0.7–0.85, red < 0.7
- If below 0.7: show the **top 3 options** as radio cards + "None of these → enter part number"
- Buttons: **Confirm & search** / Retake photo

### 4.4 Results (`/results/[partId]`)
- Toggle between **map and list** (map on top, list in a bottom sheet on mobile)
- Map pins: green = in stock, amber = substitute, blue = the factory's location
- Seller card: name, type tag (🏪 dealer / 🔧 repair shop / 🏭 factory), distance, price, qty, **condition** (new / used / refurbished), trust row (✔ Verified · 23 orders · replies in ~4 min), "updated 2 h ago"
- Map pins use a different shape for factories, so judges see that nearby factories are sources too
- **Substitutes section** (when the exact part is missing): substitute card with a "Why it matches" list (✓ inner Ø 25 mm, ✓ outer Ø 52 mm…) + a ⚠️ "Verify before fitting" note
- Sticky bottom button: **🚨 Send urgent request to N sellers**
- Each seller also gets a **WhatsApp** button → `https://wa.me/91XXXXXXXXXX?text=<encoded message>`

### 4.5 Live status (`/request/[id]`)
- **Downtime meter** at the top: `HH:MM:SS` + `₹ lost`. The cost per hour comes from factory settings (default ₹5,000/hr). Updates every second on the client.
- Timeline: Sent → Delivered to 6 sellers → 2 viewed → **Accepted**
- Responses appear live (Supabase Realtime on `requests` + `responses`)
- Accepted card: seller, price, ETA, 📞 Call, WhatsApp, 🗺️ Directions (OSM / Google Maps link)
- Button: "Part received ✅" → stops the meter → shows the **impact screen** ("Downtime: 14 min · Saved ≈ ₹X")

### 4.6 Seller inventory
- Data table with search, edit-in-place quantity and price
- "Add by photo" → `/api/inventory/extract` → editable rows → save
- CSV upload with a template download

## 5. Components
```
components/
├── layout/       AppShell, BottomNav, Header
├── scan/         PhotoCapture, QrScanner, PartNumberInput, VoiceRecorder
├── part/         PartCard, SpecTable, ConfidenceBar, TopGuesses
├── map/          SellerMap (dynamic import, ssr:false), SellerPin
├── seller/       SellerCard, SubstituteCard, WhatsAppButton
├── request/      DowntimeMeter, RequestTimeline, ResponseCard, ImpactSummary
├── inventory/    InventoryTable, PhotoToStock, CsvUpload
└── ui/           shadcn components
```

**Note:** Leaflet uses `window`, so always load the map with `dynamic(() => import('./SellerMap'), { ssr: false })`.

## 6. State & data
- **Server state:** TanStack Query (`useIdentify`, `useSearch`, `useRequest`)
- **Realtime:** one hook, `useRequestLive(requestId)`, subscribing to:
  ```ts
  supabase.channel(`req-${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'requests', filter: `id=eq.${id}` }, onReq)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'responses', filter: `request_id=eq.${id}` }, onResp)
    .subscribe();
  ```
- **Local:** current breakdown timer, last location, cached parts catalog (IndexedDB through the service worker)

## 7. PWA setup
- `public/manifest.json`: name, short_name "PartFinder", `display: standalone`, theme color, icons 192/512
- Service worker: cache the app shell + `/api/parts/catalog` (stale-while-revalidate)
- Offline screen: "No internet — you can still enter the part number; the request will send when you're back online" (queue in IndexedDB)
- Ask for geolocation once and store the factory location in the profile

## 8. Design system
- **Colours:** Industrial — deep blue `#1E3A8A` (primary), safety orange `#F97316` (urgent CTA), green `#16A34A` (in stock / success), amber `#F59E0B` (substitute / warning), red `#DC2626` (downtime)
- **Type:** Inter / system; minimum 16 px body; numbers in tabular figures for the meter
- **Touch targets:** at least 48 px; primary CTAs 56 px tall, full width
- **Languages:** English + Hindi (+ Marathi stretch) with `next-intl`; keep strings in `messages/*.json`
- **Accessibility:** colour is never the only signal (icons + text), good contrast in bright factory light

## 9. UI states checklist (judges notice these)
- [ ] Loading skeletons for identify (with a "Reading nameplate…" message), search and map
- [ ] Empty: "No sellers within 5 km — expand to 15 km?" button
- [ ] Error: AI failed → "Enter part number instead"
- [ ] Low confidence → top-3 picker
- [ ] Offline banner
- [ ] Request expired after 30 min with no accept → "Widen search / call sellers"

## 10. Build order
1. App shell, routing, Tailwind/shadcn, PWA manifest, deploy
2. Results page with **mock JSON** (map + list) ← the API contract is all that's needed
3. Scan → photo capture + compression → mock identify → confirm page
4. Connect to the real `/api/search`, `/api/identify`
5. Request page + Realtime + downtime meter
6. Seller dashboard + inventory
7. QR passport, voice, heatmap
8. Polish: animations (Framer Motion, kept light), i18n, states checklist

## 11. Demo prep
- Seed account auto-login for the demo (`/demo` route that signs in a demo user)
- Preloaded demo photos on the phone (bearing, contactor, V-belt)
- Printed QR stickers on a cardboard "machine"
- Phone screen mirrored to the projector (scrcpy / AirServer)
