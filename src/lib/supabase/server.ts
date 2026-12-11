import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createServerSupabase() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Aangeroepen vanuit een server component: middleware ververst de sessie.
        }
      },
    },
  });
}

/** Workspace van de ingelogde gebruiker; maakt er bij eerste login één aan. */
export async function getWorkspaceId(): Promise<string> {
  const sb = await createServerSupabase();
  const { data, error } = await sb.rpc("ensure_workspace");
  if (error || !data) throw new Error("Kon workspace niet laden: " + (error?.message ?? "onbekend"));
  return data as string;
}
