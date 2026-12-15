# PartFinder — Getting Started for Developers

> For anyone joining the project. Read [`APP_SPEC.md`](./APP_SPEC.md) first (what to build), then this file (how to work), then the file for your area: [`FRONTEND.md`](./FRONTEND.md), [`BACKEND.md`](./BACKEND.md) or [`AI_ML.md`](./AI_ML.md). The big picture is in [`PLAN.md`](./PLAN.md).

## 1. Accounts you need (all free)
| Service | Who | Used for |
|---|---|---|
| GitHub | Everyone | Code, pull requests, issues |
| Supabase | Backend lead (owner) + invite others | Database, auth, storage, realtime |
| Vercel | Frontend or backend lead | Hosting + preview deploys |
| Google AI Studio | AI/ML lead | Gemini API key |
| Telegram | Backend lead | Create bot with **@BotFather** (`/newbot`) → bot token |

Keep all keys in a shared password manager, **never** in chat or in the repo.

## 2. Local setup
**Requirements:** Node.js 20+, pnpm (or npm), Git, Supabase CLI, a Telegram account.

```bash
git clone <repo-url> partfinder && cd partfinder
pnpm install
cp .env.example .env.local          # fill in values from the password manager

# Database (local Supabase in Docker, or point to the shared dev project)
supabase start                       # optional: local stack
supabase db push                     # apply migrations
pnpm seed                            # load demo parts, sellers, factories

pnpm dev                             # http://localhost:3000
```

**Testing Telegram locally:** Telegram needs a public HTTPS URL for the webhook. Either use the Vercel preview URL, or run a tunnel (e.g. `cloudflared tunnel --url http://localhost:3000`) and set the webhook to the tunnel URL. Use a **separate dev bot** so you don't break the demo bot.

**Testing on a phone:** open the tunnel/preview URL in Chrome on Android → menu → "Add to Home screen".

## 3. Scripts
| Command | Does |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm build` | Production build (run before every PR) |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript checks |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm seed` | Reset and seed the database |
| `pnpm eval` | Run AI accuracy evaluation (`AI_ML.md §11`) |
| `pnpm telegram:webhook` | Set the bot webhook to `$NEXT_PUBLIC_APP_URL/api/telegram` |

## 4. How we work
**Branches:** `main` = always deployable (production/demo). Work on `feat/<short-name>`, `fix/<short-name>`.

**Pull requests:**
- Small PRs (under ~400 lines changed when possible)
- Title: `feat(search): add radius expand` (conventional commits)
- Description: what, why, screenshots for UI, which user story (e.g. "Closes C3")
- At least one review; `pnpm build`, lint, typecheck and tests must pass
- Vercel preview link is checked on a phone for UI changes

**Task tracking:** GitHub Issues/Projects. One issue per user story from `APP_SPEC.md §4`, labelled `P0/P1/P2` and `frontend/backend/ai`.

**Daily:** 10-minute stand-up: done yesterday, doing today, blocked by.

## 5. Code conventions
- TypeScript `strict`; no `any` without a comment explaining why
- Validate all external input with **zod** (API bodies, AI output, Telegram updates)
- Server-only code in `lib/server/**` or route handlers; never import secrets into client components
- Database access from the server uses the service-role client **only** where RLS can't apply (webhook, seed); otherwise use the user's session client
- All AI prompts live in `lib/ai/prompts.ts`; bump `PROMPT_VERSION` when changing one
- All user-facing text in `messages/en.json` (and `hi.json`, `mr.json`), never hard-coded
- Money stored as integer rupees; time stored as UTC `timestamptz`; coordinates as PostGIS `geography(Point)` with **(lng, lat)** order
- Name things by the glossary in `APP_SPEC.md §2` (e.g. `request`, not `order`; `seller`, not `vendor`)

## 6. Definition of done (per user story)
- [ ] Acceptance criteria in `APP_SPEC.md` pass
- [ ] Works on a 360 px Android phone and desktop Chrome
- [ ] Loading, empty and error states handled
- [ ] RLS policy covers any new table
- [ ] Unit test for any business rule (BR-x) touched
- [ ] Deployed on preview and checked by a second person

## 7. Environments
| Env | URL | Database | Telegram bot |
|---|---|---|---|
| Local | localhost:3000 | local or dev Supabase | dev bot |
| Preview | Vercel PR URLs | dev Supabase | dev bot |
| Demo / prod | main Vercel URL | demo Supabase project | demo bot |

Supabase free allows 2 projects: use one for **dev** and one for **demo**.

## 8. Troubleshooting
| Problem | Fix |
|---|---|
| Map is blank / `window is not defined` | Import the map component with `dynamic(..., { ssr: false })` |
| Nearby search returns nothing | Check point order is **(lng, lat)**; check radius in metres |
| Realtime updates not arriving | Table must be in the `supabase_realtime` publication; RLS must allow the user to `select` the row |
| Telegram buttons do nothing | Webhook URL wrong or secret header mismatch; check `getWebhookInfo` |
| Gemini 429 errors | Free-tier rate limit; wait, use cache, reduce test runs (daily quota resets ~1:30 PM IST) |
| Supabase "project paused" | Restore from dashboard; happens after ~1 week idle on free plan |
| Camera doesn't open on phone | Page must be HTTPS (use preview/tunnel URL, not LAN IP) |

## 9. Handover notes
- **Ownership:** record in the README who owns each account (Supabase, Vercel, Telegram bot, Google AI Studio) and transfer ownership before anyone leaves the team.
- **Secrets rotation:** when handing over, regenerate the Telegram token, Gemini key and Supabase service key, and update Vercel env vars.
- **Where decisions live:** add short notes to `docs/decisions/NNN-title.md` (what was decided, why, date) so the next team understands past choices.
