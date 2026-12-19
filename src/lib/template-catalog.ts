import { z } from "zod";
import { CURRENCIES, type ServiceType, type TaskPriority, type TaskWorkstream } from "./types";

export const TEMPLATE_IDS = ["booking", "webshop", "quotation"] as const;
export const ADD_ON_IDS = ["admin", "automation"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
export type AddOnId = (typeof ADD_ON_IDS)[number];
export type TemplateTask = {
  key: string; title: string; next: string; workstream: TaskWorkstream; priority: TaskPriority;
};
type TemplateDefinition = {
  id: TemplateId; name: string; summary: string; version: "0.1.0";
  services: readonly ServiceType[]; intake: readonly string[]; modules: readonly string[];
  acceptance: readonly string[]; tasks: readonly TemplateTask[];
};
const task = (key: string, title: string, next: string, workstream: TaskWorkstream = "klantwerk", priority: TaskPriority = "normaal"): TemplateTask =>
  ({ key, title, next, workstream, priority });

export const TEMPLATES: Record<TemplateId, TemplateDefinition> = {
  booking: {
    id: "booking", name: "Booking", summary: "Diensten, beschikbaarheid en afspraken voor salons en dienstverleners.",
    version: "0.1.0", services: ["booking", "reservering"],
    intake: ["Logo en huisstijl", "Diensten, prijzen en duur", "Openingstijden, medewerkers en uitzonderingen", "Annulerings- en herinneringsbeleid"],
    modules: ["Dienstencatalogus", "Beschikbare tijdsloten", "Afspraakbevestiging", "Annuleren en wijzigen"],
    acceptance: ["Geen overlappende afspraken", "Tijdslots in overeengekomen tijdzone", "Prijs en duur zichtbaar vóór bevestiging", "Annuleringen geven alleen het juiste slot vrij"],
    tasks: [
      task("booking-services", "Diensten en beschikbaarheid configureren", "Valideer dienstduur, prijzen, medewerkers, openingstijden en uitzonderingsdagen."),
      task("booking-flow", "Boeking en annulering implementeren", "Test slotconflicten, tijdzone, bevestiging en annulering met geïsoleerde data."),
      task("booking-reminders", "Bevestigings- en herinneringsbeleid beoordelen", "Leg toestemming, timing en afmeldmogelijkheid vast; geen echte berichten in preview."),
    ],
  },
  webshop: {
    id: "webshop", name: "Webshop", summary: "Catalogus, varianten, winkelmand, bestelling en voorraad.",
    version: "0.1.0", services: ["webshop", "bestel"],
    intake: ["Logo en productfoto's", "Categorieën, varianten, prijzen en voorraad", "Ophalen en bezorgen, zones en tarieven", "Betaalvoorwaarden en orderstatussen"],
    modules: ["Productcatalogus en varianten", "Winkelmand en checkout", "Voorraad en orderstatus", "Ophalen en bezorgen"],
    acceptance: ["Gehele centen en juiste valuta", "Geen overselling of dubbele reservering", "Annulering herstelt voorraad exact eenmaal", "Onbetaalde orders worden niet als betaald verwerkt"],
    tasks: [
      task("shop-catalog", "Catalogus en voorraad configureren", "Controleer SKU's, varianten, prijzen, voorraadmutaties en afbeeldingsrechten."),
      task("shop-order", "Winkelmand en checkout implementeren", "Controleer afhalen, bezorgen, prijsberekening, orderreferentie en vooruitbetaling."),
      task("shop-stock", "Orderstatus en voorraadregressie testen", "Test overselling, betaalstatus, annulering en exacte voorraadteruggave."),
    ],
  },
  quotation: {
    id: "quotation", name: "Quotation", summary: "Klantintake, prijsindicatie, offertebeoordeling en acceptatie.",
    version: "0.1.0", services: ["website", "bestel"],
    intake: ["Diensten en prijsregels", "Verplichte intakevelden en foto's", "Werkgebied, extra's en inspectiebeleid", "Offertegeldigheid en aanvaardingsvoorwaarden"],
    modules: ["Intakeformulier", "Prijsindicatie", "Offertebeoordeling", "Acceptatie en omzetprognose"],
    acceptance: ["Invoer en grenzen van prijsregels gevalideerd", "Prijsindicatie is geen definitieve offerte", "Acceptatie is idempotent", "Veilige foto-upload en toegang per klant"],
    tasks: [
      task("quote-intake", "Intakeformulier en prijsregels configureren", "Valideer velden, extra's, fotovereisten en prijsgrenzen met fictieve aanvragen."),
      task("quote-review", "Offerteworkflow implementeren", "Scheid prijsindicatie, inspectie, verzending en expliciete acceptatie."),
      task("quote-pipeline", "Acceptatie en omzetprognose testen", "Test dubbele acceptatie, statusovergangen en onderscheid tussen open en geaccepteerd."),
    ],
  },
};

export const ADD_ONS: Record<AddOnId, { name: string; summary: string; tasks: readonly TemplateTask[] }> = {
  admin: { name: "Admin Core", summary: "Beheer, rollen, media en rapportage.",
    tasks: [
      task("admin-roles", "Beheerrollen en klantisolatie ontwerpen", "Test RLS, eigenaarschap, rollen en ontbrekende rechten.", "platform", "hoog"),
      task("admin-media", "Beheer, media en rapportage controleren", "Test uploadlimieten, wijzigingen, auditspoor en toegankelijke dashboards."),
    ] },
  automation: { name: "Automation Core", summary: "Notificaties, wachtrijen, toestemming en monitoring.",
    tasks: [
      task("automation-consent", "Automatisering en toestemming ontwerpen", "Stel kanalen, opt-in/opt-out, retries en limieten vast. Geen live verzending.", "platform", "hoog"),
      task("automation-check", "Automatisering dry-run testen", "Test duplicaten, fouten, backoff en monitoring met uitsluitend testadapters.", "platform"),
    ] },
};

const commonBefore = [
  task("intake", "Intake en ontwerp vastleggen", "Leg scope, branding, klantmateriaal, acceptatiecriteria en bestaande URL's vast."),
  task("source", "Broncode en preview voorbereiden", "Bevestig bronrepository, recovery, naamgeving en isolatie; maak geen nieuwe productieomgeving aan.", "platform", "hoog"),
];
const commonAfter = [
  task("security", "Klantisolatie en dataveiligheid toetsen", "Test toegangscontrole, RLS, secrets, back-up/herstel en rollback vóór datawijzigingen.", "platform", "hoog"),
  task("quality", "Automatische kwaliteitscontrole", "Lint, typecheck, unit/integratie, build, desktop en mobiel; leg bewijs vast.", "platform", "hoog"),
  task("preview", "Preview en klantreview", "Controleer geïsoleerde Vercel-preview met fictieve data; leg klantfeedback vast.", "demos"),
  task("release", "Releasegoedkeuring en productiecontrole", "Geen livegang zonder expliciete eigenaar-goedkeuring, gezonde checks en rollback-plan.", "beheer", "hoog"),
];

export const TemplateConfigSchema = z.object({
  template: z.enum(TEMPLATE_IDS),
  businessName: z.string().trim().min(1, "Vul een bedrijfsnaam in.").max(80).refine(v => !/[\u0000-\u001f\u007f]/.test(v), "Ongeldige bedrijfsnaam."),
  slug: z.string().trim().min(2).max(40).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Gebruik 2-40 kleine letters, cijfers en koppeltekens."),
  currency: z.enum(CURRENCIES),
  addOns: z.array(z.enum(ADD_ON_IDS)).max(2).refine(a => new Set(a).size === a.length, "Kies iedere uitbreiding eenmaal."),
}).strict();
export type TemplateConfig = z.input<typeof TemplateConfigSchema>;

export function isTemplateCompatible(template: TemplateId, type: ServiceType | null) {
  return type === null || TEMPLATES[template].services.includes(type);
}

/** Alleen een plan: geen provideractie en geen rechten, URL's of credentials toewijzen. */
export function buildTemplatePlan(input: unknown) {
  const config = TemplateConfigSchema.parse(input);
  const template = TEMPLATES[config.template];
  const addOns = ADD_ON_IDS.filter(id => config.addOns.includes(id));
  const tasks = [...commonBefore, ...template.tasks, ...addOns.flatMap(id => ADD_ONS[id].tasks), ...commonAfter];
  return {
    schemaVersion: 1 as const, mode: "preview-plan" as const,
    template: { id: template.id, version: template.version },
    config: { ...config, addOns, timezone: "America/Paramaribo" },
    proposed: {
      repository: `bookingpage-${template.id}-core`,
      previewProject: `bp-demo-${template.id}-${config.slug}`,
      productionProject: `bp-${template.id}-${config.slug}`,
    },
    modules: [...template.modules, ...addOns.map(id => ADD_ONS[id].name)],
    intake: [...template.intake], acceptance: [...template.acceptance], tasks,
    release: { requiresOwnerApproval: true, requiresGreenCI: true, requiresIsolatedPreview: true, noAutomaticProvisioning: true },
  };
}
export type TemplatePlan = ReturnType<typeof buildTemplatePlan>;
