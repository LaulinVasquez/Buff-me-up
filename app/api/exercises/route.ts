import { NextRequest, NextResponse } from "next/server";
import { getCatalogExercise, searchCatalog } from "@/lib/exercises/provider";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const id = p.get("id");
  if (id && /^[a-z0-9_-]{1,80}$/i.test(id)) {
    const exercise = await getCatalogExercise(id, (p.get("q") ?? "").slice(0, 120));
    return NextResponse.json({ exercise });
  }
  const direction = p.get("direction") === "before" ? "before" : "after";
  const data = await searchCatalog({ query: p.get("q") ?? "", muscle: p.get("muscle") ?? undefined, equipment: p.get("equipment") ?? undefined, limit: Number(p.get("limit") ?? 20), cursor: p.get("cursor") ?? undefined, direction });
  return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } });
}
