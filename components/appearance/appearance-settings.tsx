"use client";

import { useActionState, useEffect, useState } from "react";
import { useAppearance } from "./theme-provider";
import { ACCENT_THEMES, accentPalette, type AppearanceActionState } from "@/lib/appearance/themes";

type Props = Readonly<{ action: (previous: AppearanceActionState, form: FormData) => Promise<AppearanceActionState> }>;

export function AppearanceSettings({ action }: Props) {
  const { theme, savedTheme, previewTheme, cancelPreview } = useAppearance();
  const [state, submit, pending] = useActionState(async (previous: AppearanceActionState, form: FormData) => {
    const result = await action(previous, form);
    if (result.status === "success") cancelPreview();
    return result;
  }, { status: "idle" });
  // Discard an unsaved preview when Profile unmounts, including browser navigation.
  useEffect(() => () => cancelPreview(), [cancelPreview]);
  const dirty = theme !== savedTheme;
  const [hexInput, setHexInput] = useState<string | null>(null);
  const hex = hexInput ?? accentPalette(theme).colors[400];
  const invalidHex = !/^#[0-9a-f]{6}$/i.test(hex);
  function updateHex(value: string) {
    setHexInput(value);
    if (/^#[0-9a-f]{6}$/i.test(value)) previewTheme(value.toLowerCase() as `#${string}`);
  }

  return <section aria-labelledby="appearance-heading" className="mt-8 rounded-3xl border border-slate-200 bg-slate-50/60 p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-label">Make it yours</p><h2 className="mt-2 text-2xl font-black" id="appearance-heading">Appearance</h2></div><span className="rounded-full bg-slate-100 px-3 py-2 text-xs text-slate-600">Saved: {accentPalette(savedTheme).name}</span></div>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Choose your accent color. Preview it across the app, then save it to your account for your phone and computer.</p>
    {/* Preview inputs are controlled; use the explicit Cancel/Reset actions instead of the native action reset. */}
    <form action={submit} className="mt-5" onReset={event => event.preventDefault()}><input type="hidden" name="accentTheme" value={theme}/>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <fieldset className="min-w-0" disabled={pending}><legend className="text-sm font-bold">Accent color</legend>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          {ACCENT_THEMES.map(option => <label className={`flex min-h-24 min-w-0 cursor-pointer items-center gap-3 rounded-2xl border p-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-400 ${theme === option.id ? "border-accent-400 bg-accent-400/10" : "border-slate-300 bg-white/50 hover:border-slate-500"} ${pending ? "cursor-wait opacity-60" : ""}`} key={option.id}>
            <input checked={theme === option.id} className="sr-only" name="preset" onChange={() => {setHexInput(null); previewTheme(option.id);}} type="radio" value={option.id} />
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full text-lg font-black text-slate-950" style={{ backgroundColor: option.colors[400] }}>{theme === option.id ? "✓" : ""}</span>
            <span className="min-w-0"><strong className="block text-sm">{option.name}</strong><span className="mt-1 block text-xs leading-5 text-slate-600">{option.description}</span></span>
          </label>)}
        </div>
        <details className="mt-4 rounded-xl border border-slate-300 p-3">
          <summary className="cursor-pointer font-semibold">Custom color palette</summary>
          <div className="mt-3 flex flex-wrap gap-4">
            <label className="grid gap-2 text-sm">Color picker<input type="color" value={accentPalette(theme).colors[400]} onChange={event=>updateHex(event.target.value)} className="h-12 w-20 cursor-pointer"/></label>
            <label className="grid gap-2 text-sm">Hex color<input value={hex} onChange={event=>updateHex(event.target.value)} maxLength={7} aria-invalid={invalidHex} className="h-12 w-32 rounded-lg border border-slate-300 px-3 font-mono"/></label>
          </div>
          {invalidHex && <p role="status" className="mt-2 text-sm text-red-700">Enter six hex digits after #, such as #2563eb.</p>}
        </details>
      </fieldset>
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">Color preview</p><span className="rounded-lg bg-accent-400/10 px-3 py-2 text-xs font-bold text-accent-label">{accentPalette(theme).name}</span></div>
        <div aria-label="Sample chart: theme colors only, no workout data" className="mt-5 flex h-28 items-end gap-2 border-b border-slate-300" role="img">{[35, 60, 45, 85, 65, 100].map((height, index) => <span className={`min-w-0 flex-1 rounded-t-md ${index === 5 ? "bg-accent-300" : "bg-accent-400/75"}`} key={index} style={{ height: `${height}%` }} />)}</div>
        <p className="mt-3 text-xs leading-5 text-slate-600">Sample chart · colors only</p>
        <p className="mt-3 text-xs leading-5 text-slate-600">Your accent applies to navigation, buttons and charts. Completion, warning and error colors keep their meaning.</p>
      </div></div>
      <div aria-live="polite" className="mt-5 text-sm leading-6 text-slate-600">{dirty ? <>Previewing <strong className="text-accent-label">{accentPalette(theme).name}</strong>. Save changes to keep this color.</> : <>Your saved theme is <strong className="text-slate-800">{accentPalette(savedTheme).name}</strong>.</>}</div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button className="min-h-12 rounded-xl bg-accent-400 px-5 font-bold text-accent-ink hover:bg-accent-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-400 disabled:cursor-not-allowed disabled:opacity-40" disabled={!dirty || pending || invalidHex} type="submit">{pending ? "Saving…" : "Save changes"}</button>
        <button className="min-h-12 rounded-xl border border-slate-300 px-5 font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-accent-400 disabled:opacity-40" disabled={!dirty || pending} onClick={() => {setHexInput(null); cancelPreview();}} type="button">Cancel preview</button>
        <button className="min-h-12 rounded-xl px-3 text-sm font-semibold text-slate-600 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent-400 disabled:opacity-40 sm:ml-auto" disabled={theme === "lime" || pending} onClick={() => {setHexInput(null); previewTheme("lime");}} type="button">Reset to default</button>
      </div>
      {state.message && (state.status === "error" || !dirty) ? <p className={`mt-4 text-sm leading-6 ${state.status === "error" ? "text-red-800" : "text-success-300"}`} role={state.status === "error" ? "alert" : "status"}>{state.message}</p> : null}
    </form>
  </section>;
}
