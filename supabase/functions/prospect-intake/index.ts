// Deploy: supabase functions deploy prospect-intake --no-verify-jwt   (zie docs/prospect-intake.md)
// Gebruikt alleen de ingebouwde secrets van de Supabase-serveromgeving; voeg hier geen eigen secrets toe.
import { handle, serverKeyFrom } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL");
const key = serverKeyFrom((n) => Deno.env.get(n));
const env = url && key ? { supabaseUrl: url, serverKey: key } : null;

Deno.serve((req) => handle(req, env));
