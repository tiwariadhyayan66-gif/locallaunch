# LocalLaunch — Storefronts & Automations for Cafés

LocalLaunch turns a neighbourhood business's own details and photos — café, bakery, restaurant,
gym, coaching centre or salon — into three things: a public storefront, a 30-second vertical
promo video with music, and a runnable AI automation (Lead Rescue) that answers enquiries — only
after the owner approves. Wording follows the vertical: a café shows a menu, a gym shows classes
and fees, a coaching centre shows batches and fees. It is a full-stack app: React 19 + Vite +
Tailwind v4 on the client, tRPC 11 + Express + Drizzle/MySQL on the server, Manus OAuth for
owners, Manus AI for categorisation and copywriting, and `/manus-storage/` for photos and video.

## Running it

- `pnpm dev` — development server on `PORT` (default 3000), with the dev server declared through
  `webdev.config runtime/dev-commands`.
- `pnpm build` / `pnpm start` — production build (`dist/index.js` + `dist/public/`) and serve.
- `pnpm db:push` / `pnpm db:migrate` — generate and apply schema migrations.
- `pnpm check` — TypeScript check; `pnpm test` — Vitest.
- `pnpm tsx scripts/reset-demo-data.ts` — remove validation artefacts and restore the seeded
  sample lead to its paused, awaiting-approval state.

The production image (`Dockerfile`) installs `ffmpeg` and `fonts-noto-core`, which the promo
renderer needs for H.264 encoding and for Latin and Kannada type.

## Demo path

Sign in with "Use the demo account" (`demo-owner`, café **Kaffa & Co.**, slug `kaffa-co`). The
seeded data includes a published profile, eight priced menu items, five approved photos, English
and Kannada copy, a successful dry test, a paused sample enquiry and a second workflow that
correctly reports `needs_connection`. `/app/guide` walks through the full presentation path.

## Free hosted preview

`render.yaml` configures a free Render preview using `Dockerfile.demo`. It needs a MySQL-compatible
`DATABASE_URL`; the Blueprint asks for this value when the service is created and generates a
separate `MANUS_JWT_SECRET` for demo sign-in. Use demo data only. The free service can sleep while
idle, and this preview uses the storyboard fallback instead of rendering MP4 videos. Manus OAuth,
AI and file storage need their own service credentials and are not enabled by this preview.

## Soundtrack

Every promo is rendered silent-first, then mixed with an original instrumental bed from
`assets/audio/` (`warm.mp3`, `upbeat.mp3`, `calm.mp3`, all 40 s, generated for LocalLaunch) using
ffmpeg: trimmed to 30 s, 1 s fade-in, 3 s fade-out, AAC 128 kbps stereo. The owner picks a bed in
the Promo studio or can choose "No music". The chosen track is stored on the promo row
(`promoVideos.audioTrack`).

## Platform admin

Users with `role = "admin"` get `/app/admin`: totals, mix by business type, every business with
its owner, leads, live automations and promo status, plus recent enquiries and runs across the
instance. It is read-only — owners keep control of their own content. The seeded demo owner is an
admin; `seedExtraSamples()` also seeds a gym (`/s/iron-yard-fitness`) and a coaching centre
(`/s/scholar-academy`) so the multi-vertical story is visible.

## What is real, and what needs a connector

Real: storefront publishing, enquiry capture, AI categorisation, fact-locked draft replies,
approval that pauses and resumes an actual run, editable workflow graphs with typed nodes, dry
tests with node-level logs, duplicate protection, server-rendered MP4, QR codes and time-saved
estimates.

Not real until connected: email, WhatsApp Business and Google Sheets sends. Those actions are
marked `needs_connection` with setup steps; replies are handed to the owner to copy, and follow-up
reminders appear in the dashboard rather than claiming a message was sent.

## Layout

- `shared/domain.ts` — zod schemas, node metadata, EN/KN strings, time-saved estimate.
- `server/features/*` — business, media, storefront, content, leads, workflows, promo, dashboard routers.
- `server/workflows/engine.ts` — typed node executor with step logs, dedupe and resume.
- `server/promo/render.ts` — `@napi-rs/canvas` frames → ffmpeg → storage.
- `server/seed.ts` — idempotent demo café, guarded by `seed_meta`.
- `client/src/pages/app/*` — owner dashboard; `client/src/components/storefront/StorefrontView.tsx` — public page.
