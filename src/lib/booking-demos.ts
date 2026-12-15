const demos = {
  hair: { name: "El Creations", url: "https://el-creations-demo.vercel.app/" },
  barber: { name: "Modo B Barbershop", url: "https://modo-b-barbershop-demo.vercel.app/" },
  nails: { name: "Tishe Collective", url: "https://tishe-collective-demo.vercel.app/" },
  beauty: { name: "MiMi’s Beauty Bar", url: "https://mimis-beauty-bar-demo.vercel.app/" },
};

export function bookingDemos(industry: string | null | undefined) {
  const type = industry?.toLowerCase() ?? "";
  if (/barber|herenkapper/.test(type)) return [demos.barber, demos.hair];
  if (/nagel|nail|manicure|pedicure/.test(type)) return [demos.nails, demos.beauty];
  if (/haar|hair|kapsalon|vlecht|braid|locs/.test(type)) return [demos.hair, demos.beauty];
  return [demos.beauty, demos.nails];
}

export function bookingPitch(company: string, industry: string | null, reason?: string | null) {
  const examples = bookingDemos(industry).map(({ name, url }) => `• ${name} — ${url}`).join("\n");
  return `Hoi, team ${company}! Ik ben van Bookingpage.sr.${reason?.trim() ? ` ${reason.trim()}` : ""} Met een eigen online boekingspagina kunnen klanten zelf een dienst en tijd kiezen. Zo hoef je minder heen en weer te appen om afspraken te plannen.\n\nTwee voorbeelden van hoe dat eruitziet:\n${examples}\n\nZal ik vrijblijvend een gratis demo voor jullie zaak maken? Geen berichten meer ontvangen? Antwoord met STOP.`;
}
