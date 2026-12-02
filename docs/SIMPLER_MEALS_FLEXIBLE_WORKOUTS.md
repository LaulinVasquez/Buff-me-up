# Simpler meals and flexible workouts

Meals now opens on the diary with one prominent Add food action. Manual nutrition is the short default; search and photo entry remain available. Ingredient tags, allergens, cooking time, budget, preparation notes and planning review are collapsed under optional planning details. Nothing is automatically marked reviewed. Saving food returns to the diary with it selected; logging remains an explicit action with servings and date.

Home displays all saved plans, with add, day selection/start, edit and confirmed removal. One default still supplies the automatic next workout. Starting a saved non-default plan no longer requires making it default. An unrelated unfinished session now produces an explicit finish/cancel requirement instead of silently opening the wrong workout. Removal preserves current sessions and historical snapshots.

Each plan day has Add cardio: walking, running, treadmill, cycling, stationary bike, elliptical, rowing machine, stair climber, swimming and jump rope. Set a target duration; workouts record actual minutes and completion, and History preserves both. Existing sessions are snapshots: plan edits appear when starting a new workout. Logged cardio cannot be deferred or swapped into a strength exercise.

Finish workout uses an inline review and Save and finish, avoiding native browser confirmation dialogs. Pending strength/cardio entries and completion save in one database transaction. Invalid/stale saves roll back, retries preserve the original completion timestamp, failed requests retain the on-screen inputs, and the screen is locked while saving. Save any dirty gym notes first. Cancel and remove actions also use inline confirmation.

## Database setup before testing

Apply the new forward migration `supabase/migrations/20261202000000_flexible_plans_and_cardio.sql` after the previously applied migrations 1–19, before deploying this branch. Do not rerun old migrations. This only adds gym exercise timing columns, guards and owner-scoped RPCs; it does not modify Auth or FlowDesk objects. Existing exercises default to strength. No remote migration has been applied by the agent.

For a project using the documented SQL Editor recovery path, finish its prerequisite migrations/recovery first, then apply this new file once. The production workout-completion failure could not be observed in a live account. The verified fixes cover inactive-plan rejection, silently resuming the wrong session, native confirmation dependence, and safe pending-entry finalization. A missing database function now produces a specific setup message rather than a generic failure.

## Validation

- `npm run check`: lint, SQL drift, production build, TypeScript, 94 pure tests and disposable PostgreSQL ownership/finalization/concurrency regressions.
- Recovery + nutrition bundle setup path also passes the complete database suite. Final slow-save browser verification confirms immediate edit lock and failure unlock with values retained; lint/types pass after the fix.
- New SQL coverage: non-default plans, wrong-session rejection, cardio duration/stale save/owner checks, atomic mixed-log rollback and completion, retry, historical/current snapshot preservation on plan removal, anonymous access and concurrent save-and-finish retries.
- Actual components in an isolated synthetic browser preview: short meal save returns to diary, invalid completed sets block finish, failed finish retains inputs, successful finish includes both pending strength and cardio, inline removal review, no warning/error logs; 390px meal/workout layouts have no horizontal overflow.
- Live account, remote schema/deployment and physical-phone acceptance remain user review steps.

## Try these after migration and deployment

1. Meals → Add food: enter a name and calories, save, then log a serving. Check today’s totals. Open optional details only when you want meal planning. Try search/photo entry too.
2. Home → Add another plan. Keep two plans, select a day on the second card and start it without changing the default. With a workout already open, finish or cancel it before switching.
3. Remove an unused plan through its inline confirmation. Confirm past workouts remain in History.
4. Edit a plan day → Add cardio → choose an activity and target minutes. Start a new workout, log actual minutes and mark cardio complete; verify History after finishing.
5. Enter strength sets and cardio without individually saving, then Finish workout → Save and finish. Verify both entries and one completed workout in History. Retry a failed request; avoid reloading until you have resolved or saved your pending entries.
