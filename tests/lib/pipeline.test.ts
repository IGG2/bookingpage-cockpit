import { expect, test } from "vitest";
import { pipelineToday } from "@/lib/pipeline";
import { whatsappLink, suggestedMessage } from "@/lib/whatsapp";
import { deal } from "../fixtures";

test("vandaag toegevoegd/gewonnen volgt de daggrens van Paramaribo (UTC−3), niet UTC", () => {
  const deals = [
    deal({ id: "gisteren-laat", created_at: "2026-12-11T02:30:00Z" }), // 10 dec 23:30 Paramaribo
    deal({ id: "vandaag-vroeg", created_at: "2026-12-11T03:00:00Z" }), // 11 dec 00:00 Paramaribo
    deal({ id: "vandaag-laat", created_at: "2026-12-12T02:59:00Z" }), // 11 dec 23:59 Paramaribo
    deal({ id: "won-vandaag", stage: "gewonnen", created_at: "2026-11-01T12:00:00Z", won_at: "2026-12-12T01:00:00Z" }),
    deal({ id: "won-gisteren", stage: "gewonnen", created_at: "2026-11-01T12:00:00Z", won_at: "2026-12-11T02:00:00Z" }),
    deal({ id: "niet-meer-gewonnen", stage: "offerte", created_at: "2026-11-01T12:00:00Z", won_at: "2026-12-11T15:00:00Z" }),
  ];
  // 11 dec 22:00 in Paramaribo = 12 dec 01:00 UTC
  const t = pipelineToday(deals, new Date("2026-12-12T01:00:00Z"));
  expect(t.today).toBe("2026-12-11");
  expect(t.added.map((d) => d.id)).toEqual(["vandaag-vroeg", "vandaag-laat"]);
  expect(t.won.map((d) => d.id)).toEqual(["won-vandaag"]);
  // Na middernacht lokaal telt alles van gisteren niet meer
  expect(pipelineToday(deals, new Date("2026-12-12T03:00:00Z")).added).toEqual([]);
});

test("WhatsApp-link: alleen cijfers, bericht gecodeerd; leeg bericht zonder tekstparameter", () => {
  expect(whatsappLink("+5975550101", "Hallo & welkom?")).toBe("https://wa.me/5975550101?text=Hallo%20%26%20welkom%3F");
  expect(whatsappLink("+5975550101", "  ")).toBe("https://wa.me/5975550101");
});

test("klaargezet bericht past bij fase en dienst", () => {
  expect(suggestedMessage({ contact_name: "Studio Aurora", stage: "nieuw", service: "webshop" })).toMatch(/^Hallo Studio Aurora! .*een eigen webshop.*bestellen/);
  expect(suggestedMessage({ contact_name: "Studio Aurora", stage: "benaderd", service: "booking" })).toMatch(/terug op mijn bericht over je eigen Bookingpage/);
});
