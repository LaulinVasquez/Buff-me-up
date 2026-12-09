"use client";
import {createContext,useContext,useState,type ReactNode} from "react";
const SaveContext=createContext<(saving:boolean)=>void>(()=>{});
export const useWorkoutSaving=()=>useContext(SaveContext);
// Freeze the screen while finalization saves the captured entries; no late edits can be lost.
export function WorkoutSaveBoundary({children}:{children:ReactNode}) {
  const [saving,setSaving]=useState(false);
  return <SaveContext.Provider value={setSaving}><div inert={saving} aria-busy={saving}>{children}</div>{saving?<p role="status" className="fixed inset-x-4 bottom-24 z-50 rounded-xl bg-slate-100 p-4 text-center font-semibold">Saving and finishing your workout…</p>:null}</SaveContext.Provider>;
}
