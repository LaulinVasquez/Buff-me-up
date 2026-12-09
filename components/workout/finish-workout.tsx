"use client";
import {useWorkoutSaving} from "./save-boundary";
import { useActionState, useState } from "react";
import { validPendingLogs, type PendingLog } from "@/lib/workouts/completion";
import type { SetSaveState } from "@/lib/workouts/sets";
export function FinishWorkout({workoutId, action}: {workoutId:string; action:(previous:SetSaveState,form:FormData)=>Promise<SetSaveState>}) {
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const setSaving=useWorkoutSaving();
  const [state, submit, pending] = useActionState(async(previous:SetSaveState,form:FormData)=>{
    try { return await action(previous,form); }
    catch(error) {
      if (typeof error === "object" && error !== null && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
      return {status:"error" as const,message:"Couldn’t reach the server. Your entries are still here. Retry to check and finish this workout."};
    } finally { setSaving(false); }
  }, {status:"idle"});
  return <div>
    {!review ? <button type="button" onClick={()=>setReview(true)} className="min-h-14 w-full rounded-xl bg-accent-400 font-black text-accent-ink">Finish workout</button> : <form action={submit} onSubmit={event=>{
      setError("");
      const fail=(message:string)=>{event.preventDefault();setError(message);};
      if (document.querySelector('[data-saving-workout="true"]')) return fail("Wait for your current save to finish, then try again.");
      if (document.querySelector('[data-unsaved-notes="true"]')) return fail("Save your gym notes before finishing, or clear those edits.");
      const logs:PendingLog[]=[];
      for (const element of document.querySelectorAll<HTMLFormElement>('form[data-unsaved-sets="true"]')) {
        if (!element.reportValidity()) return fail("Check the highlighted workout entry.");
        const data=new FormData(element);
        const base={id:String(data.get("exerciseId")),revision:Number(data.get("revision"))};
        if (data.get("type")==="cardio") logs.push({...base,type:"cardio",minutes:Number(data.get("minutes")),completed:data.get("completed")==="true"});
        else logs.push({...base,type:"strength",version:Number(data.get("version")),sets:JSON.parse(String(data.get("sets")))});
      }
      if (!validPendingLogs(logs)) return fail("Enter reps for completed sets and a duration for cardio before finishing.");
      const input=event.currentTarget.elements.namedItem("pendingLogs") as HTMLInputElement;
      input.value=JSON.stringify(logs);
      setSaving(true);
    }} className="rounded-xl border border-accent-400/30 bg-slate-50 p-4">
      <input name="workoutId" type="hidden" value={workoutId}/><input name="pendingLogs" type="hidden" defaultValue="[]"/>
      <p className="text-sm text-slate-700">Ready to finish? Pending sets and cardio will be saved. Unfinished exercises stay incomplete in History.</p>
      <button disabled={pending} className="mt-3 min-h-12 w-full rounded-xl bg-accent-400 font-bold text-accent-ink disabled:opacity-40">{pending?"Saving and finishing…":"Save and finish"}</button>
      <button type="button" disabled={pending} onClick={()=>{setReview(false);setError("");}} className="min-h-11 w-full text-sm">Keep working out</button>
    </form>}
    {error||state.message ? <p role="alert" className="mt-2 text-sm text-red-800">{error||state.message}</p> : null}
  </div>;
}
