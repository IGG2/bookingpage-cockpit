"use client";
import { useId, useState } from "react";
import { dealTarget, LogTouchpoint } from "@/components/outreach/LogTouchpoint";
import { suggestedMessage, whatsappLink } from "@/lib/whatsapp";
import type { DealStage, ServiceType } from "@/lib/types";
import { OpenAiDraft } from "./OpenAiDraft";

/**
 * Bericht klaarzetten en WhatsApp openen. Openen registreert niets: de gebruiker drukt in WhatsApp
 * zelf op Verzenden en legt daarna zelf het contactmoment vast via de bestaande outreach-log.
 */
export function WhatsAppPanel({ deal }: { deal: { id: string; contact_id: string; contact_name: string; contact_phone_e164: string | null; stage: DealStage; service: ServiceType | null; next_action: string | null; next_action_date: string | null; outreach_note: string | null } }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => suggestedMessage(deal));
  const id = useId();
  if (!deal.contact_phone_e164) return <p className="text-xs text-muted">Geen geldig WhatsApp-nummer.</p>;

  return (
    <div>
      <button type="button" className="btn-ghost w-full" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        WhatsApp-bericht {open ? "sluiten" : "klaarzetten"}
      </button>
      {open && (
        <div id={id} className="mt-2 space-y-2" data-testid="whatsapp-paneel">
          <label className="block text-xs text-muted">Bericht aan {deal.contact_name}
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="input mt-1 text-sm" />
          </label>
          <OpenAiDraft dealId={deal.id} channel="whatsapp" onUse={setText} />
          <a href={whatsappLink(deal.contact_phone_e164, text)} target="_blank" rel="noopener noreferrer"
            className="btn-primary block text-center">Open in WhatsApp</a>
          <p className="text-xs text-muted">WhatsApp opent met dit bericht. Je drukt daar zelf op Verzenden; Cockpit legt niets automatisch vast.</p>
          <LogTouchpoint small label="Verstuurd? Contactmoment vastleggen" defaultChannel="whatsapp"
            targets={[dealTarget(deal)]} />
        </div>
      )}
    </div>
  );
}
