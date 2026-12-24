# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

This is an npm workspace project with `frontend` and `backend` packages.

```bash
# Local development
npm run dev            # Vite dev server on :5173, proxies /api → localhost:3001

# Build
npm run build          # builds backend (esbuild) then frontend (Vite)
npm run build:backend  # esbuild bundles backend/src/handlers/*.ts → backend/dist/handlers/
npm run build:frontend # tsc + vite build

# Type checking
npm run typecheck      # runs tsc -noEmit in both workspaces
```

There are no tests and no linting configured. Type checking is the primary correctness gate.

The Vite proxy expects a local backend on `:3001`. For local backend dev, run `sam local start-api --port 3001` (requires SAM CLI and Docker) — **but note `sam local` does not evaluate the HTTP API's JWT authorizer**, so every request comes back 401. In practice, point `.env.local` at the deployed API instead (`VITE_API_BASE_URL`, plus `VITE_COGNITO_USER_POOL_ID` / `VITE_COGNITO_CLIENT_ID` / `VITE_AWS_REGION` — see Auth below); `localhost:5173` is already in the API's CORS allow-list.

### Deploy (GitHub Actions)

Deploys are automatic on push to `master` via two path-filtered workflows:

- `.github/workflows/deploy-backend.yml` — triggers on changes to `backend/**`, `template.yaml`, or `samconfig.toml`. Runs `npm run build:backend` → `sam build` → `sam deploy`.
- `.github/workflows/deploy-frontend.yml` — triggers on changes to `frontend/**`. Reads CloudFormation outputs for bucket/dist/API endpoint, runs `npm run build:frontend` with `VITE_API_BASE_URL`, syncs to S3, and invalidates CloudFront.

Required GitHub Actions secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ANTHROPIC_API_KEY`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`.

`samconfig.toml` supplies the stack name, S3 artifact bucket, region, and custom domain parameter overrides.

### Manual deploy (fallback)

```bash
# Backend (requires SAM CLI — use Cloud9)
npm run build:backend && sam build
sam deploy --parameter-overrides AnthropicApiKey=<key> SpotifyClientId=<id> SpotifyClientSecret=<secret>

# Frontend
bash scripts/deploy-frontend.sh
```

## Architecture

**Stack:** React SPA (Vite + TypeScript + Tailwind + Zustand) → S3 + CloudFront → HTTP API Gateway v2 → Lambda (Node 20) → DynamoDB. Deployed via AWS SAM (`template.yaml`), stack name `drunken-groove-society`, region `us-east-1`, custom domain `dgs.caseyhunter.net`.

### Frontend routing

No react-router. `main.tsx` wraps `<App/>` in `<AuthGate/>`, which gates the whole app on sign-in (see Auth below) before anything else mounts. Inside that, `App.tsx` manages a `view` state (`'calendar' | 'month' | 'roster-setup' | 'roster-edit'`) that controls which top-level component renders. The active month is derived from a `?month=YYYY-MM` URL param for deep-linking.

All API calls go through `frontend/src/api/client.ts`, which exports a single `api` object wrapping every endpoint and attaches the signed-in user's ID token as `Authorization: Bearer <token>`.

### Frontend state model

State lives in five Zustand stores. `calendarStore`, `listeningStore` and `authStore` persist to `localStorage`:

| Store | Persistence key | What it holds |
|---|---|---|
| `calendarStore` | `dgs-calendar` | `roster` (3 names), `summaries` (per-month grid data) |
| `sessionStore` | none | Active `Session` object, dirty/saving flags; fetches from API or creates blank |
| `listeningStore` | `dgs-listening` | Notes as **passes** (one per listen): the draft for the next pass, saved passes, ratings (1–5), track reactions and picker note, keyed by `sessionId:entryId`, plus per-scalar edit stamps / dirty flags; `hydrateFromServer` merges this user's saved notes in on session open (not persisted) |
| `notesStore` | none | Everyone's saved notes for the open session, fetched from the API (5-minute cache); shared by `listeningStore.hydrateFromServer` and the meeting view |
| `authStore` | `dgs-auth` (tokens only) | Cognito tokens + decoded claims; `userId`/`userName` are always re-derived from the ID token, never persisted directly |

Session load order: DynamoDB → blank new session.

### Session data model

A `Session` (`frontend/src/types/index.ts`) is keyed by month (`YYYY-MM`). It has a `phase` (`selection` → `listening` → `done`) and a `locked` boolean. Each `Entry` belongs to one crew member (`selector`) and carries album metadata auto-populated via the `/lookup` Lambda (Spotify → MusicBrainz → Claude — see Backend Lambda handlers).

### Auth

Three admin-provisioned Cognito users (no self-service signup), one per crew member — see `scripts/bootstrap-cognito-users.mjs`. The SPA calls Cognito's `InitiateAuth`/`RespondToAuthChallenge` directly via `frontend/src/api/cognito.ts` (no Hosted UI, no redirect); `LoginView` is a normal in-app form.

The Cognito `name` attribute on each user must exactly match their `DEFAULT_ROSTER` entry (`frontend/src/utils/roster.ts`) and `Entry.selector` — `App.tsx` warns if the signed-in user's name isn't in the roster, since nearly every identity comparison in the app (`getPhase` in `utils/phase.ts`, `isPicker`, pick-slot lookup, the picker's-rationale lookup in `MeetingView`) matches on that display name, not on `userId`. Only `userId` maps to the Cognito `sub`; `userName` keeps the identical semantics it had before auth existed.

The HTTP API's JWT authorizer (`template.yaml`) validates the ID token on every route; handlers read the verified `sub`/`name` claims via `backend/src/lib/auth.ts`'s `withAuth`/`getCaller`. `putNotes` uses `caller.userId` as the sort key — never a client-supplied value.

Legacy per-device notes (`NOTES#<nanoid>`, from before auth existed) were one-time migrated into `NOTES#<sub>` per person via `scripts/migrate-notes.mjs`; originals were archived under `ARCHIVED_NOTES#<nanoid>` rather than deleted outright.

### Frontend styling

Tailwind, **light theme only** — no `darkMode` key in `tailwind.config.ts` and no dark-mode variables in `index.css`. Custom component utility classes are defined in `frontend/src/index.css`: `.surface`, `.btn-primary`, `.btn-ghost`, `.pill`. Custom `dgs` color palette in `tailwind.config.ts`.

### Backend Lambda handlers

All handlers are in `backend/src/handlers/`. Each exports a `handler` function for API Gateway HTTP v2, wrapped in `withAuth` (`backend/src/lib/auth.ts`). Helpers in `backend/src/lib/`:
- `dynamo.ts` — DynamoDB Document Client, `TABLE` constant
- `cors.ts` — `ok()` / `err()` response builders with CORS headers
- `auth.ts` — `getCaller()` reads the verified `sub`/`name` claims off `event.requestContext.authorizer.jwt.claims`; `withAuth()` wraps a handler and 401s if they're missing
- `match.ts` — shared fuzzy matching for `spotify.ts`/`musicbrainz.ts`: `normalize()` (diacritics, `(Deluxe Edition)` suffixes, `yr`→`your`, leading `the`), token-overlap `titlesMatch()` / `artistNameMatch()`, `EDITION_NOISE`, `cleanTrackName()` (strips `- Remastered 2009` off track titles), `parseYear()`, the `LookupFormat` type
- `spotify.ts` — Spotify Web API client (client-credentials flow, module-level token cache); `lookupAlbumOnSpotify()` unions a field-filtered + a bare search, ranks the candidates (exact title, artist match, `album_type`, minus `EDITION_NOISE`), and returns exact tracklist / year / format / album URL. **This app's credentials are in Spotify "development mode": search `limit` is capped at 10, field filters mostly return nothing, and coverage is popularity-gated — mainstream albums resolve, a lot of underground catalog doesn't.**
- `musicbrainz.ts` — no-key fallback for what Spotify's restricted search misses; `lookupAlbumOnMusicBrainz()` does a release-group search + a release browse (`inc=recordings`), picking the fewest-track official release to avoid deluxe padding. Sends a descriptive `User-Agent`, spaces its two calls ~1.1s (anonymous rate limit is ~1 req/s), and retries the frequent `503`s with backoff. Returns tracklist / year / format only (no prose, no link).

`lookup.ts` runs **Spotify, MusicBrainz, and Claude in parallel** (`Promise.all`). `tracklist` / `year` / `format` come from the first source that has them, in trust order Spotify → MusicBrainz → Claude; `external_link` is the Spotify album URL (only Spotify provides it), else Claude's `spotify_url`/`youtube_url`. Claude Sonnet 4.6 (`tool_choice`) is the only source for `about_band`, `about_album`, `genre_tags`, `fun_facts`. Spotify is first but not reconciled against MusicBrainz — a reissue like "Repeater + 3 Songs" wins over the vinyl original if Spotify matches it; the picker can fix the tracklist in the UI. `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` are set on `LookupFunction` only (not in `Globals`); Spotify and Claude each self-skip when their key is `PLACEHOLDER`, and the handler 502s only if all three sources come back empty. `generateSummary.ts` calls Claude Haiku 4.5 to produce a markdown meeting guide.

**DynamoDB key scheme (single table `drunken-groove-society`):**

| Entity | PK | SK |
|---|---|---|
| Session | `SESSION#<month>` | `METADATA` |
| User notes | `SESSION#<month>` | `NOTES#<userId>` (Cognito `sub`) |
| Archived legacy notes | `SESSION#<month>` | `ARCHIVED_NOTES#<oldNanoid>` — pre-auth per-device notes, invisible to `getNotes`'s `begins_with(SK, 'NOTES#')` query |

Sessions and their notes share the same PK (`SESSION#<month>`), so all data for a month lives in one partition. Sessions and notes both carry a **5-year** TTL (not 90 days). `entries` is stored as a JSON string inside the session item; user notes store an `entries` map keyed by `entryId`, each `{ passes: [{id, savedAt, updatedAt, albumNotes, trackNotes, history?}], rating/ratingAt, trackReactions/trackReactionsAt, pickerNote/pickerNoteAt }` (`backend/src/lib/notes.ts`). `putNotes` merges: passes union by `id` (same id → newer `updatedAt` wins, the other is kept in that pass's `history`), each scalar is last-writer-wins by its own `...At`, and the write is guarded by a `version` counter (re-merge + retry on conflict). Old flat `{albumNotes, trackNotes}` items are lifted to a single `legacy` pass on read.

### API routes

Every route requires a valid Cognito ID token (`Authorization: Bearer <token>`), enforced by the HTTP API's JWT authorizer.

| Method | Path | Lambda |
|---|---|---|
| GET | `/sessions/{id}` | GetSession |
| PUT | `/sessions/{id}` | PutSession |
| GET | `/sessions/{id}/notes` | GetNotes |
| PUT | `/sessions/{id}/notes` | PutNotes |
| POST | `/lookup` | Lookup (Spotify → MusicBrainz → Claude API) |
| POST | `/summary` | GenerateSummary (Claude API, 60s timeout) |
| POST | `/send-summary` | SendSummary (SES) |
| POST | `/notify-pick` | NotifyPick (SES) — emails all `CrewEmails` the looked-up pick + Spotify link; called best-effort by `PickCard.handleConfirm` after the session save. Reads the entry back from DynamoDB; only the entry's `selector` may trigger it |

Frontend dev proxy: Vite forwards `/api/*` → `http://localhost:3001` (stripping the `/api` prefix).

### Infrastructure

- `template.yaml` — SAM template; `AWS::Serverless::HttpApi` generates `ApiprodStage`; `AWS::Cognito::UserPool` + `UserPoolClient` back the JWT authorizer (`DeletionProtection: ACTIVE`, `Retain` — deleting the pool orphans every migrated notes record)
- CloudFront → S3 (private bucket via OAC); custom error pages return `index.html` for SPA routing
- `?month=YYYY-MM` URL param deep-links to a specific month
- Past sessions (Dec 2025 – May 2026) live in DynamoDB like any other; they were migrated out of a client-side seed. A session with `skipped: true` had picks but no meeting (shown as such in the Archive)
