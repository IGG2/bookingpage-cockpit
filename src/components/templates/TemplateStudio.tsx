"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { applyTemplateAction } from "@/data/template-actions";
import { ADD_ONS, ADD_ON_IDS, buildTemplatePlan, isTemplateCompatible, TEMPLATES, TEMPLATE_IDS, TemplateConfigSchema, type AddOnId, type TemplateConfig, type TemplatePlan } from "@/lib/template-catalog";
import { tasksHref } from "@/lib/tasks";
import { SERVICE_LABELS, type Project } from "@/lib/types";
import { TemplateDemo } from "./TemplateDemo";

type ProjectOption = Pick<Project, "id" | "name" | "type">;
type Result = Awaited<ReturnType<typeof applyTemplateAction>>;
const defaultConfig: TemplateConfig = { template: "booking", businessName: "", slug: "", currency: "SRD", addOns: ["admin"] };

function downloadPlan(plan: TemplatePlan) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${plan.proposed.previewProject}-plan.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TemplateStudio({ projects, initialProject }: { projects: ProjectOption[]; initialProject?: ProjectOption }) {
  const template = TEMPLATE_IDS.find(id => initialProject && isTemplateCompatible(id, initialProject.type)) ?? "booking";
  const initialName = initialProject?.name ?? "";
  const slug = initialName.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "");
  const [config, setConfig] = useState<TemplateConfig>({ ...defaultConfig, template, businessName: initialName.slice(0, 80), slug });
  const [projectId, setProjectId] = useState(initialProject?.id ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const validation = TemplateConfigSchema.safeParse(config);
  const plan = validation.success ? buildTemplatePlan(config) : null;
  const definition = TEMPLATES[config.template];
  const compatibleProjects = projects.filter(p => isTemplateCompatible(config.template, p.type));
  const project = compatibleProjects.find(p => p.id === projectId);
  function update(patch: Partial<TemplateConfig>) {
    setConfig(old => ({ ...old, ...patch }));
    setConfirmed(false); setResult(null);
    if (patch.template !== undefined && patch.template !== config.template) setProjectId("");
  }
  function toggleAddOn(id: AddOnId, checked: boolean) {
    update({ addOns: checked ? [...new Set([...config.addOns, id])] : config.addOns.filter(a => a !== id) });
  }
  return <div className="space-y-4">
    <section aria-labelledby="template-catalogus">
      <h2 id="template-catalogus" className="mb-2 text-sm font-semibold">Producttemplates</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {TEMPLATE_IDS.map(id => {
          const t = TEMPLATES[id];
          return <button type="button" key={id} aria-pressed={id === config.template} disabled={pending}
            onClick={() => update({ template: id })}
            className={`card min-w-0 text-left transition-colors ${id === config.template ? "ring-2 ring-accent" : "hover:border-navy/20"}`}>
            <span className="flex flex-wrap items-center justify-between gap-1"><span className="text-lg font-semibold">{t.name}</span><span className="pill">v{t.version}</span></span>
            <span className="mt-2 block text-sm text-muted">{t.summary}</span>
            <span className="mt-3 block text-xs font-medium text-accent">{id === config.template ? "Geselecteerd" : "Selecteren"}</span>
          </button>;
        })}
      </div>
    </section>
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-navy">
      <strong>Preview-fase.</strong> Deze templates bevatten versieerbare ontwikkelplannen en interactieve prototypes. Ze maken geen Vercel-, GitHub- of Supabase-project aan en publiceren niets.
    </div>
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="card min-w-0 space-y-4" aria-labelledby="configuratie">
        <h2 id="configuratie" className="font-semibold">Projectconfiguratie</h2>
        <fieldset disabled={pending} className="space-y-3">
          <label className="block text-sm">Bedrijfsnaam<input className="input mt-1" placeholder="Bijv. Voorbeeldsalon" maxLength={80} value={config.businessName} onChange={e => update({ businessName: e.target.value })} /></label>
          <label className="block text-sm">Klantslug<input className="input mt-1" placeholder="voorbeeldsalon" maxLength={40} value={config.slug} onChange={e => update({ slug: e.target.value })} /></label>
          <p className="text-xs text-muted">Gebruik 2–40 kleine letters, cijfers en koppeltekens. De voorgestelde naam wordt niet automatisch geregistreerd.</p>
          <label className="block text-sm">Valuta<select className="input mt-1" value={config.currency} onChange={e => update({ currency: e.target.value === "USD" ? "USD" : "SRD" })}><option value="SRD">SRD</option><option value="USD">USD</option></select></label>
          <div className="rounded-xl bg-bg p-3 text-sm"><span className="text-muted">Tijdzone</span><p className="font-medium">America/Paramaribo</p></div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Uitbreidingen (in ontwikkelplan)</legend>
            {ADD_ON_IDS.map(id => <label key={id} className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={config.addOns.includes(id)} onChange={e => toggleAddOn(id, e.target.checked)} />
              <span><span className="font-medium">{ADD_ONS[id].name}</span><span className="block text-muted">{ADD_ONS[id].summary}</span></span>
            </label>)}
          </fieldset>
        </fieldset>
        <section className="border-t border-line pt-3 space-y-2">
          <h3 className="text-sm font-semibold">Benodigd voor intake</h3>
          <ul className="list-disc pl-5 text-sm text-muted space-y-1">{definition.intake.map(item => <li key={item}>{item}</li>)}</ul>
        </section>
      </section>
      <TemplateDemo key={config.template} template={config.template} name={config.businessName} currency={config.currency} />
    </div>
    <section className="card min-w-0 space-y-4" aria-labelledby="ontwikkelplan">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ontwikkelplan" className="font-semibold">Versieerbaar ontwikkelplan</h2>
        <button type="button" className="btn-ghost" disabled={!plan || pending} onClick={() => plan && downloadPlan(plan)}>Download plan (JSON)</button>
      </div>
      {!plan ? <p className="text-sm text-muted">Vul een bedrijfsnaam en geldige klantslug in om het plan te genereren.</p> : <>
        <dl className="grid gap-2 sm:grid-cols-3">
          {([["Core-repository", plan.proposed.repository], ["Voorgestelde demo", plan.proposed.previewProject], ["Voorgestelde productie", plan.proposed.productionProject]] as const).map(([label, value]) => <div key={label} className="min-w-0 rounded-xl bg-bg p-3"><dt className="text-xs text-muted">{label}</dt><dd className="break-all text-sm font-medium mt-1">{value}</dd></div>)}
        </dl>
        <p className="text-xs text-muted">Beschikbaarheid en conflictsituaties zijn nog niet geverifieerd. Bestaande domeinen blijven behouden.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div><h3 className="text-sm font-semibold mb-2">Modules</h3><ul className="list-disc pl-5 text-sm text-muted space-y-1">{plan.modules.map(m => <li key={m}>{m}</li>)}</ul></div>
          <div><h3 className="text-sm font-semibold mb-2">Acceptatiecriteria</h3><ul className="list-disc pl-5 text-sm text-muted space-y-1">{plan.acceptance.map(m => <li key={m}>{m}</li>)}</ul></div>
        </div>
        <details className="rounded-xl border border-line p-3" open>
          <summary className="font-medium text-sm">{plan.tasks.length} ontwikkelopdrachten</summary>
          <ol className="row-list mt-2 text-sm">{plan.tasks.map((t, i) => <li key={t.key} className="py-2 flex gap-3"><span className="text-muted tabular-nums shrink-0">{i + 1}.</span><div className="min-w-0"><p className="font-medium">{t.title}</p><p className="text-xs text-muted mt-0.5">{t.next}</p></div></li>)}</ol>
        </details>
      </>}
    </section>
    <section className="card space-y-3" aria-labelledby="koppelproject">
      <h2 id="koppelproject" className="font-semibold">Koppel plan aan Cockpit-project</h2>
      <p className="text-sm text-muted">Voegt alleen ontbrekende opdrachten toe aan het gekozen project in je werkruimte. De bestaande projectfase, links, taken en voortgang blijven behouden.</p>
      {!!compatibleProjects.length ? <label className="block text-sm">Kies project<select className="input mt-1" value={projectId} disabled={pending} onChange={e => { setProjectId(e.target.value); setConfirmed(false); setResult(null); }}>
        <option value="">Selecteer een project…</option>
        {compatibleProjects.map(p => <option key={p.id} value={p.id}>{p.name}{p.type ? ` · ${SERVICE_LABELS[p.type]}` : ""}</option>)}
      </select></label> : <p className="rounded-xl bg-bg p-3 text-sm">Geen passend project. Voeg hierboven een project toe of open <Link href="/projecten" className="text-accent underline">Projecten</Link>.</p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} disabled={pending || !project || !plan} onChange={e => setConfirmed(e.target.checked)} /> Ik bevestig dat de ontwikkelopdrachten aan dit project worden toegevoegd.</label>
      <button type="button" className="btn-primary w-full sm:w-auto" disabled={pending || !project || !plan || !confirmed} onClick={() => {
        if (!project || !plan || !confirmed) return;
        setResult(null);
        start(async () => {
          try { setResult(await applyTemplateAction({ projectId: project.id, config, confirmed: true })); }
          catch { setResult({ ok: false, error: "Geen antwoord ontvangen. Probeer veilig opnieuw; bestaande taken worden niet overschreven." }); }
        });
      }}>{pending ? "Opdrachten toevoegen…" : "Voeg ontbrekende opdrachten toe"}</button>
      {result?.ok && <div role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 space-y-1">
        <p>{result.inserted} opdrachten toegevoegd, {result.skipped} al aanwezig.</p>
        {result.refreshWarning && <p>Opgeslagen. Vernieuw de pagina wanneer de taken nog niet zichtbaar zijn.</p>}
        <Link className="font-medium underline" href={tasksHref({ project: result.projectId })}>Bekijk projectopdrachten</Link>
      </div>}
      {result && !result.ok && <p role="alert" className="text-danger text-sm">{result.error}</p>}
    </section>
  </div>;
}
