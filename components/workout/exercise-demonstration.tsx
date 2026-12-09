"use client";

import Image from "next/image";
import { useState } from "react";
import type { CatalogExercise, CatalogPage } from "@/types/catalog";

function exerciseName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function ExerciseDemonstration({ name, catalogId }: { name: string; catalogId?: string | null }) {
  const [result, setResult] = useState<string | null>();
  const [loading, setLoading] = useState(false);

  async function load() {
    if (loading || result !== undefined) return;
    setLoading(true);
    try {
      const query = new URLSearchParams({ q: name, limit: "20" });
      let exact: CatalogExercise | undefined;
      if (catalogId && /^[a-z0-9_-]{1,80}$/i.test(catalogId)) {
        const detail = await fetch(`/api/exercises?${query}&id=${encodeURIComponent(catalogId)}`);
        if (detail.ok) {
          const { exercise } = await detail.json() as { exercise: CatalogExercise | null };
          exact = exercise ?? undefined;
        }
      }
      if (!exact?.imageUrl) {
        const response = await fetch(`/api/exercises?${query}`);
        if (!response.ok) throw new Error("Exercise lookup failed");
        const { exercises } = await response.json() as CatalogPage;
        exact = exercises.find(item => item.id === catalogId && item.imageUrl)
          ?? exercises.find(item => exerciseName(item.name) === exerciseName(name) && item.imageUrl);
      }
      const url = exact?.imageUrl ? new URL(exact.imageUrl) : null;
      setResult(url?.protocol === "https:" ? url.href : null);
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return <details className="mt-3 rounded-xl border border-slate-300 bg-slate-50 px-3"
    onToggle={event => { if (event.currentTarget.open) void load(); }}>
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-accent-label">Show exercise demo</summary>
    {loading ? <p role="status" className="pb-3 text-sm text-slate-700">Loading demonstration…</p>
      : result ? <Image src={result} alt={`ExerciseDB demonstration of ${name}`} unoptimized
          width={360} height={360} className="mx-auto mb-3 h-auto max-h-72 w-full object-contain"
          referrerPolicy="no-referrer" onError={() => setResult(null)} />
      : result === null ? <p className="pb-3 text-sm text-slate-700">No matching demonstration is available.</p> : null}
  </details>;
}
