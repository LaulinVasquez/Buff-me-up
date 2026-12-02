import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Always create a disposable cluster. Never read application database credentials.
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = mkdtempSync(join(tmpdir(), "bmu-db-"));
let started = false;
let bin;

try {
  bin = execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim();
  const databaseEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("PG"))),
    PGHOST: directory,
    PGPORT: "55432",
    PGDATABASE: "postgres",
    PGUSER: userInfo().username,
    PGPASSWORD: "",
  };
  const sql = (source) => execFileSync(join(bin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-q"], {
    env: databaseEnv, input: source, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
  });
  execFileSync(join(bin, "initdb"), ["-D", join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
  execFileSync(join(bin, "pg_ctl"), ["-D", join(directory, "data"), "-l", join(directory, "postgres.log"), "-o", `-F -k ${directory} -p 55432 -h ''`, "-w", "start"], { stdio: "pipe" });
  started = true;

  const runFile = (file) => execFileSync(join(bin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-q", "-f", join(root, file)], {
    env: databaseEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  runFile("tests/database/bootstrap.sql");
  const workoutRecovery = process.env.BMU_WORKOUT_RECOVERY === "1";
  const recoveredFiles = new Set([
    "20261102000000_add_workout_substitutions.sql",
    "20261102020000_add_workout_set_logging.sql",
    "20261102030000_add_session_adaptations.sql",
  ]);
  const nutritionFiles = new Set([
    "20261104000000_add_nutrition_preferences.sql",
    "20261104010000_add_meals_and_food_logs.sql",
    "20261104020000_add_personalized_meal_plans.sql",
  ]);
  for (const file of readdirSync(join(root, "supabase/migrations")).filter(file => file.endsWith(".sql")).sort()) {
    if (workoutRecovery && recoveredFiles.has(file)) continue;
    if (process.env.BMU_NUTRITION_BUNDLE === "1" && nutritionFiles.has(file)) {
      if (file === "20261104020000_add_personalized_meal_plans.sql") runFile("supabase/deploy/nutrition_2026_11_04.sql");
      continue;
    }
    if (file === "20261106000000_fix_recipe_nutrient_calculation.sql") {
      runFile("tests/database/nutrition-recipe-before-repair.sql");
      console.log("PASS: original recipe ambiguity reproduced before forward repair");
    }
    runFile(`supabase/migrations/${file}`);
    if (workoutRecovery && file === "20260818000000_add_gym_exercise_catalog.sql") {
      let rejected = false;
      try { runFile("supabase/deploy/workout_recovery_2026_11_06.sql"); }
      catch (error) { rejected = error.stderr?.toString().includes("Workout recovery requires"); }
      if (!rejected) throw new Error("Recovery must reject a missing finalization prerequisite");
      sql("select test.assert(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='gym_workout_exercises' and column_name='substitution_details'),'Rejected recovery must not add columns');");
    }
    if (workoutRecovery && file === "20261101000000_guard_gym_workout_finalization.sql") {
      // Exercise and retain real synthetic completed snapshots from before migrations 7/9/10.
      runFile("tests/database/workouts.sql");
      sql("select test.assert_raises('select substitution_details from public.gym_workout_exercises','does not exist');");
      sql("alter table public.gym_workout_exercises add column substitution_details text;");
      let incompatibleRejected = false;
      try { runFile("supabase/deploy/workout_recovery_2026_11_06.sql"); }
      catch (error) { incompatibleRejected = error.stderr?.toString().includes("Unexpected definition"); }
      if (!incompatibleRejected) throw new Error("Recovery must reject incompatible existing columns");
      sql("select test.assert(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='gym_workout_exercises' and column_name='substitution_version'),'Incompatible schema rejection must be atomic'); alter table public.gym_workout_exercises drop column substitution_details;");
      const originals = sql("select jsonb_agg(to_jsonb(e) order by id) from public.gym_workout_exercises e;");
      runFile("supabase/deploy/workout_recovery_2026_11_06.sql");
      const restored = sql("select jsonb_agg(to_jsonb(e)-'substitution_version'-'substitution_details'-'substitution_history'-'logged_sets'-'log_revision'-'deferred' order by id) from public.gym_workout_exercises e;");
      if (originals !== restored) throw new Error("Recovery changed an existing exercise snapshot");
      console.log("PASS: missing workout column reproduced; recovery retains preexisting completed snapshots");
    }
  }
  if (!workoutRecovery) runFile("tests/database/workouts.sql");
  console.log("PASS: migrations, start/resume, finalization, snapshots, and two-user RLS");

  runFile("tests/database/substitutions.sql");
  console.log("PASS: session substitutions, preserved originals/plans, stale writes, validation and RLS");

  runFile("tests/database/adaptations.sql");
  console.log("PASS: reviewed session scope, retained work/plans, restore, stale review, finalization and RLS");

  runFile("tests/database/flexible-workouts.sql");
  console.log("PASS: multiple saved plans, cardio logging, atomic completion, retry, rollback and owner isolation");

  runFile("tests/database/sets.sql");
  console.log("PASS: actual set persistence, validation, conflicts, substitution archives, finalization and RLS");

  runFile("tests/database/goals.sql");
  console.log("PASS: weekly attendance goal persistence, validation and owner isolation");

  runFile("tests/database/appearance.sql");
  console.log("PASS: profile accent persistence/defaults, validation, callback preservation and owner isolation");

  runFile("tests/database/gyms.sql");
  console.log("PASS: gym equipment/selection, note persistence/conflicts, bounds and two-user isolation");

  runFile("tests/database/generator.sql");
  console.log("PASS: generated-plan persistence, invalid edits, atomic rollback and owner isolation");

  runFile("tests/database/nutrition-preferences.sql");
  console.log("PASS: nutrition setup/preferences, stale saves, bounds and owner isolation");

  runFile("tests/database/nutrition-meals.sql");
  console.log("PASS: usual meals, immutable nutrition snapshots, idempotent/stale logs, quotas and RLS");

  runFile("tests/database/nutrition-plans.sql");
  console.log("PASS: reviewed seven-day plans, immutable snapshots, stale/restricted choices, scoped AI consent and RLS");

  runFile("tests/database/nutrition-recovery.sql");
  console.log("PASS: preference changes preserve independent meal saves and reload retries");

  // A repeated forward repair must retain its ACLs and remain callable.
  runFile("supabase/migrations/20261106000000_fix_recipe_nutrient_calculation.sql");
  runFile("tests/database/nutrition-recipes.sql");
  runFile("supabase/verify/supabase_repair_2026_11_06.sql");
  console.log("PASS: nonempty USDA/manual recipes, portion math, unknown nutrients, retries, historical snapshots and RLS");

  runFile("supabase/verify/meal_discovery_2026_11_10.sql");
  runFile("supabase/verify/meal_photos_2026_11_18.sql");
  runFile("tests/database/nutrition-photos.sql");
  console.log("PASS: photo provenance/ranges, legacy meal compatibility, explicit review, immutable snapshots and private five-attempt quota");
  runFile("tests/database/nutrition-discovery.sql");
  console.log("PASS: atomic discovered recipes/plans, review/style/stale guards, snapshots, retries, capacity rollback and RLS");

  // Reapplication must preserve actual saved sets, replacements, deferred work and history.
  const snapshotRows = () => sql("select jsonb_build_object('workouts',(select jsonb_agg(to_jsonb(w) order by id) from public.gym_workouts w),'exercises',(select jsonb_agg(to_jsonb(e) order by id) from public.gym_workout_exercises e));");
  const beforeRecovery = snapshotRows();
  runFile("supabase/deploy/workout_recovery_2026_11_06.sql");
  runFile("supabase/deploy/workout_recovery_2026_11_06.sql");
  if (beforeRecovery !== snapshotRows()) throw new Error("Reapplying workout recovery changed stored sessions/history");
  console.log("PASS: workout recovery reapplication retains sessions, sets, substitutions and adaptations");

  // Hold finalization open while a stale tab tries to save a weight.
  const firstUser = "00000000-0000-0000-0000-000000000001";
  const asUser = `set role authenticated; set request.jwt.claim.sub = '${firstUser}';`;
  const day = "20000000-0000-0000-0000-000000000001";
  const workoutId = sql(`${asUser} select public.gym_start_workout('${day}');`).trim().split("\n").find((line) => /^\s*[0-9a-f]{8}-/.test(line))?.trim();
  if (!workoutId) throw new Error("Could not create concurrency fixture");

  const runAsync = (source) => new Promise((resolve) => {
    const child = spawn(join(bin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-q"], { env: databaseEnv });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("error", (error) => resolve({ code: -1, output: error.message }));
    child.on("close", (code) => resolve({ code, output }));
    child.stdin.end(source);
  });
  const timedUser="set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000081';";
  const timedFixture=sql(`${timedUser} insert into public.gym_workouts(user_id,name,status) values(auth.uid(),'Concurrent timed finish','in_progress') returning id;`).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  const timedExercise=sql(`${timedUser} insert into public.gym_workout_exercises(workout_id,name,exercise_order,exercise_type,target_duration_minutes) values('${timedFixture}','Bike',0,'cardio',20) returning id;`).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  if(!timedFixture||!timedExercise)throw new Error("Missing timed concurrency fixture");
  const pendingTimed=JSON.stringify([{type:"cardio",id:timedExercise,revision:0,minutes:12.5,completed:true}]);
  const timedResults=await Promise.all(Array.from({length:4},()=>runAsync(`${timedUser} select public.gym_finish_workout('${timedFixture}','${pendingTimed}');`)));
  if(timedResults.some(result=>result.code!==0))throw new Error("Concurrent save-and-finish retries failed");
  sql(`${timedUser} select test.assert((select completed and logged_duration_minutes=12.5 and log_revision=1 from public.gym_workout_exercises where id='${timedExercise}'),'Concurrent finish must save cardio exactly once');`);
  console.log("PASS: concurrent atomic cardio save-and-finish retries persist one log revision");

  const finalize = runAsync(`${asUser} begin; select public.gym_set_workout_status('${workoutId}', 'completed'); select pg_sleep(1); commit;`);
  // Wait for the finalizer's transaction to hold a row lock, rather than racing a fixed delay.
  let finalizerReady = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (sql("select exists (select 1 from pg_stat_activity where wait_event = 'PgSleep');").includes(" t\n")) {
      finalizerReady = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  if (!finalizerReady) {
    await finalize;
    throw new Error("Finalizer did not reach the concurrency barrier");
  }
  const staleSave = runAsync(`${asUser} update public.gym_workout_exercises set weight = 999 where workout_id = '${workoutId}';`);
  const [finished, stale] = await Promise.all([finalize, staleSave]);
  if (finished.code !== 0 || stale.code === 0 || !stale.output.includes("Workout is no longer in progress")) {
    throw new Error(`Concurrent finalization failed: ${JSON.stringify({ finished, stale })}`);
  }
  const retries = await Promise.all(Array.from({ length: 4 }, () => runAsync(`${asUser} select public.gym_set_workout_status('${workoutId}', 'completed');`)));
  if (retries.some((result) => result.code !== 0)) throw new Error("Concurrent completion retries failed");
  sql(`${asUser} select test.assert((select weight = 25 from public.gym_workout_exercises where workout_id = '${workoutId}'), 'Stale save changed a completed snapshot');`);
  console.log("PASS: concurrent completion retries and stale weight save");

  const starts = await Promise.all(Array.from({ length: 4 }, () => runAsync(`${asUser} select public.gym_start_workout('${day}');`)));
  const ids = starts.map((result) => result.output.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0]);
  if (starts.some((result) => result.code !== 0) || !ids[0] || new Set(ids).size !== 1) {
    throw new Error(`Concurrent starts did not resume the same workout: ${JSON.stringify(starts)}`);
  }
  sql(`${asUser} select test.assert((select count(*) = 1 from public.gym_workouts where status = 'in_progress'), 'Concurrent starts duplicated workouts');
    select test.assert((select count(*) = 1 from public.gym_workout_exercises where workout_id = '${ids[0]}'), 'Concurrent starts duplicated snapshots');`);
  console.log("PASS: concurrent starts resume one session with one snapshot");

  // All new progress/swap operations lock the same parent before touching a snapshot.
  const snapshotState = () => {
    const output = sql(`${asUser} select json_build_object('id', id, 'updatedAt', updated_at, 'version', substitution_version) from public.gym_workout_exercises where workout_id = '${ids[0]}';`);
    return JSON.parse(output.split("\n").find(line => line.trim().startsWith("{")));
  };
  const waitForBarrier = async () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (sql("select exists (select 1 from pg_stat_activity where wait_event = 'PgSleep');").includes(" t\n")) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error("Substitution transaction did not reach its concurrency barrier");
  };
  const hammer = JSON.stringify({ id: "fallback-hammer", name: "Hammer Curl", primaryMuscle: "Biceps", equipment: "Dumbbells", instructions: [] });
  const preacher = JSON.stringify({ id: "fallback-preacher", name: "Preacher Curl", primaryMuscle: "Biceps", equipment: "Machine", instructions: [] });
  const callSwap = (state, replacement) => `select public.gym_swap_workout_exercise('${ids[0]}','${state.id}',${state.version},'${state.updatedAt}','Biceps','${replacement}');`;
  const original = snapshotState();
  const swap = runAsync(`${asUser} begin; ${callSwap(original, hammer)} select pg_sleep(1); commit;`);
  await waitForBarrier();
  const oldWeight = runAsync(`${asUser} select public.gym_update_workout_progress('${ids[0]}','${original.id}',0,'{"weight":999}');`);
  const competingSwap = runAsync(`${asUser} ${callSwap(original, preacher)}`);
  const [swapped, rejectedWeight, rejectedSwap] = await Promise.all([swap, oldWeight, competingSwap]);
  if (swapped.code !== 0 || rejectedWeight.code === 0 || rejectedSwap.code === 0
    || !rejectedWeight.output.includes("Exercise changed") || !rejectedSwap.output.includes("Exercise changed")) {
    throw new Error(`Concurrent swap protection failed: ${JSON.stringify({ swapped, rejectedWeight, rejectedSwap })}`);
  }
  sql(`${asUser} select test.assert((select substitution_version = 1 and weight is null and jsonb_array_length(substitution_history) = 1 from public.gym_workout_exercises where id = '${original.id}'), 'Concurrent swap changed progress twice');`);

  const beforeSave = snapshotState();
  const save = runAsync(`${asUser} begin; select public.gym_update_workout_progress('${ids[0]}','${original.id}',1,'{"weight":42}'); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const staleReview = runAsync(`${asUser} ${callSwap(beforeSave, preacher)}`);
  const [saved, staleReviewResult] = await Promise.all([save, staleReview]);
  if (saved.code !== 0 || staleReviewResult.code === 0 || !staleReviewResult.output.includes("Exercise changed")) {
    throw new Error(`Concurrent progress save was lost: ${JSON.stringify({ saved, staleReviewResult })}`);
  }
  const beforeFinish = snapshotState();
  const finalizing = runAsync(`${asUser} begin; select public.gym_set_workout_status('${ids[0]}','completed'); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const lateSwap = runAsync(`${asUser} ${callSwap(beforeFinish, preacher)}`);
  const [finalized, lateSwapResult] = await Promise.all([finalizing, lateSwap]);
  if (finalized.code !== 0 || lateSwapResult.code === 0 || !lateSwapResult.output.includes("Workout is no longer in progress")) {
    throw new Error(`Finalization allowed a late swap: ${JSON.stringify({ finalized, lateSwapResult })}`);
  }
  sql(`${asUser} select test.assert((select name = 'Hammer Curl' and weight = 42 and substitution_version = 1 from public.gym_workout_exercises where id = '${original.id}'), 'Saved replacement progress was not preserved');`);
  console.log("PASS: swap vs stale progress/second swap, progress vs stale review, and finalization vs swap");

  const setWorkout = sql(`${asUser} select public.gym_start_workout('${day}');`).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  const setExercise = sql(`${asUser} select id from public.gym_workout_exercises where workout_id='${setWorkout}';`).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  const firstSets = JSON.stringify([{set:1,reps:10,weight:25,completed:true},{set:2,reps:null,weight:null,completed:false}]);
  const competingSets = JSON.stringify([{set:1,reps:8,weight:50,completed:true}]);
  const oldScopeReview = JSON.parse(sql(`${asUser} select jsonb_agg(jsonb_build_object('id',id,'updatedAt',updated_at)) from public.gym_workout_exercises where workout_id='${setWorkout}';`).split("\n").find(line=>line.trim().startsWith("[")));
  const setSave = runAsync(`${asUser} begin; select public.gym_save_workout_sets('${setWorkout}','${setExercise}',0,0,'${firstSets}'); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const competingSetSave = runAsync(`${asUser} select public.gym_save_workout_sets('${setWorkout}','${setExercise}',0,0,'${competingSets}');`);
  const staleScope = runAsync(`${asUser} select public.gym_adapt_workout('${setWorkout}','full',null,0,'${JSON.stringify(oldScopeReview)}',array[]::uuid[]);`);
  const setResults = await Promise.all([setSave, competingSetSave, staleScope]);
  if (setResults[2].code === 0 || !setResults[2].output.includes("Exercise changed")) throw new Error("Stale scope review discarded new sets");
  if (setResults[0].code !== 0 || setResults[1].code === 0 || !setResults[1].output.includes("Set log changed")) throw new Error("Concurrent sets overwrote one another");
  const setFinish = runAsync(`${asUser} begin; select public.gym_set_workout_status('${setWorkout}','completed'); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const lateSets = runAsync(`${asUser} select public.gym_save_workout_sets('${setWorkout}','${setExercise}',0,1,'${competingSets}');`);
  const setFinishResults = await Promise.all([setFinish, lateSets]);
  if (setFinishResults[0].code !== 0 || setFinishResults[1].code === 0 || !setFinishResults[1].output.includes("Workout is no longer in progress")) throw new Error("Late sets changed a finished session");
  sql(`${asUser} select test.assert((select logged_sets='${firstSets}'::jsonb and log_revision=1 from public.gym_workout_exercises where id='${setExercise}'), 'Concurrent sets/finalization must preserve saved records');`);
  console.log("PASS: concurrent set saves/scope reviews reject stale state; finalization preserves set records");

  const noteGym=sql(`${asUser} select id from public.gym_locations where name='Synthetic gym A edited';`).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  const firstNote=runAsync(`${asUser} begin; select public.gym_save_exercise_note('${noteGym}','concurrent-note','Concurrent note','Seat 4','First saved',null,null); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const secondNote=runAsync(`${asUser} select public.gym_save_exercise_note('${noteGym}','concurrent-note','Concurrent note','Seat 5','Stale edit',null,null);`);
  const noteResults=await Promise.all([firstNote,secondNote]);
  if(noteResults[0].code!==0||noteResults[1].code===0||!noteResults[1].output.includes("Notes changed"))throw new Error("Concurrent gym notes overwrote each other");
  sql(`${asUser} select test.assert((select machine_settings='Seat 4' and notes='First saved' from public.gym_exercise_notes where gym_id='${noteGym}' and exercise_key='concurrent-note'),'First saved gym note must survive');`);
  console.log("PASS: concurrent gym note creation rejects stale overwrites");

  // Nutrition writes use the same owner profile lock before checking reviewed rows.
  const readJson = (query) => JSON.parse(sql(`${asUser} ${query}`).split("\n").find(line => line.trim().startsWith("{")));
  const sqlJson = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'`;
  const lunchState = readJson("select to_jsonb(m) from public.gym_meals m where name='Synthetic planned lunch';");
  const duplicateToken = "92000000-0000-0000-0000-000000000001";
  const logCall = `select public.gym_log_meal('${lunchState.id}',${lunchState.revision},1,current_date,'lunch','UTC','${duplicateToken}');`;
  const logFirst = runAsync(`${asUser} begin; ${logCall} select pg_sleep(1); commit;`);
  await waitForBarrier();
  const logRetry = runAsync(`${asUser} ${logCall}`);
  const loggedResults = await Promise.all([logFirst, logRetry]);
  if (loggedResults.some(result => result.code !== 0)) throw new Error("Concurrent food-log retry failed");
  sql(`${asUser} select test.assert((select count(*)=1 from public.gym_food_logs where request_id='${duplicateToken}'),'Concurrent food-log retry must create one snapshot');`);

  const firstMealDetails = { ...lunchState.details, notes: "First nutrition write" };
  const competingMealDetails = { ...lunchState.details, notes: "Stale nutrition write" };
  const mealFirst = runAsync(`${asUser} begin; select public.gym_save_meal('${lunchState.id}',${lunchState.revision},${sqlJson(firstMealDetails)},false); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const mealSecond = runAsync(`${asUser} select public.gym_save_meal('${lunchState.id}',${lunchState.revision},${sqlJson(competingMealDetails)},false);`);
  const mealResults = await Promise.all([mealFirst, mealSecond]);
  if (mealResults[0].code !== 0 || mealResults[1].code === 0 || !mealResults[1].output.includes("Meal changed")) throw new Error("Concurrent meal save lost a reviewed update");

  const preferenceState = readJson("select to_jsonb(p) from public.gym_nutrition_preferences p where user_id=auth.uid();");
  const preferenceInput = { ...preferenceState };
  for (const field of ["user_id","revision","created_at","updated_at","onboarding_status","ai_consent_version"]) delete preferenceInput[field];
  const prefFirst = runAsync(`${asUser} begin; select public.gym_save_nutrition_preferences(${sqlJson({ ...preferenceInput, usual_foods: "First preference write" })},${preferenceState.revision},false); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const prefSecond = runAsync(`${asUser} select public.gym_save_nutrition_preferences(${sqlJson({ ...preferenceInput, usual_foods: "Stale preference write" })},${preferenceState.revision},false);`);
  const prefResults = await Promise.all([prefFirst, prefSecond]);
  if (prefResults[0].code !== 0 || prefResults[1].code === 0 || !prefResults[1].output.includes("Nutrition preferences changed")) throw new Error("Concurrent nutrition preference save lost an update");

  const breakfastState = readJson("select to_jsonb(m) from public.gym_meals m where name='Synthetic planned breakfast';");
  sql(`${asUser} select public.gym_save_meal('${breakfastState.id}',${breakfastState.revision},${sqlJson({ ...breakfastState.details, allergens: [] })},false);`);
  const planMeals = ["breakfast","lunch","dinner"].map(slot => readJson(`select to_jsonb(m) from public.gym_meals m where name='Synthetic planned ${slot}';`));
  const currentPreferences = readJson("select to_jsonb(p) from public.gym_nutrition_preferences p where user_id=auth.uid();");
  const reviewedPlan = { start_date: sql("select current_date;").match(/\d{4}-\d{2}-\d{2}/)[0], preference_revision: currentPreferences.revision, guidance_version: "dga-2025-2030-app-v1", entries: Array.from({ length: 7 }, (_, day) => planMeals.map(meal => ({ day, slot: meal.details.slot, meal_id: meal.id, meal_revision: meal.revision, portions: 1 }))).flat() };
  const planToken = "92000000-0000-0000-0000-000000000002";
  const planFirst = runAsync(`${asUser} begin; select public.gym_save_meal_plan('Concurrent reviewed week',${sqlJson(reviewedPlan)},'${planToken}'); select pg_sleep(1); commit;`);
  await waitForBarrier();
  const updatedLunch = planMeals.find(meal => meal.details.slot === "lunch");
  const laterMeal = runAsync(`${asUser} select public.gym_save_meal('${updatedLunch.id}',${updatedLunch.revision},${sqlJson({ ...updatedLunch.details, nutrients: { ...updatedLunch.nutrients, calories: 700 } })},false);`);
  const planResults = await Promise.all([planFirst, laterMeal]);
  if (planResults.some(result => result.code !== 0)) throw new Error("Plan snapshot and later meal edit did not serialize");
  sql(`${asUser} select test.assert((select snapshot->'entries'->1->'meal'->'nutrients'->>'calories'='500' from public.gym_meal_plans where request_id='${planToken}'),'Concurrent later edit must preserve the reviewed plan snapshot');`);
  const creationToken = "94000000-0000-0000-0000-000000000001";
  const creationDetails = { ...lunchState.details, name: "Concurrent usual-meal creation" };
  const creationCall = `select public.gym_save_meal_with_request(null,null,${sqlJson(creationDetails)},false,'${creationToken}');`;
  const firstCreation = runAsync(`${asUser} begin; ${creationCall} select pg_sleep(1); commit;`);
  await waitForBarrier();
  const retryCreation = runAsync(`${asUser} ${creationCall}`);
  const creationResults = await Promise.all([firstCreation, retryCreation]);
  if (creationResults.some(result => result.code !== 0)) throw new Error("Concurrent usual-meal creation retry failed");
  sql(`${asUser} select test.assert((select count(*)=1 from public.gym_meals where request_id='${creationToken}'),'Concurrent meal creation retries must return one meal');`);
  console.log("PASS: concurrent nutrition preference/meal saves, duplicate meal creation/logs and reviewed-plan snapshots");
  const discoveryPreferences=readJson("select to_jsonb(p) from public.gym_nutrition_preferences p where user_id=auth.uid();");
  const discoveryProposals=planMeals.map(meal=>({key:`suggestion:concurrent-${meal.details.slot}`,details:{...meal.details,name:`Concurrent discovered ${meal.details.slot}`,allergens:[]}}));
  const discoveryDraft={...reviewedPlan,preference_revision:discoveryPreferences.revision,entries:reviewedPlan.entries.map(e=>({...e,meal_id:`suggestion:concurrent-${e.slot}`,meal_revision:0}))};
  const discoveryOptions={style:"vegan",mode:"variety",source:"mixed",use_target:false};
  const discoveryToken="97000000-0000-0000-0000-000000000001";
  const discoveryCall=`select public.gym_save_discovery_meal_plan('Concurrent discovery week',${sqlJson(discoveryDraft)},${sqlJson(discoveryProposals)},${sqlJson(discoveryOptions)},'[]','${discoveryToken}');`;
  const firstDiscovery=runAsync(`${asUser} begin; ${discoveryCall} select pg_sleep(1); commit;`);
  await waitForBarrier();
  const secondDiscovery=runAsync(`${asUser} ${discoveryCall}`);
  const discoveryResults=await Promise.all([firstDiscovery,secondDiscovery]);
  if(discoveryResults.some(r=>r.code!==0))throw new Error(`Concurrent discovery retry failed: ${JSON.stringify(discoveryResults)}`);
  sql(`${asUser} select test.assert((select count(*)=1 from public.gym_meal_plans where request_id='${discoveryToken}'),'Concurrent discovery requests return one plan'); select test.assert((select count(*)=3 from public.gym_meals where name like 'Concurrent discovered %'),'Concurrent discovery requests create each recipe once');`);
  console.log("PASS: concurrent discovery retries atomically create one week and three recipes");
  const photoAttempts=await Promise.all(Array.from({length:8},()=>runAsync(`${asUser} select to_json(public.gym_consume_nutrition_request('photo'));`)));
  if(photoAttempts.some(r=>r.code!==0)||photoAttempts.filter(r=>/\btrue\b/.test(r.output)).length!==5)throw new Error("Concurrent photo analysis quota did not stop at five");
  sql(`${asUser} select test.assert((select used=5 from public.gym_nutrition_requests where kind='photo'),'Concurrent photo calls retain five accepted attempts');`);
  console.log("PASS: concurrent photo attempts cannot exceed the owner daily cap");



} catch (error) {
  console.error(error.stderr?.toString() || error.message);
  process.exitCode = 1;
} finally {
  if (started) execFileSync(join(bin, "pg_ctl"), ["-D", join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
  rmSync(directory, { recursive: true, force: true });
}
