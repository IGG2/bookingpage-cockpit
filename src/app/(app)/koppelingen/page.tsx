import Link from "next/link";
import { getRepo } from "@/data";
import { IntakeKeyAdmin } from "@/components/integrations/IntakeKeyAdmin";
import { IntakeRuns } from "@/components/integrations/IntakeRuns";
import { OpenAiConnection } from "@/components/integrations/OpenAiConnection";
import { openAiEnabled } from "@/integrations/openai";
import { isDemo } from "@/lib/env";
import { getWorkspaceId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ITEMS = [
  { id: "github", name: "GitHub", env: "GITHUB_TOKEN", what: "Laatste commit en open issues per project." },
  { id: "vercel", name: "Vercel", env: "VERCEL_TOKEN", what: "Deploymentstatus en preview-link per project." },
  { id: "chatwoot", name: "Chatwoot (WhatsApp, Instagram, Facebook, mail)", env: "CHATWOOT_TOKEN", what: "Alle berichten in één inbox — fase 2." },
];

export default async function KoppelingenPage() {
  const repo = await getRepo();
  const [keys, runs] = await Promise.all([repo.listIntakeKeys(), repo.listIntakeRuns()]);
  const openAi = openAiEnabled(isDemo() ? null : await getWorkspaceId());
  return (
    <div className="space-y-4">
      <h1 className="large-title">Koppelingen</h1>
      <Link href="/infrastructure" className="card block space-y-1"><span className="font-semibold text-accent">Infrastructure &amp; Usage →</span><p className="text-sm text-muted">Capaciteit, projectinventaris, kosten en waarschuwingen.</p></Link>
      <div className="grid md:grid-cols-2 gap-3">
        {ITEMS.map((i) => {
          const on = !!process.env[i.env];
          return (
            <div key={i.id} data-testid={`koppeling-${i.id}`} className="card space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-medium">{i.name}</span>
                <span className={`pill ${on ? "bg-ok! text-white!" : ""}`}>{on ? "Verbonden" : "Geen token"}</span>
              </div>
              <p className="text-sm text-muted">{i.what}</p>
              {!on && <p className="text-xs text-muted">Zet <code>{i.env}</code> in de omgevingsvariabelen van Vercel.</p>}
            </div>
          );
        })}
        <OpenAiConnection enabled={openAi} />
      </div>
      <IntakeRuns runs={runs} hasActiveKey={keys.some((k) => !k.revoked_at)} history />
      <IntakeKeyAdmin keys={keys} />
    </div>
  );
}
