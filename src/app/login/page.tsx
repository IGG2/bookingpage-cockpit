"use client";
import { useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await createBrowserSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    if (error) { setState("error"); setMsg(error.message); } else setState("sent");
  }

  return (
    <main className="min-h-dvh grid place-items-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-semibold">Inloggen</h1>
        <p className="text-sm text-muted">Je krijgt een inloglink in je mail.</p>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="jij@bookingpage.sr" className="input" aria-label="E-mailadres" />
        <button className="btn-primary w-full" disabled={state === "sending"}>
          {state === "sending" ? "Versturen…" : "Stuur inloglink"}
        </button>
        {state === "sent" && <p className="text-sm">Check je mail en klik op de link.</p>}
        {state === "error" && <p className="text-sm text-danger">Dat lukte niet: {msg}</p>}
      </form>
    </main>
  );
}
