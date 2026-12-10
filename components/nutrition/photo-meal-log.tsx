"use client";

import { useActionState, useRef, useState } from "react";
import { MealPhotoEstimator } from "./meal-photo-estimator";
import { displayTag, nutritionInputClass, type MealAction } from "./meal-editor";
import { useNutritionDraft } from "./draft-session";
import { object, shortString, validRetryToken, type RetryToken } from "@/lib/nutrition/drafts";
import { mealFromPhotoEstimate, validPhotoAnalysis, type PhotoAnalysis } from "@/lib/nutrition/photo-estimates";
import { EMPTY_NUTRIENTS, SLOTS, type FoodLog, type MealActionState, type SavedMeal } from "@/lib/nutrition/types";

const scope = "diary/photo-log";
type Estimate = Extract<PhotoAnalysis, {kind: "estimated"}>;
type Review = {
  estimate: Estimate | null;
  calories: string;
  ingredients: string;
  slot: typeof SLOTS[number];
  date: string;
  request: RetryToken;
};
const initial: Review = { estimate: null, calories: "", ingredients: "", slot: "lunch", date: "", request: null };
function validReview(value: unknown): value is Review {
  return object(value) && (value.estimate === null || (validPhotoAnalysis(value.estimate) && value.estimate.kind === "estimated"))
    && shortString(value.calories, 20) && shortString(value.ingredients, 2500)
    && SLOTS.some(slot => slot === value.slot) && shortString(value.date, 10) && validRetryToken(value.request);
}

export function PhotoMealLog({ day, ready, saveAction, logAction, onLogged }: {
  day: string; ready: boolean; saveAction: MealAction; logAction: MealAction;
  onLogged: (meal: SavedMeal, log: FoodLog) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [captureInstead, setCaptureInstead] = useState(false);
  const [review, setReview, clearReview, meta] = useNutritionDraft(scope, initial, validReview);
  const [state, submit, pending] = useActionState(async (): Promise<MealActionState> => {
    const estimate = review.estimate;
    const calories = review.calories.trim() === "" ? null : Number(review.calories);
    if (!estimate || (calories !== null && (!Number.isFinite(calories) || calories < 0 || calories > 10000))) {
      return { status: "error", message: "Enter calories between 0 and 10,000, or leave the field blank." };
    }
    const meal = mealFromPhotoEstimate({
      name: estimate.name, slot: review.slot, mode: "label", recipe_servings: 1, ingredients: [],
      nutrients: EMPTY_NUTRIENTS, ingredient_notes: "", food_groups: [], diet_tags: [],
      allergens: [], reviewed: false, cooking_minutes: 0, budget: "moderate", notes: "",
    }, estimate);
    meal.nutrients = { ...meal.nutrients, calories };
    meal.ingredient_notes = review.ingredients.trim();

    const fingerprint = JSON.stringify([meal, review.date]);
    const request = review.request?.fingerprint === fingerprint
      ? review.request : { fingerprint, id: crypto.randomUUID() };
    setReview(value => ({ ...value, request }));

    try {
      const save = new FormData();
      save.set("meal", JSON.stringify(meal));
      save.set("requestToken", request.id);
      const saved = await saveAction({ status: "idle" }, save);
      if (saved.status !== "success" || !saved.meal) return saved;

      const log = new FormData();
      log.set("mealId", saved.meal.id);
      log.set("revision", String(saved.meal.revision));
      log.set("slot", review.slot);
      log.set("date", review.date);
      log.set("portions", "1");
      log.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
      log.set("requestToken", request.id);
      const result = await logAction({ status: "idle" }, log);
      if (result.status !== "success" || !result.log) {
        return { status: "error", message: "The food was saved, but logging was not confirmed. Retry with the same details to avoid a duplicate." };
      }
      onLogged(saved.meal, result.log);
      clearReview();
      dialog.current?.close();
      return result;
    } catch {
      return { status: "error", message: "The log could not be confirmed. Retry with the same details to avoid a duplicate." };
    }
  }, { status: "idle" });

  const estimate = captureInstead ? null : review.estimate;
  return <>
    <button data-meals-guide="photo-log" type="button" disabled={!ready || !meta.ready || !day} onClick={() => {
      setCaptureInstead(false);
      setOpen(true);
      dialog.current?.showModal();
    }} className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-900 disabled:opacity-50">
      Log from photo
    </button>
    <dialog ref={dialog} aria-labelledby="photo-log-title" onClose={() => setOpen(false)}
      onCancel={event => { if (pending) event.preventDefault(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-3xl border border-slate-300 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="photo-log-title" className="text-xl font-bold">{estimate ? "Review your meal" : "Log from photo"}</h2>
        <button type="button" disabled={pending} className="min-h-11 px-2 text-sm font-semibold"
          onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {open && (estimate ? <form action={submit} className="mt-3 space-y-4">
        <div className="rounded-xl bg-slate-100 p-4">
          <p className="font-bold">{estimate.name}</p>
          <p className="mt-1 text-sm text-slate-700">Photo estimate: {estimate.photo_estimate.calories_low}–{estimate.photo_estimate.calories_high} kcal.</p>
        </div>
        <fieldset disabled={pending} className="space-y-4">
          <label className="block text-sm font-semibold">Calories to log
            <input className={nutritionInputClass} type="number" min="0" max="10000" step="any" value={review.calories}
              onChange={event => setReview(value => ({ ...value, calories: event.target.value }))} />
          </label>
          <label className="block text-sm font-semibold">Ingredients
            <textarea className={`${nutritionInputClass} min-h-24 py-3`} maxLength={2500} value={review.ingredients}
              onChange={event => setReview(value => ({ ...value, ingredients: event.target.value }))} />
          </label>
          <p className="text-sm text-slate-700">Editing ingredients does not recalculate calories. Adjust the total above if needed.</p>
          <label className="block text-sm font-semibold">Meal type
            <select className={nutritionInputClass} value={review.slot}
              onChange={event => setReview(value => ({ ...value, slot: event.target.value as Review["slot"] }))}>
              {SLOTS.map(slot => <option key={slot} value={slot}>{displayTag(slot)}</option>)}
            </select>
          </label>
          <p className="text-sm text-slate-700">This logs the reviewed meal for {review.date} and saves it to your saved foods.</p>
          <button type="submit" className="min-h-12 w-full rounded-xl bg-accent-400 px-4 font-bold text-accent-ink">
            {pending ? "Logging…" : "Confirm and log meal"}
          </button>
          <button type="button" className="min-h-11 text-sm font-semibold underline"
            onClick={() => setCaptureInstead(true)}>Choose another photo</button>
        </fieldset>
        {state.status === "error" && <p role="alert" className="text-sm text-red-800">{state.message}</p>}
      </form> : <div className="mt-3">
        <MealPhotoEstimator scope={scope} reviewMode onClose={() => review.estimate ? setCaptureInstead(false) : dialog.current?.close()}
          onUse={(estimate, calories) => {
            setReview({ estimate, calories: String(calories ?? ""), ingredients: estimate.foods.join("\n"),
              slot: "lunch", date: day, request: null });
            setCaptureInstead(false);
            dialog.current?.scrollTo({ top: 0 });
          }} />
      </div>)}
    </dialog>
  </>;
}
