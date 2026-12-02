-- Saved plans remain independent of the default plan. Cardio uses minutes, not reps.
alter table public.gym_exercises
  add column exercise_type text not null default 'strength' check (exercise_type in ('strength','cardio')),
  add column target_duration_minutes numeric check (target_duration_minutes > 0 and target_duration_minutes <= 600),
  add constraint gym_exercises_duration_type check ((exercise_type='cardio') = (target_duration_minutes is not null));
alter table public.gym_workout_exercises
  add column exercise_type text not null default 'strength' check (exercise_type in ('strength','cardio')),
  add column target_duration_minutes numeric check (target_duration_minutes > 0 and target_duration_minutes <= 600),
  add column logged_duration_minutes numeric check (logged_duration_minutes > 0 and logged_duration_minutes <= 600),
  add constraint gym_snapshot_duration_type check ((exercise_type='cardio') = (target_duration_minutes is not null)),
  add constraint gym_snapshot_cardio_log check (
    (exercise_type='strength' and logged_duration_minutes is null) or
    (exercise_type='cardio' and logged_sets='[]'::jsonb and weight is null and (not completed or logged_duration_minutes is not null)));

create function public.gym_guard_cardio()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.exercise_type is distinct from old.exercise_type or new.target_duration_minutes is distinct from old.target_duration_minutes then raise exception 'Exercise timing is fixed for this session'; end if;
  if old.exercise_type='cardio' and new.substitution_version is distinct from old.substitution_version then raise exception 'Cardio cannot be replaced with a strength exercise'; end if;
  if new.deferred and new.logged_duration_minutes is not null then raise exception 'Logged work cannot be deferred'; end if;
  if new.logged_duration_minutes is distinct from old.logged_duration_minutes or (new.exercise_type='cardio' and new.completed is distinct from old.completed) then new.log_revision := old.log_revision+1; end if;
  return new;
end;
$$;
-- Runs after the existing set revision guard and substitution guard.
create trigger gym_workout_exercises_zzz_cardio before update on public.gym_workout_exercises for each row execute function public.gym_guard_cardio();
revoke all on function public.gym_guard_cardio() from public;

create function public.gym_save_cardio(target_workout_id uuid, target_exercise_id uuid, expected_revision integer, minutes numeric, is_complete boolean)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare parent_status text; snapshot public.gym_workout_exercises;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if minutes is null or minutes <= 0 or minutes > 600 or is_complete is null then raise exception 'Enter cardio minutes between 0 and 600'; end if;
  select status into parent_status from public.gym_workouts where id=target_workout_id and user_id=auth.uid() for update;
  if parent_status is null then raise exception 'Workout not found'; end if;
  if parent_status <> 'in_progress' then raise exception 'Workout is no longer in progress'; end if;
  select * into snapshot from public.gym_workout_exercises where id=target_exercise_id and workout_id=target_workout_id for update;
  if snapshot.id is null or snapshot.exercise_type <> 'cardio' then raise exception 'Cardio exercise not found'; end if;
  if expected_revision is distinct from snapshot.log_revision then raise exception 'Cardio log changed; refresh before saving'; end if;
  update public.gym_workout_exercises set logged_duration_minutes=minutes, completed=is_complete where id=target_exercise_id;
  return target_exercise_id;
end;
$$;
revoke all on function public.gym_save_cardio(uuid,uuid,integer,numeric,boolean) from public;
grant execute on function public.gym_save_cardio(uuid,uuid,integer,numeric,boolean) to authenticated;

create or replace function public.gym_start_workout(target_day_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_workout_id uuid;
  selected_plan_id uuid;
  selected_day_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select p.id, d.name into selected_plan_id, selected_day_name
  from public.gym_workout_days d
  join public.gym_workout_plans p on p.id = d.plan_id
  where d.id = target_day_id
    and p.user_id = auth.uid()
;

  if selected_plan_id is null then
    raise exception 'Workout day not found';
  end if;

  select id into current_workout_id
  from public.gym_workouts
  where user_id = auth.uid() and status = 'in_progress'
  order by started_at desc
  limit 1;

  if current_workout_id is not null then
    if not exists (select 1 from public.gym_workouts where id=current_workout_id and workout_day_id=target_day_id) then raise exception 'Finish or cancel your current workout first'; end if;
    return current_workout_id;
  end if;

  insert into public.gym_workouts (
    user_id, workout_day_id, plan_id, name, status, started_at
  ) values (
    auth.uid(), target_day_id, selected_plan_id, selected_day_name,
    'in_progress', now()
  )
  returning id into current_workout_id;

  insert into public.gym_workout_exercises (
    workout_id, exercise_id, name, target_sets, target_reps,
    weight, completed, exercise_order, exercise_type, target_duration_minutes
  )
  select
    current_workout_id, e.id, e.name, e.sets, e.target_reps,
    case when e.exercise_type='cardio' then null else e.default_weight end, false, e.exercise_order, e.exercise_type, e.target_duration_minutes
  from public.gym_exercises e
  where e.workout_day_id = target_day_id
  order by e.exercise_order;

  return current_workout_id;
exception
  when unique_violation then
    select id into current_workout_id
    from public.gym_workouts
    where user_id = auth.uid() and status = 'in_progress'
    order by started_at desc
    limit 1;
    if current_workout_id is null then raise; end if;
    if not exists (select 1 from public.gym_workouts where id=current_workout_id and workout_day_id=target_day_id) then raise exception 'Finish or cancel your current workout first'; end if;
    return current_workout_id;
end;
$$;

revoke all on function public.gym_start_workout(uuid) from public;
grant execute on function public.gym_start_workout(uuid) to authenticated;

-- Save pending exercise edits and finish in one transaction. Any stale/invalid edit rolls it all back.
create function public.gym_finish_workout(target_workout_id uuid, pending_logs jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare session public.gym_workouts; item jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into session from public.gym_workouts where id=target_workout_id and user_id=auth.uid() for update;
  if session.id is null then raise exception 'Workout not found'; end if;
  -- A retry after a lost response must not resave stale logs or move completion time.
  if session.status='completed' then return session.id; end if;
  if session.status <> 'in_progress' then raise exception 'Workout is already finalized'; end if;
  if jsonb_typeof(pending_logs) is distinct from 'array' or jsonb_array_length(pending_logs)>200 then raise exception 'Invalid pending logs'; end if;
  for item in select value from jsonb_array_elements(pending_logs) loop
    if item->>'type'='cardio' then
      perform public.gym_save_cardio(target_workout_id,(item->>'id')::uuid,(item->>'revision')::integer,(item->>'minutes')::numeric,(item->>'completed')::boolean);
    elsif item->>'type'='strength' then
      perform public.gym_save_workout_sets(target_workout_id,(item->>'id')::uuid,(item->>'version')::integer,(item->>'revision')::integer,item->'sets');
    else raise exception 'Invalid exercise type'; end if;
  end loop;
  return public.gym_set_workout_status(target_workout_id,'completed');
end;
$$;
revoke all on function public.gym_finish_workout(uuid,jsonb) from public;
grant execute on function public.gym_finish_workout(uuid,jsonb) to authenticated;
