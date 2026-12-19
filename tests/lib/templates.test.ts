import { expect, test } from "vitest";
import { ADD_ON_IDS, buildTemplatePlan, isTemplateCompatible, TEMPLATE_IDS, TemplateConfigSchema, type TemplateConfig } from "@/lib/template-catalog";
import { availableSlots, DEMO_BOOKINGS, DEMO_PRODUCTS, demoCart, quoteDemo, reserveDemoSlot, simulateDemoOrder, type Cart } from "@/lib/template-demo";
import { MemoryRepo } from "@/data/memory-repo";
import { applyTemplate } from "@/data/template-service";
import { TaskImportInput } from "@/data/schemas";

const config: TemplateConfig = { template: "booking", businessName: "Fictieve Example", slug: "example", currency: "SRD", addOns: ["admin"] };

test("alle templates hebben stabiele, unieke opdrachten, versie en preview-gates", () => {
  for (const template of TEMPLATE_IDS) {
    const plan = buildTemplatePlan({ ...config, template, addOns: [...ADD_ON_IDS] });
    expect(plan.template).toEqual({ id: template, version: "0.1.0" });
    expect(plan.proposed).toEqual({ repository: `bookingpage-${template}-core`, previewProject: `bp-demo-${template}-example`, productionProject: `bp-${template}-example` });
    expect(new Set(plan.tasks.map(t => t.key)).size).toBe(plan.tasks.length);
    expect(plan.tasks.every(t => /^[a-z0-9-]+$/.test(t.key) && t.title.length <= 160 && t.next.length <= 500)).toBe(true);
    expect(plan.config.timezone).toBe("America/Paramaribo");
    expect(plan.release).toMatchObject({ requiresOwnerApproval: true, requiresGreenCI: true, noAutomaticProvisioning: true });
  }
});

test("slug en configuratie worden strikt gevalideerd", () => {
  for (const slug of ["", "A!", "../foo", "test--slug", "-foo", "a".repeat(41), "a/b"]) {
    expect(TemplateConfigSchema.safeParse({ ...config, slug }).success).toBe(false);
  }
  for (const invalid of [{ template: "other" }, { currency: "EUR" }, { addOns: ["admin", "admin"] }, { addOns: ["unknown"] }, { businessName: "" }, { token: "fake" }]) {
    expect(TemplateConfigSchema.safeParse({ ...config, ...invalid }).success).toBe(false);
  }
  expect(isTemplateCompatible("webshop", "booking")).toBe(false);
  expect(isTemplateCompatible("quotation", "website")).toBe(true);
  expect(isTemplateCompatible("booking", null)).toBe(true);
});

test("booking: geen overlap, aangrenzende slots geldig, einde openingstijd bewaakt", () => {
  expect(availableSlots(30, DEMO_BOOKINGS)).toContain(570);
  expect(availableSlots(60, DEMO_BOOKINGS)).not.toContain(570);
  expect(availableSlots(30, DEMO_BOOKINGS)).not.toContain(600);
  expect(availableSlots(60, DEMO_BOOKINGS)).toContain(630);
  expect(availableSlots(60, DEMO_BOOKINGS)).not.toContain(750);
  expect(() => reserveDemoSlot(600, 30, DEMO_BOOKINGS)).toThrow();
  const after = reserveDemoSlot(540, 60, DEMO_BOOKINGS);
  expect(availableSlots(30, after)).not.toContain(540);
  expect(availableSlots(30, after)).not.toContain(570);
  expect(DEMO_BOOKINGS).toHaveLength(1);
  expect(() => availableSlots(0, [])).toThrow();
});

test("webshop: gehele centen, bezorgkosten en voorraadbeperking", () => {
  const cart = { pouch: 2, care: 1 };
  expect(demoCart(DEMO_PRODUCTS, cart, "pickup")).toEqual({ subtotal: 52500, delivery: 0, count: 3, total: 52500 });
  expect(demoCart(DEMO_PRODUCTS, cart, "delivery").total).toBe(57500);
  expect(demoCart(DEMO_PRODUCTS, {}, "delivery").total).toBe(0);
  for (const invalid of [{ pouch: 5 }, { pouch: -1 }, { pouch: 1.5 }, { bogus: 1 }] as Cart[]) {
    expect(() => demoCart(DEMO_PRODUCTS, invalid, "pickup")).toThrow();
  }
  expect(() => simulateDemoOrder(DEMO_PRODUCTS, cart, "pickup", false)).toThrow();
  expect(() => simulateDemoOrder(DEMO_PRODUCTS, {}, "pickup", true)).toThrow();
  const order = simulateDemoOrder(DEMO_PRODUCTS, cart, "pickup", true);
  expect(order.order.status).toBe("pending_payment");
  expect(order.products[0].stock).toBe(2);
  expect(DEMO_PRODUCTS[0].stock).toBe(4);
  expect(() => simulateDemoOrder(order.products, { pouch: 3 }, "pickup", true)).toThrow();
});

test("quotation: indicatie en gevalideerde grenzen", () => {
  expect(quoteDemo(2, 1, false)).toEqual({ cents: 27500, status: "indicatie" });
  expect(quoteDemo(2, 1, true).cents).toBe(35000);
  for (const [a, b] of [[0, 0], [-1, 1], [11, 1], [1.5, 2], [NaN, 1]]) expect(() => quoteDemo(a, b, false)).toThrow();
});

test("templateopdrachten zijn projectgebonden, idempotent en behouden bestaande voortgang", async () => {
  const repo = new MemoryRepo();
  const project = await repo.insert("projects", { name: "Fictieve project", type: "booking", stage: "bouw", live_url: "https://example.com" });
  const another = await repo.insert("projects", { name: "Andere project", type: "booking" });
  await repo.insert("tasks", { project_id: project.id, title: "Eigen taak", workstream: "klantwerk" });
  const input = { projectId: project.id, config, confirmed: true };
  const expected = buildTemplatePlan(config).tasks.length;
  expect(await applyTemplate(repo, input)).toEqual({ ok: true, projectId: project.id, inserted: expected, skipped: 0 });
  const tasks = await repo.list("tasks");
  expect(tasks).toHaveLength(expected + 1);
  expect(tasks.every(t => t.project_id === project.id)).toBe(true);
  const changed = tasks.find(t => t.import_key?.endsWith("/quality"))!;
  await repo.update("tasks", changed.id, { status: "afgerond", title: "Bewijs opgeslagen" });
  expect(await applyTemplate(repo, input)).toMatchObject({ inserted: 0, skipped: expected });
  expect(await applyTemplate(repo, { ...input, config: { ...config, addOns: ["admin", "automation"] } })).toMatchObject({ inserted: 2, skipped: expected });
  expect((await repo.list("tasks")).find(t => t.id === changed.id)).toMatchObject({ status: "afgerond", title: "Bewijs opgeslagen" });
  expect((await repo.list("projects")).find(p => p.id === project.id)).toEqual(project);
  expect(await applyTemplate(repo, { ...input, projectId: another.id })).toMatchObject({ inserted: expected });
  expect((await repo.list("tasks")).filter(t => t.project_id === another.id)).toHaveLength(expected);
});

test("ongeautoriseerde, onverenigbare of onbevestigde aanvragen voegen niets toe", async () => {
  const repo = new MemoryRepo();
  const project = await repo.insert("projects", { name: "Fictieve shop", type: "webshop" });
  await expect(applyTemplate(repo, { projectId: crypto.randomUUID(), config, confirmed: true })).rejects.toThrow(/werkruimte/);
  await expect(applyTemplate(repo, { projectId: project.id, config, confirmed: true })).rejects.toThrow(/projecttype/);
  await expect(applyTemplate(repo, { projectId: project.id, config: { ...config, template: "webshop" }, confirmed: false })).rejects.toThrow(/bevestig/);
  expect(await repo.list("tasks")).toEqual([]);
});

test("algemene taakimport kan de template-sleutelruimte niet claimen", () => {
  expect(TaskImportInput.safeParse({ version: 1, tasks: [{ title: "T", workstream: "platform", import_key: "tpl/fake/quality" }] }).success).toBe(false);
});

test("gelijke klantslug in verschillende producttemplates geeft unieke previewnamen", () => {
  const names = TEMPLATE_IDS.map(template => buildTemplatePlan({ ...config, template }).proposed.previewProject);
  expect(new Set(names).size).toBe(TEMPLATE_IDS.length);
});
