import { NextResponse } from "next/server";
import { resetDemo } from "@/data";
import { isDemo } from "@/lib/env";

/** Alleen in demo-modus: zet de demo-data terug (?seed=empty|demo). */
export async function POST(req: Request) {
  if (!isDemo()) return NextResponse.json({ error: "Niet beschikbaar" }, { status: 404 });
  const seed = new URL(req.url).searchParams.get("seed") === "empty" ? "empty" : "demo";
  await resetDemo(seed);
  return NextResponse.json({ ok: true, seed });
}
