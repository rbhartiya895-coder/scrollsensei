# ScrollSensei

**Quit doomscrolling. Start leveling up.**

ScrollSensei turns a book chapter into a three-minute lesson you can read, hear, play and explain back, in 11 languages.

**[Open the app](https://scrollsensei.vercel.app)** · **[Try the sample lesson, no account needed](https://scrollsensei.vercel.app/demo)**

Sarvam Year-End Hackathon 2026 · Track: **Read More Books**

## What it does

Many people want to read more, but the phone wins at the end of the day. ScrollSensei makes the first step small and gives reading the pull of a game.

1. **Bring a chapter.** Upload an English or Hindi PDF of up to 20 pages and 4 MB, or paste the text.
2. **Get a lesson.** A two-minute summary, three takeaways, one action to try and five questions, in English, Hindi or both. Every question must quote words found in the source.
3. **Read, see or listen.** Follow the narration with captions, and translate a lesson into any of 11 languages.
4. **Play.** Chapter Blitz is five questions in 60 seconds. Earn Elo, keep a daily streak, climb from E-Rank to S-Rank and challenge a friend to a duel.
5. **Explain it back.** Record a short recall for feedback, or talk live with Sensei, a voice agent that knows the chapter.

The [sample lesson](https://scrollsensei.vercel.app/demo) and [demo Blitz](https://scrollsensei.vercel.app/demo/blitz) work without an account. Uploading a chapter needs a guest profile, which takes a nickname and no email, or an account. Friend duels need an account.

## Sarvam products used

| Product | What it does here | Code |
| --- | --- | --- |
| **Document AI** | Extracts the text from uploaded PDF chapters | [document-ai.ts](src/lib/sarvam/document-ai.ts) |
| **Sarvam 105B** (`sarvam-105b`) | Writes the lesson and quiz, and gives feedback on spoken recall | [client.ts](src/lib/sarvam/client.ts), [generate.ts](src/lib/lessons/generate.ts), [voice-server.ts](src/lib/lessons/voice-server.ts) |
| **Bulbul** (`bulbul:v4-flash`) | Narrates lessons, including the bundled sample in 11 languages | [bulbul.ts](src/lib/sarvam/bulbul.ts) |
| **Mayura** (`mayura:v1`) | Translates a saved lesson and its questions. The sample's bundled translations came from Sarvam Translate | [sprint-rest.ts](src/lib/sarvam/sprint-rest.ts), [translation.ts](src/lib/lessons/translation.ts) |
| **Saaras** (`saaras:v4`) | Transcribes Voice Recall | [sprint-rest.ts](src/lib/sarvam/sprint-rest.ts) |
| **Dictate** | Turns a spoken reading note into clean, editable text | [sprint-rest.ts](src/lib/sarvam/sprint-rest.ts) |
| **Voice Agents** | Powers Explain it back, a live conversation about the chapter | [voice-agent.ts](src/lib/sarvam/voice-agent.ts), [coach-session.ts](src/lib/lessons/coach-session.ts) |
| **Sarvam Prism** (`sarvam-prism`) | Chooses which takeaway to revisit after a recall | [prism-review.ts](src/lib/sarvam/prism-review.ts) |
| **Token Factory** (`embeddinggemma-2`) | Searches the reader's library by meaning | [embeddings.ts](src/lib/sarvam/embeddings.ts) |
| **Content Studio** (Dubbing API) | Dubbed the 19-second app walkthrough on Home from English into Hindi. This was done once, offline, with voice cloning off. The app plays the saved file with Hindi subtitles and makes no live dubbing calls | [walkthrough-dubbing.ts](src/lib/sarvam/walkthrough-dubbing.ts) |

Sarvam keys stay on the server. For Explain it back, the browser streams audio to Sarvam through a single-use address that the server requests.

## Run it locally

Use Node.js 24 LTS and npm.

```bash
git clone https://github.com/rbhartiya895-coder/scrollsensei.git
cd scrollsensei
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The home page, theme previews and sample lesson work with no configuration.

For uploads, accounts and live AI:

1. Copy [.env.example](.env.example) to `.env` and add your own Supabase and Sarvam values. `.env` is ignored by Git.
2. Apply the [migrations](supabase/migrations) 001 to 018 in order to an empty Supabase project.
3. Set `ENABLE_LIVE_AI=true`. Library search, recall review and Explain it back each have a separate switch, listed under [Environment variables](#environment-variables).

Check your setup with:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run start
```

Stop the development server before `npm run start` if it is using port 3000.

## What has and hasn't been tested

- Explain it back has been tested on the live site in English on desktop. Hindi conversations are untested.
- Safari, Firefox and physical phones are untested.
- Captions follow saved segment timings, not individual words.
- Daily limits per player and across the app protect the paid AI features. See [Runtime and quota behavior](#runtime-and-quota-behavior).

## Technology

Next.js App Router, React, TypeScript and Tailwind CSS. Supabase provides PostgreSQL with Row Level Security, sign-in and private Storage. The app is hosted on Vercel and uses the official `sarvamai` SDK and `@sarvam/voice-agents-sdk`, with Zod for validation.

## Game rules

### Elo scoring

A Chapter Blitz awards Elo using this formula.

```text
round(
  (correct * 20 + speed_bonus + perfect_bonus)
  * streak_multiplier
)
```

- `speed_bonus` equals `remaining_seconds` when `correct >= 3` and equals `0` otherwise.
- `perfect_bonus` equals `25` when `correct == 5` and equals `0` otherwise.
- `streak_multiplier = 1 + min(streak_days * 0.05, 0.50)`

Answering all five practice questions of a chapter awards a flat 25 Elo, right or wrong, once per player and saved source. Remaking or deleting the lesson does not pay again. Chapters finished before migration 017 pay nothing.

| Duel outcome | Elo award |
| --- | ---: |
| Winner | +60 |
| Giant Slayer winner | +85 |
| Loser | +15 |

The Giant Slayer award replaces the standard winner award.

### Rank ladder

| Rank | Elo | Title | Color |
| --- | ---: | --- | --- |
| E | 0–149 | Back-Cover Skimmer | `#94A3B8` |
| D | 150–399 | Page Flipper | `#10B981` |
| C | 400–799 | Chapter Hunter | `#00E5FF` |
| B | 800–1299 | Plot Weaver | `#FF6B1A` |
| A | 1300–1899 | Lore Sage | `#FACC15` |
| S | 1900+ | Grand Sensei | `#8B5CF6` |

### Themes

| Theme | Availability |
| --- | --- |
| Shonen Flame | Default |
| Ink Manga | Unlocks at D-Rank |
| Shadow Hunter | Unlocks at B-Rank |
| System | Unlocks at A-Rank |

### Design

Use an original anime-inspired fox mascot that evolves through six forms, one per rank from E to S. Shonen Flame is the default look: warm paper, ink outlines, round corners. System is the dark HUD with cyan borders, unlocked at A-Rank. Keep corners round in every theme and one aura color per rank. Build responsive mobile-first layouts with playful microcopy and accessible controls.

## Deploy on Vercel Hobby

### Environment variables

Set these in the Vercel project's **Production** environment. Use a separate configuration and credentials for any Preview deployment that needs live services.

| Name | Set it to | Visibility |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | The canonical HTTPS origin you will open in the browser, such as `https://your-project.vercel.app` | Public |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL | Public |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The project's `sb_publishable_…` key | Public |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | The Cloudflare Turnstile widget site key for the canonical hostname | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | The Supabase service-role key for private jobs, lessons and quotas | Sensitive, server only |
| `SARVAM_API_KEY` | The Sarvam subscription key | Sensitive, server only |
| `ENABLE_LIVE_AI` | `true` allows bounded paid requests. `false` pauses them, while saved lessons, existing audio, typed notes and the public demo remain available. | Server only |
| `ENABLE_LIBRARY_SEMANTIC_SEARCH` (optional) | `true` shows library search by meaning. Needs live AI. Off by default. | Server only |
| `ENABLE_PRISM_REVIEW` (optional) | `true` shows the recall review suggestion. Needs live AI. Off by default. | Server only |
| `ENABLE_VOICE_COACH` (optional) | `true` shows Explain it back. Needs live AI, migration 018 and the four values below. Off by default. | Server only |
| `SAMVAAD_API_KEY` | A Sarvam key with Voice Agents access | Sensitive, server only |
| `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID`, `SAMVAAD_APP_ID` | The Voice Agents organization, workspace and agent IDs | Server only |
| `ENABLE_GOOGLE_AUTH` | Optional. Set `true` after enabling Google in Supabase Auth. Defaults to disabled. | Server only |
| `BULBUL_MODEL` (optional) | Defaults to `bulbul:v4-flash`. Set to `bulbul:v3` for fallback on new tracks | Server only |

The demo needs only `NEXT_PUBLIC_APP_URL`. Guest profiles additionally need the public Supabase values and Turnstile. The two server keys enable live PDF processing and lesson storage and generation. The Turnstile secret belongs in Supabase Auth settings. Keep it out of the Vercel and browser environments.

### First deployment

1. Select a personal Hobby project, import the repository with the **Next.js** preset, and use the repository root and `main` as the production branch. The repository pins Node.js 24 and enables Fluid Compute. Choose a project region near the Supabase database. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) · [Fluid Compute](https://vercel.com/docs/fluid-compute)
2. On an empty database, apply migrations 001–018 in order. For the existing production project, verify the schema and ledger entries 005–008, then apply [009 Chapter Blitz](supabase/migrations/202612250009_chapter_blitz.sql), [010 Elo rewards](supabase/migrations/202612250010_blitz_elo.sql) and [011 daily progress](supabase/migrations/202612250011_daily_progress.sql) in order before deploying Sprint D. Migrations 001–004 predate the production ledger. Configure Supabase Auth as described in [Sprint B configuration](#sprint-b-configuration).
3. Create a [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/get-started/) widget for the canonical hostname. Enable **Turnstile** under Supabase **Authentication → Bot and Abuse Protection** and enter the widget's secret there. Enter its site key in Vercel. Set an appropriate anonymous signup IP limit in **Authentication → Rate Limits**. Supabase's default is 30 anonymous signups per hour per IP. Verify that a new guest can complete the challenge and that a direct signup without a CAPTCHA token is rejected before enabling paid requests. Share the same origin between the browser, the widget and the app configuration. [Supabase CAPTCHA setup](https://supabase.com/docs/guides/auth/auth-captcha) · [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
4. Set the environment variables above, then deploy once the reviewed changes are on `main`. If a Preview URL also needs interactive demo grading, set `NEXT_PUBLIC_APP_URL` for that environment to the exact Preview alias you intend to open. The app rejects write requests from other aliases. Rebuild after changing public variables.
5. Open `/demo` in a new browser session, switch languages, play a bundled recording, and answer a question. Turn on `ENABLE_LIVE_AI` only after the sign-up challenge and the database quotas are confirmed. Use an isolated environment with its own limits, service credentials, and CAPTCHA configuration for paid end-to-end testing.

### Runtime and quota behavior

- The browser posts a raw PDF capped at **4 MiB**, below Vercel Hobby's default **4.5 MB** request limit. The provider accepts up to 20 pages per parse. Lesson generation accepts at most 12,000 source characters. The extracted text response is bounded to 512 KiB of Markdown before JSON encoding. [Vercel Functions limits](https://vercel.com/docs/functions/limitations) · [Sarvam Document AI limits](https://docs.sarvam.ai/doc-ai/api/document-intelligence/languages-formats-limits)
- PDF submission and individual status requests have **60-second** function limits. The job itself is asynchronous and expires after five minutes. Each browser poll makes a separate request. Supabase stores the provider job ID and a short polling lease so refreshes and concurrent requests reuse the same submission. No scheduled job or persistent worker is required. Lesson generation has a **120-second** function limit and an **88-second** provider deadline. These fit Hobby's 300-second Fluid Compute limit. [Vercel duration limits](https://vercel.com/docs/functions/configuring-functions/duration)
- Supabase enforces rolling 24-hour reservation quotas across every app instance. PDF jobs allow **3 per player / 60 globally**. Lessons allow **3 per player / 30 globally**, with at most one recovery call per reservation. Accepted duplicates reuse their job; completed lessons reuse their cached result. A new anonymous account has its own per-player allowance, and still shares the global caps.
- Set `ENABLE_LIVE_AI=false` and redeploy to pause new PDF and lesson submissions while keeping the demo and saved lessons available. Existing PDF jobs can still be checked while they are within their processing deadline.

## Free demo lesson

Open **Try the free demo** from the home page or visit `/demo`. *A Bookmark for Tomorrow* is an original bundled English–Hindi lesson with eleven selectable language versions, three takeaways, one practical action, and five server-graded questions. Bulbul narration is bundled for the original and Tamil versions. The Voice Recall and Voice Notes examples play a synthetic spoken clip and show the captured Saaras, Sarvam 105B, and Dictate results. Demo visits use zero Sarvam credits. Quiz answers reset on reload and playback positions are kept for the current browser tab.

## Sprint A

Apply [lesson languages and AI reservations](supabase/migrations/202612250005_lesson_languages_and_ai.sql) and then [Voice Notes](supabase/migrations/202612250006_voice_notes.sql) after the audio migration. Run [Sprint A SQL permission tests](supabase/tests/sprint_a_permissions.sql) on an isolated database after applying both.

- **Lesson languages.** English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi, and Odia. A profile preference selects the default when opening saved lessons. Translation uses Mayura on demand and caches the visible lesson under its owner, source version, and language. The demo uses bundled Sarvam Translate results. Localized questions retain the original IDs and option order. The server continues to grade from the original answer key. Answer explanations appear after submission in the original wording. [Translate API](https://docs.sarvam.ai/api-reference/text/translate-text)
- **Narration.** Bulbul can narrate any available translation in the eleven supported languages. Each narration uses its own private cache key. [Bulbul models](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)
- **Voice Recall.** Record up to 25 seconds, play the clip, transcribe with Saaras v4, and confirm the edited transcript for educational feedback from Sarvam 105B. The app does not save the clip or the recall transcript. [Saaras REST API](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- **Voice Notes.** Record a separate clip and run it through Sarvam Dictate. Edit the result and save one note per owned lesson. Saved notes can also be typed and edited with live AI paused. Audio is sent only when requesting processing. [Dictate Clip API](https://docs.sarvam.ai/api-reference/dictate/clip)
- **Explain it back.** A signed-in reader talks through a saved chapter with Sensei, a Sarvam Voice Agent, for up to 2 minutes 50 seconds. The reader confirms they are 18 or older and that the conversation is recorded and processed by Sarvam. The browser streams audio to Sarvam through `@sarvam/voice-agents-sdk`. The server reserves the session, requests the short-lived address and keeps the key. Captions stay on the page, and ScrollSensei saves no audio or transcript. Elo, streak and completion never change. The limits are 1 conversation per player and 10 across the app in 24 hours, 2 at once. It is hidden unless `ENABLE_LIVE_AI` and `ENABLE_VOICE_COACH` are both `true`. [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)
- **Limits.** Rolling 24-hour limits are 3 translations per player and 15 across the app, and 5 requests per player and 60 across the app for each of transcription, feedback, and Dictate. The translation worker uses at most 43 bounded requests per lesson and runs at most four at once. Each paid operation also has a concurrent reservation limit. Cache reads and note edits do not reserve paid requests.

## Supabase guest profiles

1. Create or select a Supabase project. In the project dashboard, enable **Anonymous Sign-Ins** under **Authentication → Sign In / Providers**. If you use the CAPTCHA-protected production project locally, add your local hostname to the Turnstile widget and configure its site key in your local environment.
2. For a local or isolated project, apply the schema migrations following the deployment sequence above.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the local, ignored `.env` using your project URL and the `sb_publishable_…` key from the dashboard. Restart Next.js after changing environment variables. Guest profiles use the publishable key with Row Level Security.
4. Open the home page or **Profile**, choose **Start as a guest**, and submit a nickname. New profiles begin at E-Rank with zero Elo. The profile page saves nickname and the default lesson language. Hinglish opens the original bilingual view.

Keep the browser's cookies and site data to return to the same guest account. To use it on another device, open **Profile → Keep my guest progress**, verify an unused email, and set a password. Supabase retains the original user ID and its learning history. Clearing browser data before upgrading can make the guest profile inaccessible. An email already linked to a different account cannot be used for this upgrade.

The Themes dialog saves unlocked selections to the guest profile after onboarding. Shonen Flame is the default and the sole unlocked theme at E-Rank. Demo Mode previews all four themes until you exit, navigate away, or reload. The profile's saved theme and progression are unaffected by previews.

Supabase documentation covers [anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous), [server-side authentication](https://supabase.com/docs/guides/auth/server-side), and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Sprint C

- **Library.** Open **Library** for the most recent 100 PDF jobs and 100 completed lessons. The library shows extraction status, links to associated lessons, and reports reading completion and submitted quiz answers. New uploads save a private PDF copy when storage is available. Older jobs retain their extracted text and have no original download unless a copy was saved. Original downloads expire after two minutes.
- **Learning modes.** Select **Read**, **Visual**, or **Listen** on the demo and saved lessons. Visual mode uses the same validated Sarvam 105B takeaways, explanation, and practical action as the written lesson. The concept map and expandable cards need no additional AI request. Voice Recall, Voice Notes, and quiz grading remain available below the lesson.
- **Narration.** The demo bundles Bulbul v4 Flash audio for English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi, and Odia, plus the original bilingual track. Changing language switches the available audio. Personal narration reuses the private cache scoped by owner, lesson, language, and source.
- **Development generation.** Run `node --conditions=react-server --env-file-if-exists=.env --import tsx scripts/generate-localized-demo.ts --generate-demo [language ...]` in the authorized development environment. This makes live Bulbul requests only for missing tracks. Production serves bundled assets without API calls. [Supported Bulbul languages](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/set-the-language)
- **Verification.** Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`. Run the seven permission suites on an isolated database, including the [personal library suite](supabase/tests/personal_library_permissions.sql).

## Sprint D

- Open an eligible saved lesson in **Library** and choose **Chapter Blitz** before checking any practice answer. Blitz uses the five original saved question prompts and options. Ordinary practice still supports the selected available translation and gives immediate feedback.
- Start the 60-second timer when you are ready. Each saved choice is final. Refreshing or opening a second tab reloads the same attempt and deadline. Submit after saving all five. At timeout, only choices already received by the server count. The next sync finalizes the result if you left the page.
- Each saved chapter source permits one attempt per player, including across generation versions. A revealed practice answer makes that source ineligible. Practice remains available before or after an attempt and temporarily withholds feedback for an active Blitz on that source.
- The result shows correctness, explanations, base points, speed and perfect bonuses, streak multiplier, rank progress and theme unlocks. Speed uses whole seconds remaining at completion. The server saves the reward receipt and profile Elo together. Progression needs a saved lesson. Public demo activity does not advance profiles.
- The daily goal is one first-time completion of all five practice answers for a chapter or a submitted Blitz finished before its deadline. A timeout can still award Elo for correct saved answers. Both qualifying paths share one credit per Asia/Kolkata calendar day. A Blitz that completes today's goal uses the updated streak. Completing all five practice questions awards the flat 25 Elo described under [Elo scoring](#elo-scoring).
- Earn one streak shield every seven credited streak days, up to two stored shields. When you next qualify after a gap, a shield covers each missed day if you have enough for the whole gap. Missed days add no streak credit. If shields cannot cover the gap, the current streak starts at one and unused shields remain. Achievements recognize a first activity, a three-day streak, and a perfect on-time Blitz.
- Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`. Run all ten SQL permission suites against the migrated test database, including [Chapter Blitz](supabase/tests/chapter_blitz_permissions.sql), [Elo](supabase/tests/blitz_elo_permissions.sql) and [daily progress](supabase/tests/daily_progress_permissions.sql). Production smoke tests use disposable owner-scoped fixtures.

## Sprint B configuration

Sprint B verified hosted sign-in and email verification, profile creation, guest signup, owner isolation, and the responsive authentication layouts. The remaining hosted auth checks, including password recovery, fresh-account onboarding, guest conversion, and broader cross-device persistence, are deferred to Sprint F. Google sign-in is disabled. [Production app](https://scrollsensei.vercel.app)

Use an isolated Supabase environment for auth QA so test users and mail do not affect production.

1. In **Authentication → Sign In / Providers**, enable Email, **Confirm email**, and **Anonymous Sign-Ins**. Retain the existing Turnstile configuration. Add any isolated QA hostname to its widget and use the matching site key.
2. Under **URL Configuration**, use the canonical HTTPS app origin as **Site URL**. Allow the exact `<origin>/auth/confirm` redirect. Add `<origin>/auth/callback` if using Google. For localhost, explicitly allow the matching local URL in the isolated project.
3. Configure custom SMTP before opening email registration to the public. Supabase's default mailer restricts delivery to project team addresses. For custom SMTP, disable email link tracking if it rewrites confirmation URLs. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. In **Authentication → Emails**, make **Confirm signup**, **Reset password** and **Change email address** show the one-time code `{{ .Token }}` and no link. Change the templates before deploying a version without link sign-in. Under **Sign In / Providers → Email**, use an 8-digit code that expires after 15 minutes. The app accepts 6 to 10 digits.

   The code is typed on the device where sign-up, password reset or guest conversion started, so opening the email never signs in another device. The pending address stays in an HttpOnly cookie for up to one hour. Links from earlier emails open a page that asks for a new code and never sign anyone in. Sign-up asks for the password after the code, so a password chosen by someone else who registered the address first never works. Password setup requires the verified session and expires after 15 minutes. Guest conversion uses the Change email address template and keeps the existing owner ID. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Guest conversion](https://supabase.com/docs/guides/auth/auth-anonymous/convert)
5. If Google credentials are available, register the app origin and Supabase's OAuth callback `https://<project-ref>.supabase.co/auth/v1/callback` in Google Cloud. Enable Google in Supabase with the client ID and secret, then set `ENABLE_GOOGLE_AUTH=true` in the app environment. [Supabase Google Auth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

To verify Sprint B, register an account, enter its emailed code, and check that home, profile, and a direct private lesson URL require onboarding. Confirm protected API calls reject the incomplete account. Complete onboarding and verify E-Rank, language, and avatar. Use a separate browser to sign in and check the same saved lessons, submitted answers, notes, and preferences. Sign in as another player and verify the data stays private. Test password recovery, logout, the free demo, and upgrading an active guest with an unused email. Run the [onboarding SQL permission suite](supabase/tests/profile_onboarding_permissions.sql) and the earlier permission suites on a test database.

### Verify guest profiles after applying the migration

1. In Supabase SQL Editor, paste and run the full [profile permissions test](supabase/tests/initial_profiles_permissions.sql). Check the messages for `ScrollSensei profile permission checks passed`. The tests create two temporary auth users, switch into the API roles, and roll back the fixtures. They verify row isolation, retries, zero defaults, column permissions, and theme constraints.
2. In a browser, start a guest profile and check that it begins with zero Elo, zero streak and zero shields. Reload, edit the nickname and language, then reload again and check the saved values. Open onboarding in two tabs of the same browser and verify that a retry keeps the original profile.
3. In a separate browser profile or private browser session, create a second guest. Compare the two anonymous user IDs in **Authentication → Users** and the corresponding rows in **Table Editor → profiles**.
4. On an E-Rank account, preview Ink Manga, Shadow Hunter and System in Demo Mode. Check that **Saved theme** stays Shonen Flame on **Profile** and after a reload.

## PDF text extraction

Apply the [document jobs migration](supabase/migrations/202612250002_document_jobs.sql) after the profiles migration. Set `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the server environment and restart Next.js. The existing Supabase URL and publishable key still handle player sign-in. Keep the service-role key in `.env` or your deployment's server secrets.

Create a guest profile, then upload an English or Hindi PDF from the home page. Each PDF can be up to 4 MiB and 20 pages. One press uploads the file, reads it and writes the lesson in the chosen language. A chapter over 12,000 characters is split at sentence ends, and the player picks the part to start with. The writer gets up to three tries, and every question must quote words found in the source. The app allows one active job per player, three new jobs per player and 60 across the app in a rolling 24-hour window. Each job has five minutes to finish. Reloading the home page restores the latest upload for the signed-in player. Selecting the same file and language again resumes or returns the original job when it is still reserved. Uploads go to Sarvam for processing. ScrollSensei stores the job and extracted Markdown in Supabase under the player's profile.

`GET /api/documents/{id}` returns `text` and `pages` on a completed job owned by the signed-in player. The `text` field is untrusted Markdown and the app displays it as plain text. Partial and empty results do not produce lesson input. A timed-out or unconfirmed submission keeps its reservation so retrying the same file cannot create a second provider job.

Use `npm run test:documents` for the local tests. On Node 24, `npm run check:document-ai` submits one original one-page PDF to the live Sarvam API and verifies its recovered text. It uses the Sarvam key and can incur one page of usage.

## AI learning lessons

Apply the [learning lessons migration](supabase/migrations/202612250003_learning_lessons.sql) after the document jobs migration. It uses the same Supabase server credential and Sarvam API key as PDF extraction. Run the [lesson permission checks](supabase/tests/learning_lessons_permissions.sql) in the Supabase SQL Editor after applying it. The permission checks roll back their fixtures.

Sign in with a guest profile and choose **Paste source text** or **Use extracted PDF text** in the lesson form. Use 120 to 12,000 characters of readable material with enough facts for five questions. For longer PDFs, paste a suitable excerpt. The selected passage is sent to Sarvam 105B. The app keeps the generated lesson and a source fingerprint. It displays saved lessons under the owning player's profile after a reload.

Each player can generate one lesson at a time. The limits are three new generation requests per player and 30 across the app per rolling 24 hours. Reusing the same normalized source on the same profile returns its completed lesson or current reservation. An invalid AI response can trigger one recovery call. Practice answers are checked on the server. A response reveals the correct choice and explanation after submission, and retries preserve the first choice for that question.

Run `npm run test:lessons` for local validation tests. Run `npm run check:learning-content` for a live Sarvam 105B check with an original passage. The live check reports token usage and validates the generated structure and source references.

## Bulbul narration

Apply the [lesson audio migration](supabase/migrations/202612250004_lesson_audio.sql) after the lesson migration and run the [audio permission suite](supabase/tests/lesson_audio_permissions.sql) in the SQL Editor. The migration creates the service-only reservation table and the private `lesson-audio` Storage bucket. Private tracks play directly from Supabase using owner-checked URLs that expire after 30 minutes. The Vercel function sends only state, timings and the signed URL. Audio uploads to Supabase are capped at 12 MiB and remain within the 150-second function budget. If you clean up old Storage objects, use the Supabase Storage API or dashboard.

The existing `ENABLE_LIVE_AI` gate also controls new narration jobs. No Vercel Firewall rule is configured. Paid routes rely on sign-in, Turnstile for new sessions and the database quotas; a Vercel rate limit that includes `POST /api/lessons/{id}/audio` is a recommended later addition. A player can have one active narration reservation and two new reservations per rolling 24 hours. The app allows four active reservations and 20 new reservations globally. Failed reservations count toward those limits. One explicit Sarvam rate-limit rejection can be retried within its reservation. Existing tracks and the bundled demo remain playable while generation is paused.

English uses `aparna_en_edtech` and Hindi uses `roopa_hi_narration` on `bulbul:v4-flash`. The optional server-only `BULBUL_MODEL=bulbul:v3` uses `roopa` for both languages on new tracks. The selected model never changes mid-job. The player uses timing measured from PCM and the language mapping includes English and all ten supported Indian languages for future translations. [Sarvam voice catalog](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices)

Run `npm run check:bulbul` to synthesize two short original samples and report character usage, latency and decoded audio duration. `npm run check:bulbul -- --demo` generates the bundled demo WAV and timing metadata when both output paths are absent. Each check makes live Sarvam calls.

## Official Sarvam references

- [Sarvam Agent Skills](https://github.com/sarvamai/skills)
- [Sarvam documentation](https://docs.sarvam.ai/)
- [Sarvam documentation index for agents](https://docs.sarvam.ai/llms.txt)

## License

[MIT](LICENSE)

## Sprint E

Friend duels use migration 012, applied in production after verifying ledger entries 005–011. Invitations share only the five question prompts and answer options after the owner explicitly confirms. Both players need permanent accounts with completed profiles. Each accepted player starts a separate server-enforced 60-second round. Ratings are snapshotted for both players at acceptance. A win against an opponent at least 300 Elo higher earns 85 Elo, replacing the normal 60. Ties earn zero. Both players must save an answer for rewards. Empty rounds earn zero. Invitations expire after 48 hours. Each saved source permits one duel participation per player. Practice or Blitz exposure disqualifies participation.

Flex Cards export as 1080×1920 PNGs drawn with browser Canvas, in four designs: rank, duel victory, Blitz and streak. They show only the nickname, rank and saved results. Sharing uses the native share sheet and falls back to a download. Device-native share sheets require hands-on testing. Profile rendering, original mascot idle animation, button feedback, learning-card entrances and segment captions are present locally. The reference video has been inspected for interaction pacing. This is the first visual pass for hands-on review. Further motion refinement can follow user feedback.

Captions use the exact narration text and existing audio segment starts, driven by playback time. No word timestamps have been generated. Segment timing is available for all 11 bundled demo languages and the original bilingual recording. Personal narration uses its saved segment metadata. Smaller phrase or word alignment remains unsupported. No paid development API calls were made.

The local regression suite (24 tests), 11 SQL permission suites on isolated PGlite, lint, typecheck and production build passed. Browser tests at 390 and 1440 pixels checked demo caption playback, pause, seek, language switching, reduced motion and overflow. Local recordings are stored in the session visualization folder as sprint-e-local-390.webm and sprint-e-local-1440.webm. These recordings are silent and do not establish perceptual word alignment. Production concurrency checks verified simultaneous invitations and acceptance, identical retry deadlines, competing first-choice saves, parallel completion and eight stable result retries. SQL confirmed exactly one 85-Elo winner award and one 15-Elo loser award. Temporary QA fixtures are identified by the Sprint E QA prefix. Browser captions were checked in all 11 demo languages and the original bilingual track. Full real-account invitation journeys and device-native sharing remain for hands-on review.
