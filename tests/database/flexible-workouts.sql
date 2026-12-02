-- Separate owners keep these regression fixtures independent of historical tests.
insert into auth.users values ('00000000-0000-0000-0000-000000000081'),('00000000-0000-0000-0000-000000000082');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000081';
insert into public.gym_workout_plans (user_id,name,is_active) values(auth.uid(),'Default strength',true) returning id as default_plan \gset
insert into public.gym_workout_days(plan_id,name,day_order) values(:'default_plan','Strength day',0) returning id as default_day \gset
insert into public.gym_workout_plans (user_id,name) values(auth.uid(),'Second mixed plan') returning id as second_plan \gset
insert into public.gym_workout_days(plan_id,name,day_order) values(:'second_plan','Run and lift',0) returning id as second_day \gset
insert into public.gym_exercises(workout_day_id,name,sets,target_reps,exercise_order) values(:'second_day','Curl',1,'8',0);
insert into public.gym_exercises(workout_day_id,name,sets,target_reps,exercise_order,exercise_type,target_duration_minutes) values(:'second_day','Running',1,'20 min',1,'cardio',20);
-- Reproduces the original inactive-plan restriction, now fixed.
select public.gym_start_workout(:'second_day') as mixed_workout \gset
select test.assert((select plan_id=:'second_plan' from public.gym_workouts where id=:'mixed_workout'),'Start from a non-default saved plan');
select test.assert((select is_active from public.gym_workout_plans where id=:'default_plan'),'Choosing a day does not replace the default');
select test.assert_raises(format('select public.gym_start_workout(%L)',:'default_day'),'Finish or cancel your current workout');
select id as strength_id from public.gym_workout_exercises where workout_id=:'mixed_workout' and exercise_type='strength' \gset
select id as cardio_id from public.gym_workout_exercises where workout_id=:'mixed_workout' and exercise_type='cardio' \gset
select test.assert((select target_duration_minutes=20 from public.gym_workout_exercises where id=:'cardio_id'),'Cardio target survives snapshot');
select test.assert_raises(format('select public.gym_save_cardio(%L,%L,0,0,true)',:'mixed_workout',:'cardio_id'),'Enter cardio minutes');
select public.gym_save_cardio(:'mixed_workout',:'cardio_id',0,5.5,false);
select test.assert_raises(format('select public.gym_save_cardio(%L,%L,0,7,true)',:'mixed_workout',:'cardio_id'),'Cardio log changed');
select test.assert_raises(format('update public.gym_workout_exercises set deferred=true where id=%L',:'cardio_id'),'Logged work cannot be deferred');
select test.assert_raises(format('update public.gym_workout_exercises set name=%L where id=%L','Squat',:'cardio_id'),'Cardio cannot be replaced');
-- Another owner cannot save or finish this workout.
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000082';
select test.assert_raises(format('select public.gym_save_cardio(%L,%L,1,8,true)',:'mixed_workout',:'cardio_id'),'Workout not found');
select test.assert_raises(format('select public.gym_finish_workout(%L,%L::jsonb)',:'mixed_workout','[]'),'Workout not found');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000081';
-- A bad cardio revision rolls back the earlier strength save and completion together.
select jsonb_build_array(jsonb_build_object('type','strength','id',:'strength_id','revision',0,'version',0,'sets','[{"set":1,"reps":8,"weight":25,"completed":true}]'::jsonb),jsonb_build_object('type','cardio','id',:'cardio_id','revision',0,'minutes',15,'completed',true))::text as stale_logs \gset
select test.assert_raises(format('select public.gym_finish_workout(%L,%L::jsonb)',:'mixed_workout',:'stale_logs'),'Cardio log changed');
select test.assert((select logged_sets='[]'::jsonb from public.gym_workout_exercises where id=:'strength_id'),'Failed finish rolls back strength save');
select test.assert((select status='in_progress' from public.gym_workouts where id=:'mixed_workout'),'Failed finish keeps workout open');
select jsonb_set(:'stale_logs'::jsonb,'{1,revision}','1')::text as valid_logs \gset
select public.gym_finish_workout(:'mixed_workout',:'valid_logs');
select completed_at as finished_at from public.gym_workouts where id=:'mixed_workout' \gset
select test.assert((select completed and logged_duration_minutes=15 from public.gym_workout_exercises where id=:'cardio_id'),'Finish saves timed cardio');
select test.assert((select completed and jsonb_array_length(logged_sets)=1 from public.gym_workout_exercises where id=:'strength_id'),'Finish saves pending strength sets');
select public.gym_finish_workout(:'mixed_workout',:'valid_logs');
select test.assert((select completed_at=:'finished_at'::timestamptz from public.gym_workouts where id=:'mixed_workout'),'Retry preserves completion timestamp');
select test.assert_raises(format('select public.gym_save_cardio(%L,%L,2,20,true)',:'mixed_workout',:'cardio_id'),'Workout is no longer in progress');
-- Removing the plan preserves finished and current snapshots, even cardio.
select public.gym_start_workout(:'second_day') as current_workout \gset
delete from public.gym_workout_plans where id=:'second_plan';
select test.assert((select plan_id is null and status='in_progress' from public.gym_workouts where id=:'current_workout'),'Remove plan preserves current session');
select test.assert((select exercise_id is null and logged_duration_minutes=15 and completed from public.gym_workout_exercises where id=:'cardio_id'),'Remove plan preserves cardio history');
select public.gym_set_workout_status(:'current_workout','cancelled');
select public.gym_start_workout(:'default_day') as switched_workout \gset
select public.gym_finish_workout(:'switched_workout','[]');
set role anon;
select test.assert_raises(format('select public.gym_finish_workout(%L,%L::jsonb)',:'mixed_workout','[]'),'permission denied');
reset role;
