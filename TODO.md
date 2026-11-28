# LocalLaunch — ToDo

Status legend: `[ ]` open · `[x]` done (with evidence noted).

## 1. Full-stack foundation, auth, demo account and owner privacy

- [x] Responsive full-stack app using Manus-supported frontend, backend, database, auth, AI and
      file-storage capabilities; persistent database records for business profiles, approved
      content, media assets, leads, automation definitions and automation runs.
- [x] Owner sign-in for private business management (Manus OAuth), plus a seeded, one-click demo
      account so the app can be presented without signup.
- [x] Public storefront pages separate from the owner dashboard; owner access checks enforced for
      leads, workflow settings, uploaded private assets and run history (a second owner cannot read
      another business's data by id).
- [x] Clear loading, empty, success and error states; validated form inputs and uploaded files;
      integration secrets stay server-side.
- [x] Design: warm editorial minimalism (paper cream, espresso ink, Clay accent, sage status),
      photo-led, responsive, not a generic admin dashboard.

## 2. Business setup and fact-lock

- [x] Owner setup form captures business name, type, description, neighborhood or address,
      opening hours, contact/WhatsApp number, menu items and prices, preferred language, and 3–8
      photos; a separate automation-needs form (section 5).
- [x] Owner-approved profile is the single source of truth for generated text; never invent
      prices, offers, hours, awards or business claims.
- [x] Generated copy is stored and shown as a draft until the owner reviews it; unsupported claims
      are marked for review and require owner approval before publishing.

## 3. Public website

- [x] Polished, mobile-friendly single-page storefront generated from the approved profile,
      published at a unique route `/s/{slug}`, with a share-link button.
- [x] Storefront includes café details, menu, hours, approved photos and a prominent
      WhatsApp/contact action.
- [x] Enquiry form saves customer inquiries to that owner's private lead inbox.
- [x] Only owner-approved information and photos are published (unapproved drafts never render
      on the public page).

## 4. Promo video

- [x] Generate a 30-second vertical 9:16 promo from approved uploaded photos, with simple motion,
      readable captions, menu highlights and a final café/contact card.
- [x] Every price and claim in the video tied to owner-approved profile details.
- [x] Export a real MP4 (ffmpeg + canvas render); never label a still image as a video; if the
      runtime cannot render, show the editable 30-second storyboard and the failure reason.

## 5. AI automation designer

- [x] Automation-needs form asks: repetitive task; starting event/schedule/new information; current
      steps; tools or services involved; actions requiring owner approval; what happens on failure.
- [x] AI summarizes the request, identifies missing details, and asks a concise follow-up question
      when needed.
- [x] Generates an editable visual workflow with typed nodes and connections: trigger (form
      submission, schedule, supported app event), condition, AI step, action, approval, failure
      path (retry, notify owner, hand off).
- [x] Workflow stored as structured data (not an image) with status `draft`, `test`,
      `needs_connection`, `live`, `paused`, `error`; owners can edit nodes, save, dry test, enable,
      pause and inspect run history.
- [x] Every test/live run shows node-by-node status, inputs, outputs, timestamps, errors and final
      result; duplicate processing of the same enquiry prevented; a successful test run is required
      before enabling.
- [x] External action shown `live` only after its real connector is configured and authorized;
      missing connection ⇒ `needs_connection` with setup instructions and an implementation-ready
      workflow specification; never claim an email/WhatsApp/external update was sent unless it was.

## 6. Runnable default workflow — Lead Rescue

- [x] Customer submits storefront enquiry → saved in the correct owner's private lead inbox.
- [x] AI categorizes it (menu question, booking request, general enquiry).
- [x] Draft reply written using only the approved business profile.
- [x] Pause for owner approval before sending; with no real sending connector, provide a copy
      button instead.
- [x] Run and enquiry status recorded in the dashboard.
- [x] Sample enquiry seeded and its test run visible in demo mode; a due reminder appears in the
      owner dashboard when a scheduled reminder cannot actually be sent.

## 7. P1 — QR, language and workflow value

- [x] QR code generated for the published storefront.
- [x] English and Kannada versions of the storefront and promo captions, with owner review of
      translated content before publishing.
- [x] Monthly time saved estimated per automation using only the owner's stated frequency and
      time-per-task, labelled as an estimate and showing the calculation.

## 8. Demo and delivery

- [x] Prefilled sample café with replaceable photos, a public sample page, an example lead and the
      runnable Lead Rescue workflow.
- [x] Clear demo path: open sample café → view storefront → preview/download promo → submit sample
      enquiry → inspect AI categorization and draft reply → approve or copy reply → view run history.
- [x] All primary buttons functional; scope limited to cafés and bakeries (no payments, delivery,
      bookings, maps or unrelated features).
- [x] `manus-routes.json` in sync, logo metadata set, dev command declared, `pnpm check` clean,
      checkpoint saved.

## 9. Evidence (2026-11-28)

- `pnpm check` clean; `pnpm build` succeeds (client chunks + `dist/index.js`).
- `GET /manus-routes.json` returns 200 with the full route set, matching `client/src/App.tsx`.
- `storefront.get {slug:"kaffa-co"}` returns the published profile; `POST /api/demo/login` sets a
  signed demo session; `dashboard.summary`, `workflows.list/get` return seeded data.
- `workflows.get` for Lead Rescue: status `live`, `testPassed: true`, two runs (successful dry
  test; sample enquiry paused at the approval step), time saved `90 × 6 min = 9 h/month`.
- `leads.submit` on `kaffa-co` created a lead and started a run that paused `awaiting_approval`;
  `workflows.approveRun` finished it (`success`); `workflows.test` returned `success`.
- `promo.latest {language:"en"}`: `status: ready`, `/manus-storage/promos/kaffa-co-en_8fb415d8.mp4`.
- `scripts/reset-demo-data.ts` removed the validation lead and restored the sample run's step log.
- Favicon (`client/public/favicon.svg`), README and Dockerfile (ffmpeg + fonts) added.

## 10. Round two (audio, verticals, admin, smoother workflow)

- [x] Promo audio: three original 40 s beds (warm / upbeat / calm) in `assets/audio`, mixed by
      ffmpeg (trim to 30 s, 1 s in, 3 s out, AAC stereo); picker in the Promo studio; track stored
      on `promoVideos.audioTrack`. Verified: `promo.mp4` has H.264 video + AAC audio, 30.0 s.
- [x] Vertical-agnostic product: café, bakery, restaurant, gym, coaching centre, salon with their
      own offering labels ("Menu", "Classes & pricing", "Courses & fees"), enquiry categories,
      promo wording, suggested soundtrack and AI prompts.
- [x] Sample gym `/s/iron-yard-fitness` and coaching centre `/s/scholar-academy` seeded with
      photos, priced plans, approved copy, a Lead Rescue workflow and one sample enquiry each.
- [x] Platform admin at `/app/admin` (role-gated): totals, mix by type, business table, recent
      leads and runs. Demo owner has admin rights.
- [x] Smoother workflow: grouped sidebar (Workspace / Customers / Automate / Platform), launch
      progress bar and quick actions on Overview, guide updated with audio, verticals and admin.
