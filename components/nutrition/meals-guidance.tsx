"use client";

import { useEffect, useRef, useState } from "react";

const steps = [
  { target: "add-food", title: "Add a food", text: "Use Add food to enter nutrition from a label, search for ingredients, or estimate a meal from a photo." },
  { target: "photo-log", title: "Log from a photo", text: "Take or choose a photo, then review the estimated calories and ingredients before logging." },
  { target: "today", title: "Log a serving", text: "In Food diary, choose a day and a saved food. Enter the serving size and tap Log this meal to update your totals." },
  { target: "meals", title: "Reuse saved foods", text: "Open Saved foods to edit a food or log it again without entering its nutrition from scratch." },
  { target: "planning", title: "Plan ahead", text: "Open Meal planning & preferences to set food preferences or build a meal plan." },
] as const;

export function MealsGuidance() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<number | null>(null);
  const [spotlight, setSpotlight] = useState<DOMRect | null>(null);
  const [showAbove, setShowAbove] = useState(false);
  const current = step === null ? null : steps[step];

  useEffect(() => {
    if (!current) return;
    const target = document.querySelector(`[data-meals-guide="${current.target}"]`);
    if (!target) return;
    const measure = () => {
      const rect = target.getBoundingClientRect();
      setSpotlight(rect);
      setShowAbove(rect.top + rect.height / 2 > window.innerHeight / 2);
    };
    target.scrollIntoView({ block: "center", behavior: "instant" });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current]);

  function open() {
    setStep(0);
    dialog.current?.showModal();
    requestAnimationFrame(() => next.current?.focus());
  }

  function reset() {
    setStep(null);
    setSpotlight(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return <>
    <button ref={trigger} type="button" onClick={open}
      className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-800 hover:bg-slate-100 sm:w-auto">
      Get guidance
    </button>
    <dialog ref={dialog} aria-label="Meals guidance" onClose={reset}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent text-slate-900 backdrop:bg-transparent">
      {spotlight && <div aria-hidden="true" className="pointer-events-none fixed rounded-xl ring-2 ring-white"
        style={{ top: spotlight.top - 4, left: spotlight.left - 4, width: spotlight.width + 8, height: spotlight.height + 8, boxShadow: "0 0 0 200vmax rgb(15 23 42 / 75%)" }} />}
      {current && step !== null && <section
        className={`fixed left-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 overflow-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5 ${showAbove ? "top-[max(1rem,env(safe-area-inset-top))]" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"}`}
        style={{ maxHeight: "calc(50dvh - 1rem)" }}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-600">Step {step + 1} of {steps.length}</p>
          <button type="button" className="min-h-11 px-2 text-sm font-semibold" onClick={() => dialog.current?.close()}>Exit guide</button>
        </div>
        <div key={current.target} aria-live="polite" className="motion-safe:animate-[meals-guide-fade_220ms_ease-out]">
          <h2 className="text-lg font-bold">{current.title}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-700">{current.text}</p>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          {step > 0 && <button type="button" onClick={() => { setStep(step - 1); next.current?.focus(); }}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold">Back</button>}
          <button ref={next} type="button" onClick={() => step === steps.length - 1 ? dialog.current?.close() : setStep(step + 1)}
            className="min-h-11 rounded-lg bg-accent-400 px-4 text-sm font-bold text-accent-ink">
            {step === steps.length - 1 ? "Done" : "Next"}
          </button>
        </div>
      </section>}
    </dialog>
  </>;
}
