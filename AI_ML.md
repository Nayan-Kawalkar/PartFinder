# PartFinder — AI / ML Plan

> Owner: AI/ML dev · See [`PLAN.md`](./PLAN.md) for the overall plan and [`BACKEND.md`](./BACKEND.md) for the routes that call these modules.

## 1. What the AI does

| # | Capability | Where it's used | Model / technique |
|---|---|---|---|
| 1 | **Part identification** from a photo | `/api/identify` | Gemini multimodal (Flash) + structured JSON output |
| 2 | **Nameplate / part number OCR** | inside #1, backup OCR | Gemini; Tesseract.js fallback |
| 3 | **Catalog matching** | after #1 | Exact → fuzzy (pg_trgm) → embedding similarity |
| 4 | **Spec-safe substitutes** | `/api/search` | pgvector candidates + **rule checks** |
| 5 | **Stock listing through chat** | Telegram photo/voice → inventory | Gemini multimodal → JSON rows |
| 5b | **Messy spreadsheet & paper register import** | `/api/inventory/import/*` | Gemini column mapping + row cleaning + catalog matching |
| 6 | **Voice search (Hindi/Marathi/English)** | `/api/identify` audio | Gemini audio understanding → part query |
| 7 | **Shortage insights** (stretch) | `/admin/heatmap` | SQL aggregation (no ML needed) |
| 8 | **Failure prediction** (roadmap) | future | Time-series on maintenance logs |

**Design principle:** *the AI suggests, rules and people decide.* Every AI output has a confidence score, is confirmed by a person, and has a non-AI fallback.

## 2. Free setup
- Get a Gemini API key from Google AI Studio (free tier). Check the current free models and rate limits in AI Studio, since they change.
- SDK: `@google/genai` (Node)
- Use a **Flash**-class model for vision/OCR/audio (fast, free-tier friendly) and the **Gemini embedding** model for vectors (store 768 dims to match `vector(768)`; set `outputDimensionality: 768` if the model supports it)
- Keep all calls on the server (`lib/ai/gemini.ts`). Never call from the browser.
- Free-tier data may be used by Google to improve its products, so **use demo data only**.

```
lib/ai/
├── gemini.ts          # client + retry/backoff + timeout
├── prompts.ts         # all prompts in one place, versioned
├── schemas.ts         # zod + JSON schemas for outputs
├── identify.ts        # photo/text/audio → IdentifyResult
├── match.ts           # IdentifyResult → catalog partId + alternatives
├── substitutes.ts     # candidates + rule engine
├── extractStock.ts    # seller photo/voice → inventory rows
├── embed.ts           # spec_text → vector
└── eval/              # test set + scoring script
```

## 3. Part identification

### 3.1 Pipeline
```mermaid
flowchart TD
    A[Photo uploaded] --> B[SHA-256 hash]
    B --> C{In ai_cache?}
    C -- yes --> R[Return cached result]
    C -- no --> D[Gemini vision<br/>structured JSON]
    D --> E{Valid JSON?}
    E -- no --> F[Retry once with<br/>'fix JSON' prompt]
    E -- yes --> G[Normalize specs<br/>units, keys]
    F --> G
    G --> H[Match to catalog<br/>exact → fuzzy → vector]
    H --> I[Combine confidence]
    I --> J[Save to ai_cache]
    J --> R
    D -. quota / timeout .-> K[Tesseract.js OCR<br/>on client] --> H
```

### 3.2 Prompt (`prompts.ts`, v1)
```
You are an industrial maintenance expert identifying spare parts for factories in India.
Look at the photo and identify the part.

Rules:
- Read ALL visible text exactly (brand, part number, ratings) into visible_text.
- Only fill a spec if you can read it or it follows from a standard part number
  (e.g. bearing 6205 = 25mm bore, 52mm OD, 15mm width). Otherwise use null.
- Never invent a part number. If you can't read one, part_number = null.
- category must be one of: {CATEGORY_LIST}
- Give up to 3 candidates, best first, each with confidence 0..1.
- confidence reflects how sure you are of the EXACT part, not just the category.
Return only JSON matching the schema.
```

### 3.3 Output schema (`schemas.ts`)
```ts
export const IdentifySchema = z.object({
  visible_text: z.array(z.string()),
  candidates: z.array(z.object({
    category: z.enum(CATEGORIES),
    brand: z.string().nullable(),
    part_number: z.string().nullable(),
    name: z.string(),
    specs: z.record(z.union([z.number(), z.string(), z.null()])),
    confidence: z.number().min(0).max(1),
    reasoning: z.string().max(200),
  })).min(1).max(3),
  image_quality: z.enum(['good', 'blurry', 'too_dark', 'part_not_visible']),
});
```
Pass the JSON-schema version as `responseSchema` with `responseMimeType: 'application/json'`, so Gemini always returns parseable JSON.

### 3.4 Image quality
If `image_quality !== 'good'`, the UI shows a tip: "Move closer to the nameplate", "Turn on flash". This is cheap and makes the app feel smart.

## 4. Catalog matching & confidence

**Matching order** (`match.ts`):
1. **Exact** part number match (after normalizing: uppercase, remove spaces and dashes; `6205 2RS` = `6205-2RS`)
2. **Fuzzy** with `pg_trgm` similarity > 0.6 (handles OCR mistakes: `62O5` → `6205`)
3. **Vector**: embed `"{category} {brand} {name} {specs}"` → nearest catalog parts
4. No match → "Unknown part" flow: the engineer can still send a request with the photo + specs (sellers see the photo)

**Final confidence**
```
final = 0.5 * gemini_confidence
      + 0.3 * match_score        // 1.0 exact, trigram sim, or cosine sim
      + 0.2 * text_evidence      // 1.0 if part number was read from visible_text
```
Thresholds: **≥ 0.85** auto-select (still shows Confirm) · **0.70–0.85** confirm with alternatives shown · **< 0.70** must choose from the top 3 or type the part number.

## 5. Spec-safe substitutes (`substitutes.ts`)

**Step 1, candidates:** `similar_parts(partId)` RPC → top 10 by cosine similarity, same category.

**Step 2, rule engine:** each category has rules. A candidate must pass all **hard** rules. **Soft** differences become warnings.

```ts
const RULES: Record<Category, Rule[]> = {
  ball_bearing: [
    hard.equal('inner_dia_mm'), hard.equal('outer_dia_mm'), hard.equal('width_mm'),
    soft.equal('seal_type', 'Different seal type'),          // 2RS vs ZZ vs open
    soft.gte('dynamic_load_kn', 'Lower load rating'),
  ],
  v_belt: [ hard.equal('section'), hard.withinPct('length_mm', 1) ],
  contactor: [
    hard.equal('coil_voltage'), hard.gte('rated_current_a'),
    hard.equal('poles'), soft.equal('aux_contacts', 'Different auxiliary contacts'),
  ],
  mcb: [ hard.equal('rated_current_a'), hard.equal('curve'), hard.equal('poles'),
         hard.gte('breaking_capacity_ka') ],
  proximity_sensor: [ hard.equal('sensing_type'), hard.equal('output'),        // NPN/PNP
                      hard.equal('supply_voltage'), hard.equal('thread'),
                      soft.gte('sensing_range_mm', 'Shorter sensing range') ],
  oil_seal: [ hard.equal('shaft_dia_mm'), hard.equal('bore_dia_mm'), hard.equal('width_mm') ],
};
```

**Output per substitute**
```json
{
  "partId": "…",
  "score": 0.94,
  "matchReasons": ["Bore 25 mm ✓", "OD 52 mm ✓", "Width 15 mm ✓"],
  "warnings": ["Different seal type (ZZ metal shield vs 2RS rubber seal)"],
  "safe": true
}
```
Missing spec on either side counts as **failing** a hard rule. When unsure, don't suggest it. The UI always shows "⚠️ Verify before fitting."

**Why this design wins judges:** embeddings find candidates quickly, and rules guarantee safety you can explain. You can point to exactly *why* a part was suggested.

## 6. Spec normalization
All specs use one naming system so rules and embeddings work across brands:
- Keys in `snake_case` with units: `inner_dia_mm`, `rated_current_a`, `coil_voltage` (`"24VDC"`, `"230VAC"`), `length_mm`
- Unit conversion: inches → mm, `"25 mm"` → `25`
- Standard part-number decoders (deterministic, no AI): bearings `62xx` → bore = `xx × 5` mm for xx ≥ 04 (00=10, 01=12, 02=15, 03=17); V-belt `B-52` → section B, length from inches
- `spec_text` for embeddings: `"ball bearing deep groove bore 25mm outer 52mm width 15mm seal 2RS"`

## 7. Stock listing through chat (`extractStock.ts`)
Sellers send the Telegram bot:
- 📷 a photo of a shelf, box labels or a handwritten stock list
- 🎤 a voice note: *"6205 bearing baara piece, ek sau assi rupaye"*
- ✍️ text: `6205 2RS x12 @180`

**Prompt idea:** "Extract inventory rows. Hindi/Marathi/Hinglish numbers allowed (baara = 12, assi = 80). Return `[{part_number, name, qty, price_inr, confidence}]`. Don't guess missing values."

Flow: extract → match each row to the catalog (§4) → bot replies with a summary and **[✅ Save all] [✏️ Edit]** buttons → saved only after confirmation.

## 7b. Messy spreadsheet & paper register import (imperfect data)

The problem statement says small factories keep stock **on paper or in basic spreadsheets**. This module turns that into usable stock.

**Spreadsheet flow**
1. Parse the file with SheetJS → header row + first 20 rows.
2. **Column mapping (one Gemini call):** send headers + sample rows → JSON `{ "Item Name": "name", "Qty.": "qty", "Rate": "price", "Make": "brand", "Remarks": "ignore" }`. Handle Hindi/Hinglish headers (*maal*, *naam*, *sankhya*, *dar*).
3. **Row cleaning (rules first, AI only for hard rows):**
   - Numbers: `"12 nos"` → 12, `"Rs. 180/-"` → 180, `"baara"` → 12
   - Part numbers: uppercase, remove spaces, fix O↔0 and I↔1 inside digit groups
   - Units: inches → mm
4. **Match each row to the catalog** with the same pipeline as §4 (exact → trigram → vector). Status: ✅ ≥ 0.85 · 🟡 0.6–0.85 · ❌ below.
5. Unmatched rows are kept as `free_text` stock (searchable), never dropped.
6. The user reviews the table and presses **Import**.

**Paper register photo flow:** photo → Gemini: "Extract table rows from this handwritten/printed stock register. Return `[{name, part_number, qty, price, confidence}]`. Use null when unreadable." → same steps 3–6.

**Test set:** make 3 deliberately messy sample files (different column names, Hindi headers, blanks, merged cells) and 2 register photos. Measure % of rows matched correctly. Use these in the demo.

## 8. Voice search (engineer)
Record ≤ 10 s → send audio to Gemini with: "Transcribe (Hindi/Marathi/English) and extract the part request as JSON `{transcript, category, part_number, specs}`." → same matching pipeline. Show the transcript so the user can check it.

## 9. Embeddings (`embed.ts`)
- Generate for every catalog part during seeding (batch, with a small delay to stay within free-tier RPM)
- Store in `parts.embedding vector(768)` with an HNSW index
- Re-embed when specs change

## 10. Reliability & cost control
| Technique | Detail |
|---|---|
| **Cache** | `ai_cache` keyed by SHA-256 of the compressed image. Repeat demo photos are instant. |
| **Compress first** | Client resizes to ~1024 px. Fewer tokens, faster responses. |
| **Timeout + retry** | 15 s timeout, 1 retry with exponential backoff on 429/5xx |
| **Fallbacks** | Tesseract.js OCR → fuzzy match; manual part number input |
| **Pre-warm** | Run all demo photos once on demo morning so they're cached |
| **Quota watch** | Log each call (model, latency, success) to a `ai_logs` table; show counts on an admin page |
| **Prompt versioning** | `PROMPT_VERSION` saved with each result; change prompts without breaking the cache |

## 11. Evaluation (do this, then quote the numbers in the pitch)
Build `eval/dataset/`: **30–50 real photos** of parts (take them at a local dealer or repair shop) + `labels.json` with the correct part number.

Metrics (`npm run eval`):
- **Top-1 accuracy:** correct part is the first candidate
- **Top-3 accuracy:** correct part is in the candidates
- **Category accuracy**
- **Substitute precision:** % of suggested substitutes a human expert says are truly compatible (target 100% on hard specs)
- **Latency p50 / p95**

Example pitch line: *"On 40 real photos from Gandhibagh market, we reached 85% top-1 and 97% top-3 accuracy, and 100% spec safety on substitutes."* (Use your own measured numbers.)

## 12. Responsible AI notes
- The AI never places an order; a person always confirms
- Substitute warnings are always visible; the AI never says a part is "identical" unless the part numbers match
- Free-tier data stays demo-only; production moves to a paid tier with no training on customer data
- Photos are stored privately with signed URLs

## 13. Roadmap (pitch slide)
- **Failure prediction:** log part replacements per machine → estimate mean time between failures → "Bearing on Machine 3 likely to fail in ~10 days, 2 in stock nearby"
- **Fine-tuned image model** for common parts once enough labelled photos exist (works offline on the device)
- **Demand forecasting** for sellers from the shortage heatmap

## 14. Build order
1. `gemini.ts` client + `IdentifySchema` + identify prompt → test in a script on 5 photos
2. Normalization + part-number decoders
3. `match.ts` (exact → trigram → vector) + embeddings in seed
4. Wire into `/api/identify` with cache
5. `substitutes.ts` rule engine + unit tests per category
6. Stock extraction for the Telegram bot
7. Voice
8. Eval dataset + script → put the numbers in the pitch
