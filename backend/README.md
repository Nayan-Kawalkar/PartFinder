# PartFinder backend

The API and the AI. No screens: those are in `../frontend`, which passes every `/api` call on to this app.

| Folder | What is in it |
|---|---|
| `app/api/` | The API routes. So far `identify` (photo to part) and `health` |
| `ai/` | Gemini, the prompt, part matching, substitute rules |
| `tests/` | Run with `npm test`. No key or internet needed |

## Run it on your computer

1. `npm install`
2. Copy `.env.example` to `.env.local` and paste in a free Gemini key from https://aistudio.google.com
3. `npm run dev`, then open http://127.0.0.1:4000/api/health. `aiReady` should be `true`.
4. In `../frontend/.env.local`, set `NEXT_PUBLIC_USE_AI=true`, then run `npm run dev` there as well.

Google may use free-tier photos to improve its products, so send demo photos only.

## How a photo becomes a part

1. `ai/gemini.ts` asks Gemini to read the photo: brand, printed number, confidence.
2. `ai/match.ts` looks the number up in the catalogue. Standard bearing and belt numbers are decoded by fixed rules, not by AI.
3. The app only pre-selects a part if its number is really printed in the photo and fits one part. Otherwise the engineer chooses.

## For the next routes

- Types are shared. `@/lib/types` is `../frontend/lib/types.ts`, so there is only one copy.
- `ai/catalogue.ts` returns the demo parts. Return the `parts` table there and nothing else in `ai/` changes.
- `findSubstitutes()` in `ai/substitutes.ts` is ready for `GET /api/search`.
- The photo cache and the daily limit are in memory. Move them to the `ai_cache` table before real use.
- There is no login check yet. Anyone who can reach `/api/identify` can use up the daily limit.
