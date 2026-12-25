# Upfront

A daily 10-minute speaking drill. You get a realistic work scenario, one minute to
prepare, three timed takes out loud, and three minutes of coaching: your pace,
your filler words, whether your main point came first, and a rewrite of what you
said the way an executive would say it.

It is one web app that installs on iPhone, Android and desktop from the browser.
There is no account. Sessions, recordings and streaks stay on the device.

"Upfront" is a working name. Change it in `src/lib/brand.ts`.

## The 10 minutes

| Step | Time | What happens |
| --- | --- | --- |
| Prepare | 1:00 | The scenario, the structure to use (for example BLUF), and room to type your one-sentence point. |
| Take 1, first take | up to 2:00 | Say it out loud. The screen shows the structure and the clock. |
| Break | 0:15 | One cue from the coach for the next take. |
| Take 2, sharpen | up to 1:45 | Same message, tighter. Aim for 90 seconds. |
| Break | 0:15 | A curveball question appears. |
| Take 3, curveball | up to 1:45 | Answer the pushback. Aim for 60 seconds. |
| Review | 3:00 | Score, pace, fillers, structure, fixes, the executive rewrite and playback for each take. |

The app measures on the device, without any AI: words per minute, hesitations
("um", "uh"), crutch words ("like", "you know"), hedges ("I think", "sort of"),
long pauses and the silence before the first word. The coach adds: the core
message it heard, whether that message landed in the opening, which parts of the
structure were covered, four scores, up to three fixes and the rewrite.

There are 66 scenarios in nine categories (status updates, asks and escalations,
bad news, recommendations, pushback, stories, pitches, feedback, introductions)
and six structures (BLUF, PREP, STAR-L, What / So what / Now what, Pyramid,
Problem / Solution / Benefit). You can also type your own topic, for example a
real meeting you have tomorrow.

## Run it on your computer

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no keys the app runs in **demo mode**: the
recording, playback, timers, streaks and history are real, and the transcripts
and coaching are samples that are labelled "Demo". That is enough to try the
whole flow.

To try it on a phone on the same Wi-Fi, the page has to be served over HTTPS,
because browsers only allow the microphone on secure pages:

```bash
npm run dev -- --experimental-https
```

## Turn on real transcripts and coaching

Copy `.env.example` to `.env.local`, fill in one of the two options and restart.
The Settings screen in the app shows which services the server is using.

### Option 1: one free key

Create a key at https://console.groq.com/keys and set:

```bash
GROQ_API_KEY=...
```

This uses Whisper (`whisper-large-v3-turbo`) for transcripts and
`openai/gpt-oss-120b` for coaching. Groq has a free tier with rate limits. The
base limits listed in December 2026 (100 requests a day per model, two hours of
audio a day) leave room for several sessions a day. Your Groq account's limits
page has the numbers that apply to you.

Whisper tends to tidy speech and leave out hesitations. The app prompts it to
keep them, which helps, but the filler count is less reliable than with option 2.

### Option 2: best quality

```bash
DEEPGRAM_API_KEY=...     # https://console.deepgram.com
ANTHROPIC_API_KEY=...    # https://platform.claude.com
```

Deepgram (`nova-3`) keeps every "um" and "uh" and gives the time of each word,
so pace, pauses and fillers are exact. Claude writes the coaching.

Deepgram starts a new account with free credit. The Claude API has no free
tier: a new account buys credits first, $5 at the least.

On your own computer you can use Claude without creating a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Then set `COACH_PROVIDER=anthropic` in `.env.local`. A deployed server needs the
key.

The coach uses `claude-haiku-5-5` by default because it is the lowest-cost
current model. Set `ANTHROPIC_MODEL=claude-sonnet-5-6` or
`ANTHROPIC_MODEL=claude-opus-5-6` for more careful coaching at a higher price,
and `ANTHROPIC_EFFORT` (low, medium, high, xhigh, max) to trade speed for depth.
Opus 5.6 needs an account with 30-day data retention, so it is not available to
organisations set up for zero data retention.

### How the server chooses

| Job | Order |
| --- | --- |
| Transcripts | Deepgram key, then a custom OpenAI-compatible service, then Groq key, then demo |
| Coaching | Claude key, then a custom OpenAI-compatible service, then Groq key, then the built-in rules |

`STT_PROVIDER` and `COACH_PROVIDER` override the order. The built-in rules coach
(`COACH_PROVIDER=rules`) needs no AI: it scores delivery and checks the opening
sentence against a list of signal phrases. It cannot write a rewrite.

Any service with OpenAI-compatible `/audio/transcriptions` or `/chat/completions`
endpoints works through `STT_BASE_URL` and `COACH_BASE_URL`. See `.env.example`.

## Put it online

The app is a standard Next.js project with no host-specific code. Vercel is the
shortest path:

1. Go to https://vercel.com/new and import this repository.
2. Under Environment Variables, add the keys from the section above.
3. Add `APP_PASSCODE` with a code of your choice. Without it, anyone who finds
   the address can use your keys.
4. Deploy, open the address on your phone, go to Settings and enter the code once.

Things to know:

- Vercel's free Hobby plan is for personal, non-commercial use. A product with
  paying users needs the Pro plan or another host.
- Vercel accepts uploads of up to 4.5 MB by default. The app caps a recording at
  4 MB. A two-minute take is roughly 0.6 MB as WebM and 1 MB as MP4.
- The per-address rate limit is kept in memory, so on serverless hosting it
  applies per running instance. It stops a runaway loop and casual abuse. It is
  not a replacement for accounts.
- On any other Node host: `npm run build`, then `npm run start`.

## Install it on a phone

- **iPhone or iPad:** open the address in Safari, tap Share, then "Add to Home
  Screen".
- **Android:** open the address in Chrome, tap the menu, then "Install app" or
  "Add to Home screen".

Installing matters on iPhone. Safari can delete the data of a website that has
not been visited for a week. An app on the Home Screen is exempt. Settings
has an export button that saves everything except the recordings to a file, and
an import button that restores it.

iPhone can ask for the microphone again each time a Home Screen app is opened.
That is how iOS treats installed web apps, not a fault in the app.

Once it has been opened online, the app also opens without a connection. Takes
recorded offline are stored and are reviewed when the connection is back.

## How it is built

```
Phone or desktop browser                         Your server (stateless)
+---------------------------------------+        +----------------------------+
| Screens (React)                       |        | /api/status                |
| Recorder: MediaRecorder, WebM or MP4  | audio  | /api/transcribe  --> Deepgram / Groq / other
| Delivery analysis: pace, fillers      | -----> | /api/evaluate    --> Claude / Groq / other
| Storage: IndexedDB (sessions, audio)  | <----- |  passcode, same-origin,    |
| Service worker: offline app shell     |  JSON  |  rate limit, 4 MB cap      |
+---------------------------------------+        +----------------------------+
```

- **Next.js 16** (App Router, React 19, TypeScript, Tailwind CSS 4).
- **On-device storage** with Dexie over IndexedDB. Nothing is stored on the
  server. The server only passes audio to the speech-to-text service and the
  transcript to the coach, and returns the result.
- **Recording** uses `MediaRecorder` and picks WebM/Opus where the browser has
  it and MP4/AAC otherwise (older iPhones). A screen wake lock keeps the phone
  awake during a session.
- **Transcription happens after each take, not word by word while you speak.**
  The browser's built-in live speech recognition is not available in every
  browser, is unreliable on iPhone, and tends to drop the filler words that this
  app has to count. Each take is sent as soon as it ends, so the transcript and
  the coach's cue arrive during the break.
- **Coaching** returns structured data checked against one schema
  (`src/lib/coach/schema.ts`), whichever provider writes it.

```
src/app/                 pages and the three API routes
src/components/          screens: home, session, review, history, settings, charts
src/lib/analysis/        pace, fillers, hedges, pauses, scoring (pure functions)
src/lib/coach/           the coaching prompt, the output schema, the rules coach
src/lib/server/          provider settings, request guard, speech-to-text and coach adapters
src/lib/client/          storage, recorder, session state machine, processing pipeline
src/lib/scenarios.ts     the scenario library
src/lib/frameworks.ts    the six structures
public/sw.js             the service worker
tests/unit/              unit tests (Vitest)
tests/e2e/               browser tests (Playwright)
```

## What it costs to run

Prices were read from the providers' pages in December 2026. The per-session
figures are estimates from those prices, not measurements. A session has at most
5.5 minutes of audio.

| Setup | Transcripts | Coaching | One session | Daily for a month |
| --- | --- | --- | --- | --- |
| Demo mode | sample | sample | $0 | $0 |
| Groq free tier | free, rate limited | free, rate limited | $0 | $0 |
| Groq paid | $0.04 per hour of audio | $0.33 / $0.71 per million tokens | about $0.01 | about $0.35 |
| Deepgram + Claude Haiku 5.5 | $0.0048 per minute | $0.10 / $0.50 per million tokens | about $0.03 | under $1 |
| Deepgram + Claude Sonnet 5.6 | $0.0048 per minute | $2 / $10 per million tokens | $0.08 to $0.13 | $2.50 to $4 |
| Deepgram + Claude Opus 5.6 | $0.0048 per minute | $4 / $20 per million tokens | $0.14 to $0.24 | $4 to $7 |

The coaching estimates assume 6,000 to 9,000 input tokens and 4,500 to 9,000
output tokens per session, which includes the model's thinking.

Deepgram gave new accounts $200 of credit at the time of writing, with no card
needed and no expiry, which covers several thousand sessions. Hosting on Vercel
Hobby is free for personal use.
Check the current numbers before relying on them:
[Deepgram](https://deepgram.com/pricing), [Groq](https://groq.com/pricing),
[Claude](https://platform.claude.com/docs/en/about-claude/pricing),
[Vercel](https://vercel.com/pricing).

## Privacy

- Sessions, transcripts, scores and recordings are stored in the browser on the
  device and nowhere else. Recordings are deleted from the device after 30 days
  by default. Settings changes that, and can delete everything.
- During a session each recording is sent through your server to the
  speech-to-text service you configured, and the transcript is sent to the
  coaching service. Their data policies apply. `DEEPGRAM_MIP_OPT_OUT=true` opts
  out of Deepgram's model improvement program.
- The server has no database and does not store recordings or transcripts. Its
  logs only hold error messages, including error text returned by a provider.
- Keys stay on the server and are never sent to the browser.

## Tests

```bash
npm run check       # lint, type check, 108 unit tests
npm run test:e2e    # 11 browser tests
```

The browser tests build the app, start it twice in demo mode (once open, once
behind an access code) and drive Chrome at phone size with a fake microphone
and a controlled clock. They cover a full session from the first tap to the
streak screen, resuming an interrupted session, a blocked microphone, the
progress charts and table, export and import, offline use, and the access code.

They need a Chrome or Chromium. Either install Playwright's
(`npx playwright install chromium`) or point at one you have:

```bash
CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
```

## What has not been verified

- **No live provider call was made.** The Deepgram, Groq and Claude adapters
  were written from the providers' documentation and are unit tested against
  sample responses. The first run with real keys is the real test.
- **No real iPhone or Android device was used.** Everything was exercised in
  desktop Chrome at phone size. Safari on iPhone is where recording quirks are
  most likely.
- **No deployment was made.** The production build runs locally.

## Growing this into a product

The app is local-first on purpose: one person can use it for free, with no
database to pay for or keep alive. The parts that a business needs are separate
additions, not rewrites:

1. **Accounts and sync.** Add sign-in and a hosted Postgres (for example
   Supabase), and sync the records in `src/lib/types.ts`, which are already plain
   data with stable ids. Supabase's free tier pauses a project after a week
   without activity, so this is worth adding when there are users, not before.
2. **Per-user limits and billing.** Replace the shared access code and the
   in-memory rate limit with per-account quotas, and add Stripe for
   subscriptions. The provider cost per session above is the number to price
   against.
3. **Store listings.** The same app can be wrapped with Capacitor for the App
   Store and Google Play. Apple's developer program is $99 a year and Google
   Play's registration is $25 once.
4. **Hosting.** Move from the free plan to a paid one, or to any host that runs
   Next.js. Nothing in the code depends on Vercel.

## Notes for contributors

- `AGENTS.md` asks coding agents to read the Next.js guides shipped in
  `node_modules/next/dist/docs/` first, because Next.js 16 differs from older
  versions in ways that matter here.
- Provider adapters live in `src/lib/server/stt/` and `src/lib/server/llm/`.
  A new provider is one file plus a branch in `src/lib/server/config.ts`.
- `npm run icons` regenerates the app icons from `public/icons/icon.svg`.
