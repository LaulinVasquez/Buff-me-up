import { getPlansWithDays } from "@/lib/workouts/plans";
import { deletePlanAction } from "./plan/actions";
import { ConfirmSubmitButton } from "@/components/forms/confirm-submit-button";
import { startSelectedWorkoutAction } from "./workout/actions";
import { WeeklyReview } from "@/components/progress/weekly-review";
import { getProgressReviewData } from "@/lib/progress/service";
import Link from "next/link";
import { SubmitButton } from "@/components/forms/submit-button";
import { LocalDate, LocalDateTime } from "@/components/local-date";
import { getLatestCompletedWorkout, getNextWorkoutDay } from "@/lib/workouts/sessions";
import { getWorkoutStatsData } from "@/lib/workouts/history";
import { ConsistencySummary } from "@/components/history/consistency-summary";
import { LocalGreeting } from "@/components/local-greeting";
import { CompletedTodayBanner } from "@/components/history/completed-today-banner";
import { startWorkoutAction } from "./workout/actions";

type Props = Readonly<{ searchParams: Promise<{ cancelled?: string; error?: string }> }>;

export default async function ApplicationHome({ searchParams }: Props) {
  const query = await searchParams;
  const [review, selection, latest, stats, plans] = await Promise.all([
    getProgressReviewData().catch(() => null),
    getNextWorkoutDay().catch(() => ({ plan: null, day: null, currentWorkout: null })),
    getLatestCompletedWorkout().catch(() => null),
    getWorkoutStatsData().catch(() => ({ totalWorkouts: 0, attendanceTimestamps: [] })),
    getPlansWithDays().catch(() => null),
  ]);
  const exercises = selection.day ? [...selection.day.gym_exercises].sort((a, b) => a.exercise_order - b.exercise_order) : [];
  const currentExercises = selection.currentWorkout?.gym_workout_exercises.filter(item => !item.deferred) ?? [];
  const currentComplete = currentExercises.filter((item) => item.completed).length;

  return <main className="min-h-[calc(100dvh-9rem)] py-10 pb-28 lg:pb-8">
    <LocalDate className="text-sm font-bold uppercase tracking-[0.16em] text-accent-label" />
    <LocalGreeting />
    <p className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Today&apos;s workout</p>
    <h1 className="mt-1 text-3xl font-black tracking-tight">{selection.currentWorkout?.name ?? selection.day?.name ?? "Ready when you are."}</h1>
    {query.cancelled ? <Notice>Workout cancelled. Your plan sequence was not advanced.</Notice> : null}
    {query.error ? <p className="mt-5 rounded-xl bg-red-400/10 p-4 text-sm text-red-800">We couldn&apos;t start that workout. Finish or cancel any current session, then try again. If it continues, the workout database update may be needed.</p> : null}
    <ConsistencySummary compact timestamps={stats.attendanceTimestamps} />
    {latest?.completed_at ? <CompletedTodayBanner completedAt={latest.completed_at} name={latest.name} startedAt={latest.started_at} /> : null}

    <div className="lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
    {selection.currentWorkout ? <section className="mt-8 rounded-3xl border border-accent-400/30 bg-accent-400/10 p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-accent-label">Workout in progress</p>
      <h2 className="mt-3 text-2xl font-bold">{selection.currentWorkout.name}</h2>
      <p className="mt-2 text-sm text-slate-700">Started at <LocalDateTime mode="time" value={selection.currentWorkout.started_at} /></p>
      <p className="mt-1 text-sm text-slate-700">{currentComplete} / {currentExercises.length} exercises complete</p>
      <Link className="mt-6 flex min-h-14 items-center justify-center rounded-xl bg-accent-400 font-black text-accent-ink" href={`/app/workout/${selection.currentWorkout.id}`}>Continue workout</Link>
    </section> : selection.day ? <section className="mt-8 rounded-3xl border border-slate-200 bg-slate-50/70 p-6">
      <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">{selection.plan?.name}</p><h2 className="mt-2 text-2xl font-bold">{selection.day.name}</h2></div><span className="text-right text-sm text-slate-600">{exercises.length} exercises<br />About 45–60 min</span></div>
      {exercises.length ? <ul className="mt-5 space-y-3 text-slate-700">{exercises.slice(0, 4).map((item) => <li key={item.id}>{item.name}</li>)}{exercises.length > 4 ? <li className="text-slate-500">+{exercises.length - 4} more</li> : null}</ul> : <p className="mt-5 text-sm text-slate-600">Add exercises to this day before starting.</p>}
      {exercises.length ? <form action={startWorkoutAction} className="mt-7"><SubmitButton className="min-h-14 w-full rounded-xl bg-accent-400 font-black text-accent-ink hover:bg-accent-300" pendingLabel="Starting...">Start workout</SubmitButton></form> : <Link className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-950" href={`/app/plan/${selection.plan?.id}`}>Edit plan</Link>}
    </section> : <section className="mt-8 rounded-3xl border border-dashed border-slate-300 p-6"><h2 className="font-bold">{selection.plan ? "No workout days" : "No active plan"}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{selection.plan ? "Add a workout day and exercises to get started." : "Choose a recommended plan or create your own."}</p><Link className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-accent-400 font-bold text-accent-ink" href={selection.plan ? `/app/plan/${selection.plan.id}` : "/app/plan"}>{selection.plan ? "Edit plan" : "Choose a plan"}</Link></section>}

    <aside className="mt-6 space-y-5 lg:mt-8">
    {latest && !selection.currentWorkout ? <section className="rounded-2xl border border-slate-200 p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Most recent</p><div className="mt-2 flex items-center justify-between"><span><strong className="block">{latest.name} ✓</strong><span className="text-sm text-slate-500">{latest.completed_at ? <LocalDateTime mode="date" value={latest.completed_at} /> : null}</span></span><span className="text-sm font-semibold text-success-400">Complete</span></div></section> : null}
      <section className="rounded-3xl border border-slate-200 bg-slate-50/40 p-5"><h2 className="text-lg font-bold">Your routine</h2><p className="mt-2 text-sm leading-6 text-slate-600">{selection.plan?.name ?? "Build a plan that works for you."}</p><div className="mt-4 grid gap-2"><Link className="flex min-h-12 items-center justify-between rounded-xl bg-slate-100/70 px-4 text-sm font-semibold" href="/app/plan">Manage plans <span aria-hidden="true">↗</span></Link><Link className="flex min-h-12 items-center justify-between rounded-xl bg-slate-100/70 px-4 text-sm font-semibold" href="/app/history">View progress <span aria-hidden="true">↗</span></Link></div></section>
    </aside></div>
    <section className="mt-8" aria-label="Your workout plans"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Your plans</h2><Link href="/app/plan" className="flex min-h-12 items-center rounded-xl bg-accent-400 px-4 font-bold text-accent-ink">+ Add another plan</Link></div><p className="mt-2 text-sm text-slate-600">Keep two or more plans and choose any workout day. Your default plan supplies the next workout above.</p>
    {selection.currentWorkout ? <p className="mt-3 text-sm text-amber-800">Finish or cancel your current workout before starting another. You can still add or edit plans.</p> : null}
    {plans === null ? <p role="alert" className="mt-4 text-sm text-red-800">Plans couldn’t load. Reload to try again.</p> : <div className="mt-4 grid gap-4 md:grid-cols-2">{plans.map(plan=><article key={plan.id} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/60 p-5"><h3 className="break-words text-lg font-bold">{plan.name}</h3><p className="mt-1 text-xs text-accent-label">{plan.is_active ? "Default plan" : "Saved plan"}</p>{plan.days.length ? <form action={startSelectedWorkoutAction} className="mt-4"><label className="text-sm">Workout day<select name="dayId" className="mt-2 min-h-12 w-full rounded-xl bg-white px-3">{plan.days.map(day=><option key={day.id} value={day.id}>{day.name}</option>)}</select></label><SubmitButton disabled={!!selection.currentWorkout} className="mt-3 min-h-12 w-full rounded-xl bg-accent-400 font-bold text-accent-ink disabled:opacity-40" pendingLabel="Starting…">Start this workout</SubmitButton></form> : <p className="mt-3 text-sm text-slate-600">Add a day and exercises to get started.</p>}<Link href={`/app/plan/${plan.id}`} className="mt-2 flex min-h-11 items-center text-sm text-accent-label">Edit plan & add cardio</Link><form action={deletePlanAction}><input type="hidden" name="planId" value={plan.id}/><ConfirmSubmitButton className="min-h-11 text-sm text-red-800" message={`Remove ${plan.name}? Its days and exercises will be removed. Your workout history and current session stay saved.`}>Remove plan</ConfirmSubmitButton></form></article>)}</div>}
    </section>
    {review ? <WeeklyReview {...review} timestamps={stats.attendanceTimestamps} /> : <p className="mt-6 text-sm text-slate-600">Weekly review is temporarily unavailable.</p>}
  </main>;
}

function Notice({ children }: Readonly<{ children: React.ReactNode }>) {
  return <p className="mt-5 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">{children}</p>;
}
