# LocalLaunch — Implementation Plan

LocalLaunch is a full-stack app for neighborhood cafés and bakeries in India. An owner enters
business facts and photos; LocalLaunch turns them into a public storefront and a 30-second vertical
promo video, and gives the owner an AI automation designer with one genuinely runnable workflow
(**Lead Rescue**).

Stack: the `web-db-user` starter — React 19 + Vite + Tailwind v4 + tRPC 11 + Drizzle/MySQL +
Express, Manus OAuth for login, Manus platform storage/LLM services. No external connectors are
configured, so every external send is represented honestly (`needs_connection`, copy-to-clipboard,
or "simulated" in dry tests) — never claimed as sent.

## Product surface

| Route | Audience | Purpose |
| --- | --- | --- |
| `/` | Public | Marketing landing page, entry to demo |
| `/login` | Owner | Manus sign-in + one-click demo account |
| `/app/setup` | Owner | Business profile + automation-needs intake forms |
| `/app/storefront` | Owner | Draft vs approved content review, publish, share link, QR |
| `/app/promo` | Owner | Storyboard, render/refresh 30s 9:16 MP4, captions EN/KN |
| `/app/leads` | Owner | Private lead inbox, AI category + draft reply, approve/copy |
| `/app/automations` | Owner | List, create via AI designer, time-saved estimate |
| `/app/automations/:id` | Owner | Visual editor (React Flow), dry test, enable/pause, run history |
| `/s/:slug` | Public | Generated single-page storefront, EN/KN, enquiry form, WhatsApp |

## Fact-lock rules (enforced in code, not just copy)

- Every generated string is stored as a **draft** row (`contentDrafts`) with `status: draft`.
  Publishing reads only `approved` rows; unapproved copy renders in the dashboard with a review
  banner and is never served on `/s/:slug`.
- The AI prompts receive only the owner-approved profile snapshot and are instructed to invent
  nothing; the AI returns a `claims` array of anything not directly supported, which is stored and
  surfaced as "needs review".
- Prices/hours/contact on the storefront come from typed DB columns, not from generated prose.

## Data model (Drizzle, MySQL)

`users` (starter, unchanged) · `businesses` (owner, slug, facts, hours JSON, language,
status draft/published) · `menuItems` · `mediaAssets` (storage key, kind, approved, position,
caption, captionKn) · `contentDrafts` (kind, language, payload JSON, status, claims JSON) ·
`leads` (status, AI category, draft reply, approval state, dedupe key) · `workflows` (graph JSON
`{nodes, edges}`, status draft/test/needs_connection/live/paused/error, AI summary, missing
details, follow-up question, frequency + minutes per task, last tested) · `workflowRuns` (trigger,
status, step log JSON, dedupe unique key) · `promoVideos` (language, storage key, duration,
captions) · `connections` (provider, status — all seeded `not_connected`) · `seedMeta` (seed
version, so seeding runs once and never overwrites owner edits).

## Backend modules

- `server/db.ts` — pool kept as supplied; feature queries split into
  `server/repos/{businesses,content,leads,workflows,promo}.ts`.
- `server/ai.ts` — `invokeLLM` wrappers: `categorizeLead`, `draftReply`, `generateStorefrontCopy`,
  `translateContent`, `summarizeAutomationRequest`, `generateWorkflowGraph`. Each parses JSON
  defensively (strip fences, validate with zod, one retry without `response_format`).
- `server/workflows/engine.ts` — sequential graph executor over typed nodes
  (`trigger | condition | ai | action | approval | failure`). Writes a step log per node
  (input, output, status, ms, timestamp). `approval` suspends the run; `action` with a missing
  connector records `needs_connection` and yields a copy payload instead of sending.
  Unique `dedupeKey` prevents duplicate processing of the same enquiry.
- `server/promo/render.ts` — real video: `@napi-rs/canvas` draws 720×1280 frames (Ken Burns photo
  motion, captions, menu highlights, contact card, QR), piped as raw RGBA into `ffmpeg`
  (libx264, yuv420p, 30 fps, 30 s), uploaded via `storagePut`. If ffmpeg or the canvas binary is
  unavailable the render fails visibly with the reason plus an editable storyboard — never a
  still image labelled as video.
- `server/routes/{upload,demo}.ts` — base64 image upload (validated type/size, owner-scoped) and
  the one-click demo session (a real signed session token for the seeded demo user).
- tRPC routers: `business`, `content`, `media`, `leads`, `workflows`, `promo`, `dashboard`.
  Owner procedures resolve the business through `ctx.user.id`; every leads/workflow/media read is
  scoped by `businessId`, so one owner can never read another's data.

## Frontend structure

```
client/src/
  pages/            Landing, Login, Storefront (public), NotFound
  pages/app/        Setup, StorefrontStudio, PromoStudio, Leads, Automations, WorkflowDetail, Guide
  components/app/   AppShell (sidebar + top bar), FactLockBanner, StatusPill, EmptyState, MediaPicker, QrCard
  components/storefront/  StorefrontPage (rendered for both public and preview), EnquiryForm
  components/workflow/    WorkflowCanvas (React Flow), NodeInspector, RunTimeline
  styles/brand.css  design tokens
```

## Design

**Design Movement** — Warm editorial minimalism: Swiss grid discipline, generous paper-white
space, photography as the only loud element, thin hairline rules, a single serif display face.

**Core Principles** — 1) Calm over decorated: one accent colour, no gradients, no shadows beyond a
soft 1px border lift. 2) Facts first: numbers, hours and prices set in tabular figures, separated by
hairlines. 3) Photography leads, type supports. 4) Every state is explicit (loading/empty/error/
success) — the interface never pretends.

**Color Philosophy** — Paper (`#F7F3EC`) as canvas, espresso ink (`#221D19`) for text, a signature
**Clay** (`#A6502E`) used at ~5% of the surface for actions and active states, and sage
(`#6C7864`) for "live/success" so status is never colour-shouted. Warm neutrals signal food and
craft; restraint signals professionalism.

**Layout Paradigm** — An asymmetric 12-column editorial grid: a narrow left "ledger" column for
labels and metadata, a wide content column, and full-bleed photographic bands that break the grid
only at section boundaries. The dashboard keeps this asymmetry (280 px ledger sidebar with section
labels, content offset), so it never reads as a generic admin template.

**Signature Elements** — Hairline rules with 12 px end ticks; small uppercase letter-spaced
eyebrows; photographic cards with a 2 px inner cream keyline.

**Interaction Philosophy** — Quiet, immediate, reversible: inline saves with a "Saved" whisper,
confirm dialogs only for publish/pause, hover reveals metadata rather than animating cards.

**Animation** — 180–240 ms cubic-bezier(0.2, 0.7, 0.2, 1) fades and 4 px rises; photo zoom is slow
(1.04 scale over 6 s) only in the promo. No bounces, no parallax.

**Typography System** — Display: *Fraunces* (opsz 9–144, weight 300–600) for headings and the
wordmark; Body/UI: *Manrope* 400–700; Kannada: *Noto Sans Kannada*. Scale: 12/13/15/17 body,
clamp(2.4rem, 5vw, 4.2rem) hero, −0.02em tracking on display, tabular figures for prices.

**Brand Essence** — "The quiet digital front door for India's neighbourhood cafés." Personality:
warm, exacting, unhurried.

**Brand Voice** — Plain, specific, never salesy. Example lines: "Your shop, on the internet, in your
own words." · "Nothing goes live until you say yes."

**Wordmark & Logo** — `local` in light Fraunces lowercase, `launch` in Clay with a raised terminal
dot, set tight; the mark is a small terracotta square with a cream arc (a cup seen from above).

**Signature Brand Color** — Clay `#A6502E`.

## Delivery

`manus-routes.json` kept in sync, `app.config.ts` logo, dev command declared via
`webdev.config`, LSP registered for TypeScript, `pnpm check` clean, then a checkpoint commit.
