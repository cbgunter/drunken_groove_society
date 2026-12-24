# Backlog

Improvements identified but deferred. Ordered roughly by priority.

---

## Lower priority / cleanup

### Lambda memory tuning for generateSummary
`generateSummary` is currently at 256 MB. Lambda CPU allocation scales with memory. Run [AWS Lambda Power Tuning](https://github.com/alexcasalboni/aws-lambda-power-tuning) on this function — bumping to 512 or 1024 MB will likely reduce duration enough to offset the memory cost.

### Tool use `as any` cast in lookup.ts
`toolUse.input` is cast as `any` with no shape validation. If the Claude tool response structure changes, fields silently become undefined. Add a narrow type guard or Zod schema to catch this at the boundary.

### putSession validation references non-existent fields
`putSession.ts` line 19 checks `!session.title || !session.date`, but the `Session` type has no `title` or `date` fields. This validation either always passes (if the fields are undefined/falsy) or always rejects — worth auditing to confirm sessions are actually persisting to DynamoDB correctly.

### notesStore.submitNotes deprecation
`notesStore.submitNotes` is documented as deprecated in favor of `listeningStore.saveDraft`. Verify it is no longer called anywhere and remove it.

### session.id / session.month redundancy
Both `Session.id` and `Session.month` are `YYYY-MM` strings and always identical. Remove one (keep `id`, derive month where needed).

### Phase detection scattered across files
`SessionView.tsx` has a `derivePhase()` function, but phase decisions are also made in `calendarStore` seeding and `sessionStore`. Centralize into a single `getPhase(session)` utility in `types/` or `utils/`.

---

## Features

### Weave the meeting summary into a guided album-by-album discussion
Today the AI meeting guide (`generateSummary`, Claude Haiku) is produced as a single markdown blob and rendered at the *bottom* of `MeetingView`, disconnected from the per-album note sections above it. The crew scrolls a wall of notes, then scrolls to a separate wall of prose. Nothing anchors a talking point to the notes that produced it, and there's no sense of progression through the meeting.

Goal: one flow that walks the table through each album in turn, with the summary's talking points and the raw listener notes co-located and in sequence — the summary drives the discussion, the notes back it up.

Implementation angles:
- **Structured summary instead of a blob.** Change `generateSummary` to return JSON keyed by entry id: `{ commonThreads, contention, perAlbum: [{ entryId, talkingPoints: [], questions: [] }], tableQuestions }`. Keep a flattened markdown render for the email export (`sendSummary`).
- **Inline the talking points.** In `MeetingView`, render each album's talking points *inside* that album's section (below the picker rationale, above/beside the notes), and let each talking point expand to show the specific listener notes / track reactions it's drawn from.
- **Discussion / presenter mode.** A focused full-screen view: one album at a time, Next / Prev, with picker rationale + talking points + per-track notes + rating spread on a single card; finishes on the cross-cutting "common threads / points of contention / questions for the table" section. Good for screen-sharing or a TV at the meeting.
- Pairs with the per-listen notes model (High priority item above) — once notes carry stable ids per pass, talking points can cite which listen a reaction came from.

**Surface agreement / divergence / standouts explicitly — this is what drives the conversation.** The screen's flow *is* the meeting agenda, so the guide has to call out, per album and across albums, exactly where the crew lined up and where they split, laid out next to the notes themselves:
- **Where we agreed** — tracks or takes multiple listeners independently landed on (same favorite track, shared "skip this one", converging mood words). Show it as a cluster of the actual quotes side by side, not just an assertion.
- **Where we diverged** — the real discussion fuel: same track rated 5 by one person and 2 by another, opposing reactions (`loved` vs `meh`), one person's highlight is another's low point. Put the conflicting notes directly adjacent so the disagreement is visible at a glance and ready to talk through.
- **Standouts / outstanding** — anything that jumps out on its own: the highest and lowest rating spread of the night, a track nobody noted vs. one everybody did, an unusually strong or strange individual reaction, a big gap between the picker's pitch and how it actually landed.
- Each of these should be anchored to its album section (and to the specific tracks/notes), and the cross-album version belongs in the opening "common threads / points of contention" block so the table has a map before diving into album one.
- Keep it grounded: every agreement/divergence/standout call must point at the notes it came from — no generated claims that aren't traceable to what someone actually wrote or rated.

### Album art
The `/lookup` handler returns rich metadata but no cover image. The [Cover Art Archive](https://coverartarchive.org/) (free, no key) could be queried by MusicBrainz ID to fetch artwork, making entries visually scannable on the calendar and in session views.

### Additional streaming links
`lookup.ts` only recognizes Spotify and YouTube URLs. Add Apple Music and Bandcamp as recognized platforms with appropriate labels.
