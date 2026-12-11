import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) await (await createServerSupabase()).auth.exchangeCodeForSession(code);
  return NextResponse.redirect(new URL("/vandaag", url.origin));
}
