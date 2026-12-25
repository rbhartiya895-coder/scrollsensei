# ScrollSensei

**Quit doomscrolling. Start leveling up.**

Sarvam Year-End Hackathon 2026

- **Track** — Read More Books
- **Development status** — M2.3, AI learning lessons

## MVP architecture

ScrollSensei is an original anime-inspired gamified reading app that transforms PDF chapters into three-minute daily learning experiences. A two-minute bilingual summary leads into a 60-second Chapter Blitz.

### Mandatory Sarvam products

1. **Document AI** extracts text from PDF chapters.
2. **Sarvam 105B** turns the extracted text into JSON containing a two-minute conversational bilingual summary, three takeaways, one practical action, and five multiple-choice questions.
3. **Bulbul TTS** generates natural Indian-accented audio from the conversational summary.

### Technology stack

- Next.js App Router, TypeScript, and React.
- Tailwind CSS and CSS variables.
- Supabase PostgreSQL, anonymous authentication, Row Level Security (RLS), and private Storage.
- Vercel.
- Official `sarvamai` JavaScript SDK.
- Zod for validation, Vitest for tests, Motion for animations, and html2canvas for PNG Flex Cards.

### Core features

- PDF upload and three preloaded sample chapters.
- Bilingual audio and text summaries.
- A 60-second, five-question Chapter Blitz.
- An Elo-based anime rank ladder with promotion animations and confetti.
- Daily streaks that roll over at midnight IST, plus streak shields.
- Unlockable cartoon sticker badges.
- Asynchronous 1v1 friend duels.
- Shareable PNG Flex Cards.
- Three switchable anime-inspired themes and Demo Mode for previewing locked themes.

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
| D | 150–399 | Page Flipper | `#22C55E` |
| C | 400–799 | Chapter Hunter | `#3B82F6` |
| B | 800–1299 | Plot Weaver | `#8B5CF6` |
| A | 1300–1899 | Lore Sage | `#F59E0B` |
| S | 1900+ | Grand Sensei | `#EF4444` |

### Themes

| Theme | Availability |
| --- | --- |
| Shonen Flame | Default |
| Ink Manga | Unlocks at D-Rank |
| Shadow Hunter | Unlocks at B-Rank |

### Design

Use an original Gen-Z cartoon and anime-inspired mascot, a neo-brutalist UI with 3px black borders and 4px hard shadows, and halftone accents. Build responsive mobile-first layouts with playful microcopy and accessible controls.

## Local development

Use Node.js 24 LTS and npm. Install the locked dependencies and start the development server from the repository root.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The public home and theme previews are available before Supabase setup. Chapter cards show title previews. PDF text extraction is available with the setup below.

```bash
npm run lint
npm run typecheck
npm run build
npm run start
```

Run `npm run start` after a successful production build. Stop the development server first if it is using port 3000.

## Supabase guest profiles

1. Create or select a Supabase project. In the project dashboard, enable **Anonymous Sign-Ins** under **Authentication → Sign In / Providers**.
2. Open **SQL Editor → New query** in that project. Paste the entire [initial profiles migration](supabase/migrations/202612250001_initial_profiles.sql) and click **Run**. The migration expects a project that does not already have ScrollSensei's profiles table.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the local, ignored `.env` using your project URL and the `sb_publishable_…` key from the dashboard. Restart Next.js after changing environment variables. Guest profiles use the publishable key with Row Level Security.
4. Open the home page or **Profile**, choose **Start as a guest**, and submit a nickname. New profiles begin at E-Rank with zero Elo. The profile page saves nickname and language preferences. English, Hindi, and Hinglish are available for future lessons.

Keep the browser's cookies and site data to return to the same guest account. Clearing site data, changing browsers or devices, or permanently losing the session can make that profile inaccessible. Account linking and guest account recovery are outside Step 1C.

The Themes dialog saves unlocked selections to the guest profile after onboarding. Shonen Flame is the default and the sole unlocked theme at E-Rank. Demo Mode previews all three themes until you exit, navigate away, or reload. The profile's saved theme and progression are unaffected by previews.

Supabase documentation covers [anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous), [server-side authentication](https://supabase.com/docs/guides/auth/server-side), and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

### Verify guest profiles after applying the migration

1. In Supabase SQL Editor, paste and run the full [profile permissions test](supabase/tests/initial_profiles_permissions.sql). Check the messages for `ScrollSensei profile permission checks passed`. The tests create two temporary auth users, switch into the API roles, and roll back the fixtures. They verify row isolation, retries, zero defaults, column permissions, and theme constraints.
2. In a browser, start a guest profile and check that it begins with zero Elo, zero streak and zero shields. Reload, edit the nickname and language, then reload again and check the saved values. Open onboarding in two tabs of the same browser and verify that a retry keeps the original profile.
3. In a separate browser profile or private browser session, create a second guest. Compare the two anonymous user IDs in **Authentication → Users** and the corresponding rows in **Table Editor → profiles**.
4. On an E-Rank account, preview Ink Manga and Shadow Hunter in Demo Mode. Check that **Saved theme** stays Shonen Flame on **Profile** and after a reload.

## PDF text extraction

Apply the [document jobs migration](supabase/migrations/202612250002_document_jobs.sql) after the profiles migration. Set `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the server environment and restart Next.js. The existing Supabase URL and publishable key still handle player sign-in. Keep the service-role key in `.env` or your deployment's server secrets.

Create a guest profile, then upload an English or Hindi PDF from the home page. Each PDF can be up to 4 MiB and 20 pages. The app allows one active job per player, three new jobs per player and 60 across the app in a rolling 24-hour window. Each job has five minutes to finish. Reloading the home page restores the latest upload for the signed-in player. Selecting the same file and language again resumes or returns the original job when it is still reserved. Uploads go to Sarvam for processing. ScrollSensei stores the job and extracted Markdown in Supabase under the player's profile.

`GET /api/documents/{id}` returns `text` and `pages` on a completed job owned by the signed-in player. The `text` field is untrusted Markdown and the app displays it as plain text. Partial and empty results do not produce lesson input. A timed-out or unconfirmed submission keeps its reservation so retrying the same file cannot create a second provider job.

Use `npm run test:documents` for the local tests. On Node 24, `npm run check:document-ai` submits one original one-page PDF to the live Sarvam API and verifies its recovered text. It uses the Sarvam key and can incur one page of usage.

## AI learning lessons

Apply the [learning lessons migration](supabase/migrations/202612250003_learning_lessons.sql) after the document jobs migration. It uses the same Supabase server credential and Sarvam API key as PDF extraction. Run the [lesson permission checks](supabase/tests/learning_lessons_permissions.sql) in the Supabase SQL Editor after applying it. The permission checks roll back their fixtures.

Sign in with a guest profile and choose **Paste source text** or **Use extracted PDF text** in the lesson form. Use 120 to 12,000 characters of readable material with enough facts for five questions. For longer PDFs, paste a suitable excerpt. The selected passage is sent to Sarvam 105B. The app keeps the generated lesson and a source fingerprint. It displays saved lessons under the owning player's profile after a reload.

Each player can generate one lesson at a time. The limits are three new generation requests per player and 30 across the app per rolling 24 hours. Reusing the same normalized source on the same profile returns its completed lesson or current reservation. An invalid AI response can trigger one recovery call. Practice answers are checked on the server. A response reveals the correct choice and explanation after submission, and retries preserve the first choice for that question.

Run `npm run test:lessons` for local validation tests. Run `npm run check:learning-content` for a live Sarvam 105B check with an original passage. The live check reports token usage and validates the generated structure and source references.

## Official Sarvam references

- [Sarvam Agent Skills](https://github.com/sarvamai/skills)
- [Sarvam documentation](https://docs.sarvam.ai/)
- [Sarvam documentation index for agents](https://docs.sarvam.ai/llms.txt)

## License

[MIT](LICENSE)
