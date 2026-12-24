# Design

Visual system for the Drunken Groove Society app. Source of truth for tokens is `frontend/src/index.css` (CSS variables, `.surface`/`.btn-*`/`.pill`/`.tap`) and `frontend/tailwind.config.ts` (`dgs` palette). This file records the intent behind them. For behaviour and flows see [EXPERIENCE.md](EXPERIENCE.md).

## Character

A warm, paper-and-vinyl feel for three friends. Cream backgrounds, one deep-green accent, quiet type. The album art is the colour; the chrome stays calm. **Light theme only**: no `dark:` variants, no dark-mode variables.

## Tokens

### Surfaces and text (CSS variables)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F8F4ED` | Page background, input fill |
| `--bg-surface` | `#F0E9DE` | Cards (`.surface`) |
| `--bg-elevated` | `#E7DDD0` | Headers inside cards, hover, cover placeholders |
| `--text-primary` | `#1C1814` | Body |
| `--text-secondary` | `#54483E` | Supporting text (≈7:1 on `--bg`) |
| `--text-muted` | `#736558` | Hints, metadata (≥4.5:1 on `--bg` and `--bg-surface`) |
| `--border` / `--border-subtle` | `#DDD0C2` / `#EAE2D8` | Dividers, outlines |
| `--accent` / `--accent-light` | `#2A5C42` / `#E2EFEA` | Primary actions, selection, "mine" |

Rule: never use a colour lighter than `--text-muted` for text. Decorative-only strokes (empty rating dots) may use `--border`.

### Status (one hue per state, plus glyph and word)

| State | Token | Glyph | Label |
|---|---|---|---|
| empty | `--status-empty` `#736558` | ○ | Not started |
| picking | `--status-picking` `#2F5F8F` | ◔ | Picking |
| listening | `--status-listening` `#A0622A` | ♪ | Listening |
| done | `--status-done` `#2A5C42` | ✓ | Complete |
| skipped | `--status-skipped` `#8A8F98` | – | Skipped |

Status is never colour alone: always glyph + label (`STATUS_CONFIG` in `MonthCell.tsx`).

### Semantic feedback

`--warn-*`, `--danger-*`, `--success-*`, each with `-bg`, `-border`, `-text`. Use through `<Banner tone>` (inline notices) and the reaction chips. Do not write hex values in components.

### Track reactions

Defined once in `components/listening/reactions.ts`: **Loved ♥** (success), **Mixed ≈** (warn), **Meh –** (neutral). Same colours and glyphs in listening and meeting.

## Typography

Lato, falling back to Helvetica/Arial. Scale: page title `text-xl bold`; section title `text-lg`/`text-base` semibold; body `text-sm`; metadata `text-xs`. **Floor: 12px (`text-xs`).** No `text-[9px|10px|11px]`. Labels in caps use `uppercase tracking-wider` and `text-xs` only.

## Spacing and shape

Cards `rounded-xl`, big feature cards `rounded-2xl`, controls `rounded-lg`, chips `rounded-full`. Page gutter `px-4` on phones, `px-6` from `sm`. Content max width `max-w-6xl`; single-task forms (`SelectionView`) `max-w-xl`.

## Components

| Component | File | Notes |
|---|---|---|
| `.btn-primary` | `index.css` | One per view region. Verb-first label. |
| `.btn-ghost` | `index.css` | Secondary actions. |
| `.pill` | `index.css` | Genre, year, format. |
| `.tap` | `index.css` | 44×44 minimum target. Use on primary phone actions. |
| `Cover` | `ui/Cover.tsx` | Square album art; falls back to the entry's badge emoji if missing or the image 404s. Sizes: 32 tabs, 40 calendar, 56 overview, 72 home, 88–112 headers. |
| `Banner` | `ui/Banner.tsx` | `warn` / `danger` / `success`; optional action. |
| `RatingDots` | `ui/RatingDots.tsx` | Read-only 1–5 dots with an accessible label. |
| `RatingPicker` | `listening/RatingPicker.tsx` | Interactive `radiogroup`, 40px+ targets. |
| `AppShell` | `layout/AppShell.tsx` | Sticky header with Home / Archive nav and account menu. |

## Accessibility

- Keyboard focus: global `:focus-visible` ring, 2px accent, 2px offset. Do not remove outlines.
- Roles: `tablist`/`tab`/`tabpanel` for album tabs, `radiogroup` for rating, `aria-pressed` on toggle buttons, `aria-current` on nav and steps, `role="status"`/`alert` on async and error text.
- Icon glyphs (`●`, `♥`, `✓`) are decorative or paired with text; give icon-only buttons an `aria-label`.
- Contrast: body and muted text ≥4.5:1. Check any new colour against `--bg` and `--bg-surface`.
- Motion: only small hover scale and a spinner; no autoplay animation.

## Imagery

Album art comes from the lookup (`Entry.cover_url`): Spotify's 300px image first, else Cover Art Archive via MusicBrainz. It is optional. Every place that shows a cover must work without one. Logos: `public/logo.jpg` (header), `public/logo-grid.jpg` (home).

## Don'ts

- No dark theme, no new accent colours, no hex literals in components.
- No colour-only status or reaction.
- No text under 12px.
- Don't invent new banner or chip styles; extend `Banner` or `reactions.ts`.
