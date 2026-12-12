import type { BookingSystem } from "./types";

/** Aanpak per segment: zonder systeem een eerste stap, met systeem een overstap. */
export const SEGMENT_APPROACH: Record<BookingSystem | "onbekend", { title: string; points: string[] }> = {
  geen: {
    title: "Pitch: van DM's naar een eigen boekingspagina",
    points: ["Nooit meer heen-en-weer appen over tijden", "Eén link in bio en WhatsApp-status", "Snel live, vaste prijs in SRD"],
  },
  heeft: {
    title: "Pitch: overstappen of aanvullen",
    points: ["Eigen merk i.p.v. platformlogo", "Betalen en aanbetalen in SRD", "Minder no-shows met herinneringen", "Geen commissie per boeking"],
  },
  onbekend: {
    title: "Eerst uitzoeken: heeft de zaak al een systeem?",
    points: ["Check bio, website en Google-profiel", "Vraag: hoe boeken klanten nu een afspraak?"],
  },
};
