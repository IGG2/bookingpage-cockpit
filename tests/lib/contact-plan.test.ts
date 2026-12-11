import { expect, test } from "vitest";
import { availableChannels, chosenChannel, instagramUrl, mailtoLink, suggestedMail } from "@/lib/contact-plan";

const c = (p: Partial<Parameters<typeof chosenChannel>[0]> = {}) => ({
  contact_phone_e164: null, contact_whatsapp_ok: null, contact_email: null, contact_instagram: null, outreach_channel: null, ...p,
});

test("alleen publiek getoonde kanalen; geen WhatsApp afdwingen bij alleen e-mail of een gewoon telefoonnummer", () => {
  expect(availableChannels(c({ contact_email: "info@voorbeeld.example" }))).toEqual(["mail", "persoonlijk"]);
  expect(availableChannels(c({ contact_phone_e164: "+5975550101", contact_whatsapp_ok: false }))).toEqual(["telefoon", "persoonlijk"]);
  expect(availableChannels(c({ contact_phone_e164: "+5975550101" }))).toEqual(["whatsapp", "telefoon", "persoonlijk"]);
  expect(availableChannels(c({ contact_instagram: "fictief" }))).toEqual(["instagram", "persoonlijk"]);
  expect(availableChannels(c())).toEqual(["persoonlijk"]);
});

test("gekozen kanaal: opgeslagen keuze, behalve als dat kanaal niet (meer) beschikbaar is", () => {
  expect(chosenChannel(c({ contact_email: "a@b.example", contact_phone_e164: "+5975550101", outreach_channel: "mail" }))).toBe("mail");
  expect(chosenChannel(c({ contact_email: "a@b.example", outreach_channel: "whatsapp" }))).toBe("mail");
  expect(chosenChannel(c({ contact_phone_e164: "+5975550101", outreach_channel: "persoonlijk" }))).toBe("persoonlijk");
  expect(chosenChannel(c({ contact_phone_e164: "+5975550101" }))).toBe("whatsapp");
});

test("mailto- en Instagram-links zijn gecodeerd; concept past bij dienst en fase", () => {
  expect(mailtoLink(" info@voorbeeld.example ", "Demo & prijs", "Regel 1\nRegel 2")).toBe("mailto:info%40voorbeeld.example?subject=Demo%20%26%20prijs&body=Regel%201%0ARegel%202");
  expect(instagramUrl("@fictief.salon")).toBe("https://www.instagram.com/fictief.salon/");
  const m = suggestedMail({ contact_name: "Studio Fictief", stage: "nieuw", service: "webshop" });
  expect(m.subject).toBe("Webshop voor Studio Fictief");
  expect(m.body).toMatch(/eigen webshop/);
});
