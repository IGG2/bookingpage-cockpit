export const hasOwnAuth = (path: string) =>
  path === "/api/prospect-intake" || path === "/api/whatsapp/run" || path === "/api/whatsapp/webhook";

/** Bepaalt waarheen een verzoek moet worden doorgestuurd; null = doorlaten. */
export function gate(pathname: string, o: { hasUser: boolean; demo: boolean }): string | null {
  if (pathname === "/") return "/vandaag";
  if (pathname.startsWith("/auth/")) return null;
  // Eigen sleutelcontrole in de route; geen sessie of loginpagina.
  if (hasOwnAuth(pathname)) return null;
  if (o.demo) return pathname === "/login" ? "/vandaag" : null;
  if (pathname === "/login") return o.hasUser ? "/vandaag" : null;
  return o.hasUser ? null : "/login";
}
