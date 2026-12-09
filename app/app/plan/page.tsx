import Link from "next/link";
import { recommendedPlans } from "@/data/recommended-plans";
import { getPlans } from "@/lib/workouts/plans";
import { SubmitButton } from "@/components/forms/submit-button";
import { adoptRecommendedPlan, createCustomPlan } from "./actions";

type Props = Readonly<{ searchParams: Promise<{ deleted?: string; error?: string }> }>;

export default async function PlanPage({ searchParams }: Props) {
  const params = await searchParams;
  const plans = await getPlans().catch(() => []);
  const activePlan = plans.find((plan) => plan.isActive);
  const inactivePlans = plans.filter((plan) => !plan.isActive);

  return <main className="pb-28 pt-10 lg:pb-8">
    <p className="text-sm font-bold uppercase tracking-[0.2em] text-accent-label">Plan</p>
    <h1 className="mt-3 text-3xl font-black tracking-tight">Build your routine.</h1>
    <p className="mt-3 leading-7 text-slate-600">Use a proven template or create a plan that is entirely yours.</p>
    <Link className="mt-6 flex max-w-xl min-h-14 items-center justify-between rounded-2xl bg-accent-400 px-5 font-bold text-accent-ink" href="/app/plan/generate"><span>Generate a smart plan</span><span>→</span></Link>
    {params.deleted ? <Notice tone="success">Plan deleted.</Notice> : null}
    {params.error ? <Notice tone="error">That change could not be saved. Please try again.</Notice> : null}

    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6"><div className="min-w-0">
    <section className="mt-10">
      <h2 className="text-xl font-bold">Default plan</h2>
      <div className="mt-4 space-y-3">
        {activePlan ? <PlanLink plan={activePlan} /> : <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-slate-600">No default plan. Open one of your plans below to activate it.</p>}
      </div>
    </section>

    {inactivePlans.length ? <section className="mt-8"><h2 className="text-lg font-bold">Other plans</h2><p className="mt-1 text-sm text-slate-500">Custom and adopted plans that are not currently active.</p><div className="mt-4 space-y-3">{inactivePlans.map((plan) => <PlanLink key={plan.id} plan={plan} />)}</div></section> : null}

    </div>
    <details className="mt-10 rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
      <summary className="min-h-10 cursor-pointer font-bold">+ Create custom plan</summary>
      <form action={createCustomPlan} className="mt-5 space-y-4">
        <Field label="Plan name" name="name" placeholder="My 5-Day Split" required />
        <Field label="Description" name="description" placeholder="Optional goal or focus" />
        <SubmitButton className="min-h-12 w-full rounded-xl bg-accent-400 font-bold text-accent-ink disabled:opacity-60">Create plan</SubmitButton>
      </form>
    </details></div>

    <section className="mt-12 space-y-5">
      <div><h2 className="text-xl font-bold">Recommended plans</h2><p className="mt-1 text-sm text-slate-600">Preview every workout and exercise before choosing.</p></div>
      <div className="grid items-start gap-5 md:grid-cols-2 2xl:grid-cols-3">{recommendedPlans.map((plan) => <article className="min-w-0 rounded-3xl border border-slate-200 bg-slate-50/70 p-5" key={plan.id}>
        <div className="flex items-start justify-between gap-4">
          <div><h3 className="text-lg font-bold">{plan.name}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{plan.description}</p></div>
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs">{plan.days.length} days</span>
        </div>
        <details className="mt-5">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent-label">Preview workouts</summary>
          <div className="space-y-4 pt-3">
            {plan.days.map((day) => <div className="rounded-xl bg-white/60 p-4" key={day.name}>
              <h4 className="font-bold">{day.name}</h4>
              <div className="mt-3 space-y-2">{day.exercises.map((exercise) => <details className="group" key={exercise.name}>
                <summary className="flex min-h-10 cursor-pointer items-center justify-between text-sm"><span>{exercise.name}</span><span className="text-slate-500">{exercise.sets} × {exercise.targetReps}</span></summary>
                <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <p className="font-semibold text-accent-label">{exercise.muscleGroup} · {exercise.equipment}</p>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700">{exercise.instructions.map((step) => <li key={step}>{step}</li>)}</ol>
                  <p className="mt-3 text-xs text-slate-500">General guidance only; use qualified coaching when needed.</p>
                </div>
              </details>)}</div>
            </div>)}
          </div>
        </details>
        <form action={adoptRecommendedPlan} className="mt-5">
          <input name="recommendationId" type="hidden" value={plan.id} />
          <SubmitButton className="min-h-12 w-full rounded-xl bg-accent-400 px-5 font-bold text-accent-ink hover:bg-accent-300 disabled:opacity-60" pendingLabel="Creating plan...">Use this plan</SubmitButton>
        </form>
      </article>)}</div>
    </section>
  </main>;
}

function Field({ label, ...props }: Readonly<{ label: string; name: string; placeholder?: string; required?: boolean }>) {
  return <label className="block text-sm font-semibold">{label}<input className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 font-normal outline-none focus:border-accent-400" {...props} /></label>;
}
function Notice({ children, tone }: Readonly<{ children: React.ReactNode; tone: "success" | "error" }>) {
  return <p className={`mt-5 rounded-xl p-4 text-sm ${tone === "success" ? "bg-success-400/10 text-success-300" : "bg-red-400/10 text-red-800"}`}>{children}</p>;
}
function PlanLink({ plan }: Readonly<{ plan: Awaited<ReturnType<typeof getPlans>>[number] }>) {
  return <Link className={`flex min-h-16 items-center justify-between rounded-2xl border p-4 hover:border-slate-600 ${plan.isActive ? "border-accent-400/30 bg-accent-400/10" : "border-slate-200 bg-slate-50/70"}`} href={`/app/plan/${plan.id}`}><span><strong className="block">{plan.name}</strong><span className="text-sm capitalize text-slate-500">{plan.source} plan</span></span><span className={`rounded-full px-3 py-1 text-xs font-bold ${plan.isActive ? "bg-accent-400 text-accent-ink" : "bg-slate-100 text-slate-600"}`}>{plan.isActive ? "Default" : "Manage"}</span></Link>;
}
