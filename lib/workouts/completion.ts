import { validateSets, type LoggedSet } from "./sets";
import { validCardioMinutes } from "./cardio";
export type PendingLog = { type:"strength"; id:string; version:number; revision:number; sets:LoggedSet[] } | { type:"cardio"; id:string; revision:number; minutes:number; completed:boolean };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validPendingLogs(value: unknown): value is PendingLog[] {
  if (!Array.isArray(value) || value.length > 200) return false;
  const ids = new Set<string>();
  return value.every(item=>{
    if (!item || !uuid.test(item.id) || ids.has(item.id) || !Number.isSafeInteger(item.revision) || item.revision < 0) return false;
    ids.add(item.id);
    return item.type === "strength" ? Number.isSafeInteger(item.version) && item.version >= 0 && validateSets(item.sets) : item.type === "cardio" && typeof item.minutes === "number" && validCardioMinutes(item.minutes) && typeof item.completed === "boolean";
  });
}
export function workoutSaveError(code?: string): string {
  if (code === "PGRST202" || code === "42883" || code === "42703") return "The workout database update is missing. Ask the app administrator to apply migration 20261202000000. Your entries are still here.";
  return "Couldn’t save and finish. Your entries are still here. Check your connection and retry. If this workout changed in another tab, reload and review it first.";
}
