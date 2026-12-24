<!-- Verified 2026-12-24 against 5c4b43a. -->

# drunken-groove-society

Monthly album-club app for a 3-person crew. React/Vite/Tailwind/Zustand SPA → S3 + CloudFront → HTTP API → Node 20 Lambdas → DynamoDB, deployed with AWS SAM (`template.yaml`). npm workspaces: `frontend`, `backend`.

## Policy

- Pushing to `master` deploys to production automatically (`.github/workflows/deploy-backend.yml` for `backend/**`, `template.yaml`, `samconfig.toml`; `deploy-frontend.yml` for `frontend/**`). Treat every push as a release.
- Keep the Cognito user pool and its `Retain`/`DeletionProtection: ACTIVE` settings in `template.yaml`; deleting the pool orphans every notes record.
- Delete no `ARCHIVED_NOTES#<nanoid>` items. They are the archived pre-auth notes.
- Take identity in handlers from `getCaller()` (`backend/src/lib/auth.ts`, verified JWT claims). Never use a client-supplied user id; `putNotes` keys on `caller.userId`.
- Never put secrets in the repo. `ANTHROPIC_API_KEY`, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` are GitHub Actions secrets or SAM parameters.

## Where things are

- Changing DynamoDB keys, API routes, auth, or store/persistence shape: read `ARCHITECTURE.md`.
- Lookup pipeline (Spotify → MusicBrainz → Claude): `backend/src/handlers/lookup.ts` and `backend/src/lib/{spotify,musicbrainz,match}.ts`; details in `ARCHITECTURE.md`.
- Deferred work and known defects: `BACKLOG.md`, `LOW_PRIORITY_DEFECTS.md`.
- UX and visual contracts (tokens, status colours, screens, states, copy): `DESIGN.md` and `EXPERIENCE.md`. Update them when you change a screen or token.
- Frontend styling classes (`.surface`, `.btn-primary`, `.btn-ghost`, `.pill`): `frontend/src/index.css`; palette in `frontend/tailwind.config.ts`.

## Running and verifying

- Run `npm run typecheck` before finishing; it is the only correctness gate (no tests, no linting; CI also runs `build:backend` and `build:frontend`).
- Run local dev with `npm run dev` (Vite on :5173, proxies `/api` → `localhost:3001`). Point `.env.local` at the deployed API: `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_AWS_REGION`. `sam local start-api` skips the JWT authorizer, so every request returns 401.
- `localhost:5173` is already in the API's CORS allow-list.
- Run the manual deploy fallback only if Actions is down: `npm run build:backend && sam build && sam deploy --parameter-overrides AnthropicApiKey=… SpotifyClientId=… SpotifyClientSecret=…`, then `bash scripts/deploy-frontend.sh`.

## Conventions that differ from defaults

- Identity comparisons use the display name, not `userId`. The Cognito `name` attribute, `DEFAULT_ROSTER` (`frontend/src/utils/roster.ts`) and `Entry.selector` must match exactly (`getPhase`, `isPicker`, pick-slot and picker's-rationale lookups all rely on it). Only `userId` maps to the Cognito `sub`.
- Send all API calls through the `api` object in `frontend/src/api/client.ts`; it attaches the ID token.
- Notes are per-listen "passes", merged server-side (`backend/src/lib/notes.ts`). Don't overwrite a notes item. `putNotes` merges with a `version` guard.
- Light theme only: don't add `dark:` variants or dark-mode variables.
- There is no react-router. `App.tsx` switches `view` state; `?month=YYYY-MM` deep-links.

## Known pitfalls

- Spotify credentials are in development mode: search `limit` is capped at 10, field filters mostly return nothing, and underground albums often don't resolve. Don't "fix" a miss by changing the matcher; MusicBrainz and Claude are the fallbacks.
- Spotify wins over MusicBrainz without reconciliation, so a reissue can beat the original; the picker fixes the tracklist in the UI.
- `generateSummary` can outlast API Gateway's 30s limit (tracked in `BACKLOG.md`).
