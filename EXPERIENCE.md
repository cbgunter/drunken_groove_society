# Experience

How the app should behave, for whom, and in which states. Visual rules live in [DESIGN.md](DESIGN.md). Data and API in [ARCHITECTURE.md](ARCHITECTURE.md).

## Who and when

Three friends (Corey, Doug, Mike), one album each per month. Used on phones while listening and on a laptop or TV at the meeting. Everyone is signed in as themselves; there is no guest mode.

**Core loop:** pick → listen → meet → archive. The app should always answer one question first: *what do I do next?*

## Principles

1. **Lead with the next action.** Home says where the month stands and offers one button.
2. **Album art makes it recognisable.** Show the cover wherever an album appears; never depend on it.
3. **Reactions are one tap; words are optional.** Listening must work with a phone in one hand.
4. **Say what saving does.** Anything that emails the crew or shares notes states it before the click.
5. **The meeting is a walk-through.** One album at a time, with agreement and disagreement laid out; the full page is a toggle away.
6. **Never lose a thought.** Drafts persist on the device; saves are additive (new "listen" passes), never overwrites.

## Navigation

- Header nav: **Home** and **Archive**; account menu has **Sign out**.
- The URL is the location, so browser Back/Forward work: `?month=YYYY-MM` is a month, `?view=archive` is the archive, no params is home.
- Back arrow inside a month returns to wherever you came from (or Home if you arrived by link).
- Identity comparisons use the display name (see `AGENTS.md`); never show user ids.

## Flows

### Home (`CalendarView`, `ThisMonth`)

- Top card **This month** (labelled **Up next** and showing January 2027 until the active calendar begins) shows crew progress (cover or `?` per person) and one button, derived by `describeMonth()` in `utils/phase.ts`:
  - not picked → **Pick your album**
  - picked, others pending → **Start listening** ("Waiting on X")
  - everyone in → **Start listening** ("Everyone's in")
  - done → **See the notes**; skipped → **View picks**
- Below it, the year grid (one cell per month: status glyph+word, a cover and title per pick, per-pick ratings once complete).
- Current month is always highlighted ("Now"), even when it falls in the archive range.

### Pick (`SelectionView`, `PickCard`)

1. **Find**: artist and album fields, **Find album →**. Secondary link: *Skip lookup and save as typed*.
2. **Review & lock in**: "Is this the right album?" with cover, year, format, genres, tracklist (editable). Reissue warning. **← Not it — search again** or **Lock in pick & notify the crew**.
- Saving writes the session and emails the crew (best effort). The button area says so.
- Lookup failure shows a plain message and keeps the manual path.

### Listen (`ListeningView`)

- Tabs: one per album (cover, selector, title; "(you)" on your own).
- Album card: cover, details, **▶ Listen on Spotify/YouTube**, optional embedded player.
- **Your listen**: rating (1–5), then *picker's note* if it's your album, then **track by track** (reaction chips + optional inline note), then overall notes, then earlier saved listens.
- Sticky bottom bar shows save state ("Not shared with the crew yet" / "All saved" / error) and **Save listen**. Each save records one listen.
- Read-only once the meeting is locked.

### Meet (`MeetingView`)

- Layout toggle: **Step through** (default) or **Show all**.
- Steps: **Overview** (average per album, highest / lowest / most divided) → **one step per album** → **Wrap up**.
- Album step: cover and per-person ratings, why the picker chose it, **Where we split** and **Where we agreed** (computed from ratings and reactions in `utils/insights.ts`, never generated), then the notes by track or by person.
- Wrap up: **Generate discussion guide** (AI, can take up to a minute; shows progress text and a retry on timeout; emails the crew on first success) and **End meeting & lock ratings**.

### Archive (`ArchiveView`)

Past months newest first, grouped by year, with links to listen links and meeting notes.

## States

| Place | Loading | Empty | Error |
|---|---|---|---|
| Home card | spinner | "Nothing picked yet", **Pick your album** | treated as empty (no session yet is normal) |
| Month | centered spinner | blank session created from roster | message + **← Back home** |
| Pick lookup | button "Finding…" | n/a | inline `alert`, manual save stays available |
| Listening | spinner while notes hydrate | placeholders, tracks listed with no reactions | save bar turns red, local notes kept, **Retry** |
| Meeting notes | n/a | "No notes from X." | warn banner with **Retry** |
| Discussion guide | "Writing the guide…" | n/a | danger banner with **Try again** |
| No pick slot | n/a | explains which names exist and who to ask | n/a |

## Copy

Plain, friendly, second person. Verb-first buttons ("Pick your album", "Save listen"). Say what happens ("This saves your pick and emails the crew a link"). No jargon like "pass" in the UI: say "listen".

## Open questions

- Presenter mode for a TV (larger type, hide chrome) is not built; **Step through** is the base for it.
- Discussion-guide generation is still synchronous and can outrun the API's 30s limit (`BACKLOG.md`). The UI handles the failure but doesn't fix it.
- Autosave of notes to the server (rather than "Save listen") would remove the unsaved state; it conflicts with the per-listen pass model, so it's deferred.
