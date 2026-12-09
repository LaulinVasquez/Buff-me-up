import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getCatalogExercise } from "@/lib/exercises/provider";
import { getPlansWithDays } from "@/lib/workouts/plans";
import { addCatalogExercise } from "../actions";

export default async function ExercisePage({ params, searchParams }: Readonly<{ params: Promise<{ exerciseId: string }>; searchParams: Promise<{ added?: string; error?: string; name?: string }> }>) {
  const { exerciseId } = await params; const query = await searchParams; const exercise = await getCatalogExercise(exerciseId, query.name); if (!exercise) notFound();
  const plans = await getPlansWithDays().catch(() => []);
  return <main className="pb-28 pt-8 lg:pb-8"><Link className="text-sm text-slate-700" href="/app/exercises">← Exercises</Link><h1 className="mt-5 text-3xl font-black">{exercise.name}</h1><p className="mt-2 font-semibold text-accent-label">{exercise.primaryMuscle}</p><p className="mt-1 text-sm text-slate-700">Secondary: {exercise.secondaryMuscles.join(", ") || "None listed"}<br />Equipment: {exercise.equipment || "Not listed"}</p>
    {query.added ? <p className="mt-5 rounded-xl bg-success-400/10 p-4 text-success-300">Exercise added to your plan.</p> : null}{query.error ? <p className="mt-5 rounded-xl bg-red-400/10 p-4 text-red-800">Could not add this exercise.</p> : null}
    <div className="lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-8"><div className="min-w-0">
    {exercise.videoUrl ? <video className="mt-6 aspect-video w-full rounded-2xl bg-black" controls playsInline preload="metadata" src={exercise.videoUrl} /> : exercise.imageUrl ? <Image alt={`${exercise.name} demonstration`} className="mt-6 w-full max-h-80 rounded-2xl border border-slate-300 bg-white object-contain p-4" height={360} loading="lazy" src={exercise.imageUrl} unoptimized width={640} /> : <div className="mt-6 flex aspect-video items-center justify-center rounded-2xl bg-slate-50 text-slate-700">No demonstration available</div>}
    <section aria-labelledby="exercise-instructions" className="mt-5 rounded-2xl border border-slate-300 bg-white p-5 sm:p-6">
      <h2 id="exercise-instructions" className="text-xl font-bold">How to perform</h2>
      {exercise.instructions.length ? <ol className="mt-4 divide-y divide-slate-200">
        {exercise.instructions.map((step, index) => <li key={index} className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3 py-3 first:pt-0 last:pb-0">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-accent-400/10 text-sm font-bold text-accent-label">{index + 1}</span>
          <p className="pt-1 text-sm leading-relaxed text-slate-800 sm:text-base">{step}</p>
        </li>)}
      </ol> : <p className="mt-3 text-sm text-slate-700">Instructions are unavailable for this exercise.</p>}
    </section>
    </div>
    <details className="mt-8 min-w-0 lg:mt-6 rounded-2xl border border-slate-300 bg-white p-5"><summary className="cursor-pointer font-bold text-accent-label">Add to plan</summary>{plans.length ? <form action={addCatalogExercise} className="mt-5 space-y-4"><input name="exerciseId" type="hidden" value={exercise.id} /><input name="name" type="hidden" value={exercise.name} /><input name="muscleGroup" type="hidden" value={exercise.primaryMuscle} /><input name="equipment" type="hidden" value={exercise.equipment ?? ""} /><label className="block text-sm">Workout day<select className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3" name="dayId" required><option value="">Choose a day</option>{plans.map((plan) => <optgroup key={plan.id} label={plan.name}>{plan.days.map((day) => <option key={day.id} value={day.id}>{day.name}</option>)}</optgroup>)}</select></label><div className="grid grid-cols-3 gap-3"><Field name="sets" label="Sets" value="3" /><Field name="targetReps" label="Reps" value="8-12" /><Field name="defaultWeight" label="Weight" value="" /></div><button className="min-h-12 w-full rounded-xl bg-accent-400 font-bold text-accent-ink">Add exercise</button></form> : <p className="mt-4 text-slate-700">Create a workout plan before adding exercises.</p>}</details>
    </div>
  </main>;
}
function Field({ name, label, value }: Readonly<{ name: string; label: string; value: string }>) { return <label className="text-xs text-slate-700">{label}<input className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2" defaultValue={value} min="0" name={name} required={name !== "defaultWeight"} type={name === "targetReps" ? "text" : "number"} /></label>; }
