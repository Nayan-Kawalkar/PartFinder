# PartFinder backend

The API, the AI and the database. No screens: those are in `../frontend`, which passes every `/api` call on to this app.

| Folder | What is in it |
|---|---|
| `app/api/` | The API routes, one folder per address |
| `lib/` | Login, database access, input checks, and turning database rows into the app's types |
| `ai/` | Gemini, the prompt, part matching, substitute rules |
| `scripts/` | Demo data, and a test of the running app |
| `tests/` | Run with `npm test`. No key or internet needed |
| `../supabase/migrations/` | The database, as SQL files |

## Set it up

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in: a free Gemini key from https://aistudio.google.com, and the Supabase values.
3. Put `SUPABASE_DB_URL` in `.env.local` (dashboard > **Connect** > **Session pooler**, with your database password filled in), then run `npm run db:migrate`. It runs the files in `../supabase/migrations/` that have not run yet. Pasting each file into the dashboard's **SQL Editor** also works.
4. `npm run seed` adds the demo parts, shops, stock and the demo account.
5. `npm run dev`, then open http://127.0.0.1:4000/api/health. `aiReady` and `databaseReady` should be `true`.
6. In `../frontend/.env.local`, set `NEXT_PUBLIC_USE_MOCKS=false` and `NEXT_PUBLIC_DEMO_LOGIN=true`, then run `npm run dev` there as well.

`npm run check:live` tests the running backend with four throw-away accounts, and deletes them afterwards.

**Before a demo:** open the app (free Supabase projects pause after a quiet week) and run `npm run seed`. It resets the demo, and stock older than 30 days is hidden from search.

Google may use free-tier photos to improve its products, so send demo photos only.

## Switch on Google login

1. In Google Cloud, create an OAuth client of type **Web application**. Its redirect address is shown in the Supabase dashboard under **Authentication > Sign In / Providers > Google**.
2. Paste the client id and secret there and switch Google on.
3. Under **Authentication > URL Configuration**, add the app's address followed by `/**`, such as `http://localhost:3000/**` (or `3001` when port 3000 is taken), and later the real address. In Google Cloud, the same address goes under **Authorized JavaScript origins**, and `https://<project>.supabase.co/auth/v1/callback` under **Authorized redirect URIs**.

## Rules to keep

- **The secret key sees everything.** Every query has to say whose rows it wants. Start a route with `signedIn()`, `engineer()` or `seller()`, and filter by the id it returns, never by an id the browser sent.
- The public key can read nothing. A new table needs `enable row level security`, and grants for `service_role` only.
- A shop gets the factory's address and phone only after it has won (BR-12). `toIncoming()` in `lib/rows.ts` decides that.
- "First shop wins" is the database function `accept_request`. Call it, do not copy it. Telegram can use it too.
- Types are shared. `@/lib/types` is `../frontend/lib/types.ts`, so there is only one copy.

## How a photo becomes a part

1. `ai/gemini.ts` asks Gemini to read the photo: brand, printed number, confidence. The answer is kept in `ai_cache`, so the same photo is never sent twice.
2. `ai/match.ts` looks the number up in the `parts` table. Standard bearing and belt numbers are decoded by fixed rules, not by AI.
3. The app only pre-selects a part if its number is really printed in the photo and fits one part. Otherwise the engineer chooses.

## Stock sheets and stock book photos

- `ai/sheet.ts` reads CSV and Excel `.xlsx` (with `read-excel-file`). The old `.xls` format is refused with `OLD_EXCEL`.
- Columns are guessed by fixed rules first (`frontend/lib/stock-sheet.ts`). Only when they cannot find the item or the quantity is Gemini asked, with the headings and five rows. If Gemini fails, the guess is used and the person maps the columns.
- A photo of a stock book page (`POST /api/inventory/import/photo`) is read by Gemini into the same review table. Nothing is saved until the person presses Import.
- Every photo, part or page, counts against `AI_PER_MINUTE` per person and `AI_DAILY_LIMIT` for everyone.

## Admin

Put your Google email in `ADMIN_EMAILS`, sign in, and open `/admin` (also linked from the Account section). There you verify and hide shops, and see the totals and event counts of the last 30 days. Two wrong-part reports from factories hide a shop until an admin shows it again.

## Telegram

1. Create a bot with @BotFather and put its token in `TELEGRAM_BOT_TOKEN`. Put any long random text in `TELEGRAM_WEBHOOK_SECRET`, and the app's public address in `APP_URL`.
2. **On this PC:** `npm run telegram:poll` passes Telegram's messages to the local backend. Add `--take-over` if a webhook is set.
3. **Hosted:** set the same three values on the hosting, then run `npm run telegram:webhook` once. Telegram then calls `<APP_URL>/api/telegram` with the secret header. `npm run telegram:webhook -- --off` removes it.
4. A shop connects from **Shop > Connect Telegram**: a one-time link that works for 15 minutes. Alerts, Accept, and stock by text or photo then work in the chat (`lib/telegram/`).
5. `npm run dev:fake-telegram` runs the backend against a fake Telegram, which `npm run check:live` uses for its Telegram steps.

## Not built yet

- Alerts to factories that only share spare stock. They show in search and can be phoned.
