import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { gate } from "@/lib/auth-gate";

export async function middleware(req: NextRequest) {
  const demo = process.env.COCKPIT_DEMO === "1";
  let res = NextResponse.next({ request: req });
  let hasUser = false;
  if (!demo && req.nextUrl.pathname !== "/api/prospect-intake") {
    const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await sb.auth.getUser();
    hasUser = !!data.user;
  }
  const to = gate(req.nextUrl.pathname, { hasUser, demo });
  return to ? NextResponse.redirect(new URL(to, req.url)) : res;
}

export const config = { matcher: ["/((?!_next/|favicon.ico|.*\\.(?:png|svg|ico)$).*)"] };
