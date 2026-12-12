import { parseISO } from "date-fns";

/**
 * Wisselschema voor de dagelijkse prospecttaak (zie docs/claude-schedule-prospecting.md, dezelfde tabel).
 * Per weekdag in Paramaribo een andere primaire openbare bron, andere wijken en een andere subbranche, zodat
 * de taak niet elke dag dezelfde zoekresultaten en dezelfde dubbelen vindt.
 */
export const ALLOWED_SOURCES = [
  "Instagram-bedrijfsprofielen", "Google Maps-bedrijfsprofielen", "Facebook-bedrijfspagina's",
  "Eigen websites van bedrijven", "Openbare Surinaamse bedrijvengidsen",
] as const;

export type RotationDay = { dag: string; bron: (typeof ALLOWED_SOURCES)[number]; wijken: string[]; branche: string };

/** Index 0 = maandag … 6 = zondag (ISO-weekdag − 1). */
export const ROTATION: RotationDay[] = [
  { dag: "maandag", bron: "Instagram-bedrijfsprofielen", wijken: ["Centrum", "Zorg en Hoop", "Welgelegen"], branche: "Barbershops" },
  { dag: "dinsdag", bron: "Google Maps-bedrijfsprofielen", wijken: ["Flora", "Latour", "Pontbuiten"], branche: "Nagelstudio's" },
  { dag: "woensdag", bron: "Facebook-bedrijfspagina's", wijken: ["Rainville", "Munder", "Blauwgrond"], branche: "Kapsalons" },
  { dag: "donderdag", bron: "Instagram-bedrijfsprofielen", wijken: ["Lelydorp", "De Nieuwe Grond", "Houttuin"], branche: "Wimper- en browstudio's" },
  { dag: "vrijdag", bron: "Google Maps-bedrijfsprofielen", wijken: ["Kwatta", "Domburg", "Koewarasan"], branche: "Schoonheidssalons" },
  { dag: "zaterdag", bron: "Facebook-bedrijfspagina's", wijken: ["Beekhuizen", "Weg naar Zee", "Tammenga"], branche: "Massage en spa" },
  { dag: "zondag", bron: "Eigen websites van bedrijven", wijken: ["Uitvlugt", "Livorno", "Saramacca Polder"], branche: "Make-up- en vlechtstudio's" },
];

/** Focus voor een kalenderdag 'YYYY-MM-DD' (Paramaribo). */
export function rotationFor(day: string): RotationDay {
  const iso = parseISO(day).getDay(); // 0 = zondag
  return ROTATION[(iso + 6) % 7];
}
