# Buff Me Up

Buff Me Up is a mobile-first gym tracking SaaS with authentication, plan management, persistent workout execution, and local-timezone history and consistency statistics.

## Features

- Google sign-in and protected user data
- Account-saved accent themes with live preview, explicit save/cancel and reset in Profile → Appearance
- Multiple saved workout plans on Home, with day selection, a default plan, and confirmed removal
- Timed cardio entries and atomic save-and-finish for pending workout logs
- Simplified food diary with optional meal-planning details
- Recommended and custom workout plans
- Ordered workout days and editable exercises
- Refresh-safe workout execution, weights, and completion tracking
- “Gym is packed” session-only exercise swaps with equipment filters, review and saved swap history
- Local-timezone history, attendance, streaks, and weekly consistency
- Interactive day/month/year history graphs for completed workouts and time logged
- Installable home-screen manifest for supported phone browsers
- Searchable ExerciseDB library and editable 3–6 day smart plan generator
- Reviewed meal-photo calorie ranges with phone camera/library input, editable portions and calories, and persistent estimate labels

## Technology stack

- Next.js App Router, strict TypeScript, and Tailwind CSS
- Supabase SSR, Supabase Auth, and PostgreSQL
- Vercel-compatible deployment

## Local setup

1. Install Node.js 20.9 or newer and run npm install.
2. Copy .env.example to .env.local and add the public Supabase values.
3. Apply the migrations below in order to a development/staging Supabase project. Changes to the shared production project require explicit approval.
4. Complete Google OAuth configuration below.
5. Run npm run dev.

## Environment variables

- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
- EXERCISEDB_BASE_URL (optional; defaults to the free keyless ExerciseDB V1 API)

Never commit real credentials.

## Google OAuth setup

Buff Me Up shares Supabase with FlowDesk. Apply only the provided gym-prefixed migration and do not alter FlowDesk tables.

### Google Cloud

1. Configure Google Auth Platform branding, audience, and test users.
2. Create a Web application OAuth client and add localhost and production JavaScript origins.
3. Add https://PROJECT_REF.supabase.co/auth/v1/callback as an authorized redirect URI.
4. Copy the Client ID and Client Secret into Supabase only.

### Supabase

1. Enable Google under Authentication > Providers and enter the Google credentials.
2. Confirm its callback URL exactly matches Google Cloud.
3. Set the production Site URL under Authentication > URL Configuration.
4. Keep `http://localhost:3000/auth/callback` and `https://buff-me-up.vercel.app/auth/callback` in the redirect allow list.
5. Add `com.laurinvasquez.buffmeup://auth/callback` to the redirect allow list.
6. For Vercel previews, add a suitably scoped preview wildcard callback.

Google redirects to Supabase, which returns to the application callback for the PKCE session exchange.

### Vercel

Set both public Supabase variables for Preview and Production. ExerciseDB V1 requires no account or API key. Add each deployment callback origin to Supabase. OAuth requires manual testing because provider credentials are not stored here.

## Commands

- npm run dev - development server
- npm run typecheck - strict TypeScript checking
- npm run lint - ESLint
- npm run build - production build
- npm run test:db - isolated PostgreSQL regression tests (requires local PostgreSQL binaries)
- npm run test:appearance - theme validation, token mapping and palette contrast tests
- npm run test:swaps - exercise matching, equipment filtering, duplicate exclusion and metadata tests
- npm run test:history - history aggregation, timezone/DST, date navigation, and duration tests
- npm start - production server

See docs/ARCHITECTURE.md for project boundaries.

## Capacitor iOS prototype

The iOS target registers `com.laurinvasquez.buffmeup` as its URL scheme. Native Google sign-in opens Capacitor Browser and returns through `com.laurinvasquez.buffmeup://auth/callback`. The App listener accepts only that callback route, exchanges the PKCE code, synchronizes `gym_profiles`, and enters `/app`. Callback codes and tokens are never logged.

Run `npx cap sync ios` after native changes and build the `App` scheme in Xcode. A physical-device OAuth check is still required because provider and Supabase dashboard credentials are not in this repository.

`capacitor.config.ts` retains `server.url` to load the production Vercel site for this prototype. Capacitor intends that setting for live-reload-style workflows, so it is not the final App Store architecture. Before shipping, create a Capacitor-compatible local web bundle (or deliberately design a hosted shell), remove `server.url`, and retest routing, persistence, offline/error states, and App Store behavior.

## Supabase migrations

Apply these files in order without modifying already-applied migrations:

1. 20260814000000_create_gym_profiles.sql
2. 20260815000000_create_gym_workout_foundation.sql
3. 20260816000000_add_gym_workout_execution.sql
4. 20260817000000_add_gym_history_index.sql
5. 20260818000000_add_gym_exercise_catalog.sql
6. 20261101000000_guard_gym_workout_finalization.sql
7. 20261102000000_add_workout_substitutions.sql
8. 20261102010000_add_profile_accent_theme.sql
9. 20261102020000_add_workout_set_logging.sql
10. 20261102030000_add_session_adaptations.sql
11. 20261102040000_add_weekly_training_goal.sql
12. 20261102050000_add_personal_gyms.sql
13. 20261102060000_guard_generated_plan_validation.sql
14. 20261104000000_add_nutrition_preferences.sql
15. 20261104010000_add_meals_and_food_logs.sql
16. 20261104020000_add_personalized_meal_plans.sql
17. 20261106000000_fix_recipe_nutrient_calculation.sql
18. 20261110000000_add_meal_discovery_plans.sql
19. 20261118000000_add_meal_photo_estimates.sql

Photo estimates require migration 19 after 1–18 and server-only `OPENAI_API_KEY` plus `OPENAI_NUTRITION_PHOTO_MODEL` (image input + structured output support). The feature stays unavailable without both variables; existing food entry remains available. See [meal photo setup and report](docs/MEAL_PHOTO_ESTIMATES.md). No image storage bucket is needed.

For reported `42702` recipe calculations and missing workout `substitution_details` (`42703`), see `docs/SUPABASE_REPAIR_2026_11_06.md` for the exact forward repair, guarded SQL Editor workout recovery and read-only checks. Original pending migrations remain the CLI path.

Apply migration 6 to development/staging before running this version's completion/cancellation flows: they now use `gym_set_workout_status`. It adds functions and triggers without rewriting existing rows. Test the same migration in staging before an approved production rollout.

Apply migration 9 in staging before using individual set logging. It adds actual-set JSON records, conflict revisions and an owner-scoped save RPC; historical reps are not backfilled. See `docs/SET_LOGGING.md`.

Apply migration 10 before session adaptation controls. It retains deferred snapshots, records reviewed scope changes, and protects logged/finished work. See `docs/SESSION_ADAPTATIONS.md`.

Apply migration 11 before account weekly goals. Weekly review uses distinct local attendance days and actual saved sets. See `docs/WEEKLY_PROGRESS.md`.

Apply migration 12 before personal gym setup and exercise notes. It creates owner-isolated gym/notes tables and validated save/selection functions. See `docs/PERSONAL_GYMS.md`.

Apply migration 13 for strict generated-plan validation and atomic empty/duplicate-day rejection. Run `npm run check` for lint, build, sequential typecheck, pure tests and isolated database checks (PostgreSQL tools required). GitHub workflow runs the same checks without application credentials. See `docs/GENERATOR_QUALITY.md` and `docs/AUTONOMOUS_UPDATES_2026-11-02.md`.

All application objects use the gym_ prefix. Recommended templates remain static application data; attendance is derived from completed workouts.

Apply migration 7 to development/staging **before deploying this application version**. Progress saves now use `gym_update_workout_progress`, and swaps use `gym_swap_workout_exercise`. Existing sessions receive empty swap history/version zero; no plan or workout records are backfilled or renamed. Verify staging ownership, stale-tab and resume/history behavior in `docs/GYM_PACKED_MODE.md` before any approved production rollout.

Apply migration 8 in development/staging to enable saved appearance preferences. It adds a checked, owner-protected `accent_theme` column with Lime as the default. See `docs/APPEARANCE_THEMES.md` for preview/save behavior and staging acceptance. Production migration/deployment still require explicit approval.

## Vercel deployment

1. Import the repository into Vercel.
2. Configure the public Supabase variables for Preview and Production. ExerciseDB needs no environment variable unless overriding its base URL.
3. Set Supabase's Site URL to the production origin.
4. Allow production and intentionally supported preview /auth/callback URLs.
5. Deploy and run the manual checklist in docs/TESTING.md.

## Current limitations

Actual set logging, a page-local rest timer and limited-window progress comparisons are implemented. Durable offline synchronization and notifications remain unimplemented. An internet connection is required during workouts. Gym is packed mode currently offers the bundled catalog only; it does not fetch a larger set of remote alternatives or automatically rewrite the entire remaining session.


## Meals and nutrition

Nutrition setup is offered after sign-in and can be skipped. Profile edits the same preferences. Meals supports reusable label/gram recipes, USDA food lookup, a portion diary with historical snapshots and reviewed seven-day plans with shopping quantities. The regular planner uses reviewed saved meals and qualitative food-group prompts from the USDA/HHS 2025–2030 guidance. Nutrition totals are calculated in code/database; optional AI selects from eligible meal IDs.

Apply pending migrations 14–18 before deploying this nutrition version. For an existing SQL Editor workflow where all three are pending, `supabase/deploy/nutrition_2026_11_04.sql` contains the original migrations 14–16 in one transaction plus schema refresh; run forward repair 17 and meal-discovery migration 18 afterward. Choose individual pending files when partially applied; preserve CLI migration history if using the CLI. Detailed SQL/configuration and verification steps: `docs/NUTRITION_SUPABASE_SETUP.md`.

Optional server variables: `USDA_FDC_API_KEY` for USDA search/details; `OPENAI_API_KEY` and an explicit `OPENAI_NUTRITION_MODEL` for AI assistance. Never use a NEXT_PUBLIC_ prefix. Manual meal entry/logging and the regular planner work without external keys. AI requires versioned user consent and an explicit request. No external keys or real user-data calls were used in development tests. Live USDA/OpenAI and signed-in/device acceptance remain pending. See `docs/NUTRITION_RELEASE_REPORT_2026-11-04.md`.

Meal discovery adds five styles, 43 app-authored recipe ideas, distinct-choice and paired-day rhythms, review/edit/preparation flows and an atomic new-recipe/week save. Migration 18 is required; no new provider variable. Exact SQL, source/AI boundaries, validation and staging handoff: `docs/MEAL_DISCOVERY_VARIETY.md`.

Latest workout/meal updates and migration 20: [Simpler meals and flexible workouts](docs/SIMPLER_MEALS_FLEXIBLE_WORKOUTS.md).
