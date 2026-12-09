import Link from "next/link";
import { notFound } from "next/navigation";
import { SetSummary } from "@/components/workout/set-summary";
import { LocalDateTime } from "@/components/local-date";
import { SubstitutionHistory } from "@/components/workout/substitution-history";
import { getWorkoutDetail } from "@/lib/workouts/history";

type Props = Readonly<{ params: Promise<{ workoutId: string }> }>;

export default async function WorkoutHistoryDetail({ params }: Props) {
  const { workoutId } = await params;
  const workout = await getWorkoutDetail(workoutId).catch(() => null);
  if (!workout || !workout.completed_at) notFound();
  const exercises = [...workout.gym_workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order);
  const completedCount = exercises.filter((item) => item.completed && !item.deferred).length;
  const minutes = Math.max(1, Math.round((new Date(workout.completed_at).getTime() - new Date(workout.started_at).getTime()) / 60000));

  return <main className="pb-28 pt-8 lg:pb-8">
    <Link className="inline-flex min-h-11 items-center text-sm text-slate-700" href="/app/history">← History</Link>
    <p className="mt-5 text-sm font-bold uppercase tracking-wider text-accent-label">Completed workout</p>
    <h1 className="mt-2 text-3xl font-black">{workout.name}</h1>
    <p className="mt-3 text-slate-700"><LocalDateTime mode="date" value={workout.completed_at} /></p>
    <p className="mt-1 text-sm text-slate-700"><LocalDateTime mode="time" value={workout.started_at} /> – <LocalDateTime mode="time" value={workout.completed_at} /> · {minutes} minutes</p>

    {workout.session_mode !== "full" ? <p className="mt-4 rounded-xl bg-accent-400/10 p-3 text-sm text-accent-label">{workout.session_mode === "short" ? `${workout.mode_minutes}-minute session` : "Comeback session"} · {exercises.filter(item=>item.deferred).length} exercises set aside. Your saved routine is unchanged.</p> : null}
    <section className="mt-7 grid max-w-xl grid-cols-2 gap-3"><Stat label="Exercises" value={String(exercises.filter(item=>!item.deferred).length)} /><Stat label="Completed" value={`${completedCount} / ${exercises.filter(item=>!item.deferred).length}`} /></section>
    <section className="mt-9 grid items-start gap-4 md:grid-cols-2"><h2 className="text-xl font-bold md:col-span-2">Exercise snapshots</h2>
      {exercises.map((exercise) => <article className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-5" key={exercise.id}>
        <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold">{exercise.completed ? "✓ " : ""}{exercise.name}</h3><p className="mt-1 text-sm text-slate-700">{exercise.exercise_type === "cardio" ? "Cardio" : `${exercise.target_sets ?? "—"} sets × ${exercise.target_reps ?? "—"}`}</p></div><strong className="shrink-0 text-accent-label">{exercise.exercise_type === "cardio" ? (exercise.completed ? "Complete" : "Incomplete") : exercise.weight !== null ? `${exercise.weight} lb` : "No weight"}</strong></div>
        {exercise.deferred ? <p className="mt-3 text-sm text-amber-800">Set aside for this session · not completed</p> : null}
        {exercise.exercise_type === "cardio" ? <p className="mt-3 text-sm">{exercise.logged_duration_minutes === null ? "Duration not recorded" : `${exercise.logged_duration_minutes} min recorded`} · {exercise.target_duration_minutes} min planned</p> : <SetSummary value={exercise.logged_sets} />}
        <SubstitutionHistory history={exercise.substitution_history} />
      </article>)}
    </section>
  </main>;
}

function Stat({ label, value }: Readonly<{ label: string; value: string }>) { return <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-700">{label}</p><p className="mt-2 text-xl font-black">{value}</p></div>; }
