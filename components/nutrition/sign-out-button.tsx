"use client";

import { clearNutritionSession } from "./draft-session";

export function SignOutButton({ className, iconOnly = false }: { className: string; iconOnly?: boolean }) {
  return <button aria-label={iconOnly ? "Sign out" : undefined} title={iconOnly ? "Sign out" : undefined}
    className={className} type="submit" onClick={clearNutritionSession}>
    {iconOnly ? <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 17l5-5-5-5m5 5H3m8-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
    </svg> : "Sign out"}
  </button>;
}
