-- Hulpfuncties alleen voor ingelogde gebruikers (Supabase-advies 0028).
-- Postgres geeft standaard EXECUTE aan PUBLIC; die halen we weg.
revoke execute on function public.ensure_workspace() from public, anon;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.ensure_workspace() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
