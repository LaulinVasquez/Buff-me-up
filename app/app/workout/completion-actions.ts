"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkoutClient } from "@/lib/workouts/auth";
import { validPendingLogs, workoutSaveError } from "@/lib/workouts/completion";
import type { SetSaveState } from "@/lib/workouts/sets";
export async function saveAndFinishWorkoutAction(_previous: SetSaveState, form: FormData): Promise<SetSaveState> {
  const workoutId = String(form.get("workoutId") ?? "");
  try {
    const logs: unknown = JSON.parse(String(form.get("pendingLogs")));
    if (!validPendingLogs(logs)) return {status:"error",message:"Check the reps and minutes in your unsaved entries before finishing."};
    const {supabase} = await getAuthenticatedWorkoutClient();
    const {error} = await supabase.rpc("gym_finish_workout", {target_workout_id:workoutId,pending_logs:logs});
    if (error) return {status:"error",message:workoutSaveError(error.code)};
  } catch { return {status:"error",message:workoutSaveError()}; }
  revalidatePath("/app", "layout");
  redirect(`/app/workout/${workoutId}?completed=true`);
}
