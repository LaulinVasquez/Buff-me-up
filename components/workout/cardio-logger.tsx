"use client";
import {useActionState,useState} from "react";
import {validCardioMinutes} from "@/lib/workouts/cardio";
import type {SetSaveState} from "@/lib/workouts/sets";
export function CardioLogger({workoutId,exercise,action}: {workoutId:string;exercise:{id:string;name:string;log_revision:number;logged_duration_minutes:number|null;completed:boolean};action:(previous:SetSaveState,form:FormData)=>Promise<SetSaveState>}) {
  const [minutes,setMinutes]=useState(exercise.logged_duration_minutes?.toString()??"");
  const [completed,setCompleted]=useState(exercise.completed);
  const [saved,setSaved]=useState(JSON.stringify([minutes,completed]));
  const [state,submit,pending]=useActionState(async(previous:SetSaveState,form:FormData)=>{
    const result=await action(previous,form);
    if(result.status==="success")setSaved(JSON.stringify([String(form.get("minutes")),form.get("completed")==="true"]));
    return result;
  },{status:"idle"});
  const dirty=JSON.stringify([minutes,completed])!==saved;
  return <form action={submit} onReset={event=>event.preventDefault()} data-unsaved-sets={dirty} data-saving-workout={pending} className="mt-5" aria-label={`Log cardio for ${exercise.name}`}>
    <input type="hidden" name="type" value="cardio"/><input type="hidden" name="workoutId" value={workoutId}/><input type="hidden" name="exerciseId" value={exercise.id}/><input type="hidden" name="revision" value={exercise.log_revision}/><input type="hidden" name="completed" value={String(completed)}/>
    <fieldset disabled={pending} className="space-y-3"><label className="block text-sm">Actual minutes<input name="minutes" type="number" min="0.1" max="600" step="0.1" required value={minutes} onChange={event=>setMinutes(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-3"/></label><label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={completed} onChange={event=>setCompleted(event.target.checked)} className="size-5"/>Cardio complete</label><button disabled={!dirty||!validCardioMinutes(Number(minutes))} className="min-h-12 w-full rounded-xl bg-accent-400 font-bold text-slate-950 disabled:opacity-40">{pending?"Saving…":"Save cardio"}</button></fieldset>
    {dirty?<p className="mt-2 text-xs text-amber-300">Unsaved cardio changes</p>:null}{state.message?<p role={state.status==="error"?"alert":"status"} className="mt-2 text-sm">{state.message}</p>:null}
  </form>;
}
