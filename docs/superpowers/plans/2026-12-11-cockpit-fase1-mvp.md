# Cockpit Fase 1 (MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Een werkend dashboard voor bookingpage.sr met Vandaag-scherm (bento), pipeline, outreach, projecten (met GitHub/Vercel-status) en financiën in SRD+USD met MRR.

**Architecture:** Next.js App Router (TypeScript) op Vercel; Supabase Postgres + RLS + magic-link auth. Alle rekenlogica (valuta, prognose, MRR, "vandaag", funnel) zit in pure functies in `src/lib/` en is met Vitest getest; schermen zijn dunne server components die data ophalen via `src/data/` en de lib-functies aanroepen. Mutaties via Server Actions.

**Tech Stack:** Next.js 15, React 19, TypeScript strict, Tailwind CSS + shadcn/ui, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Vitest, Playwright (smoke), date-fns + date-fns-tz.

**Spec:** `docs/superpowers/specs/2026-12-11-bookingpage-dashboard-design.md`

## Global Constraints

- Interfacetaal: Nederlands. Alle labels, lege staten en foutmeldingen in het Nederlands.
- Valuta: `'SRD' | 'USD'`. Bedragen opgeslagen als **integer centen** + valuta. Nooit floats voor geld.
- Wisselkoers uit tabel `fx_rates` (datum, `usd_to_srd`), handmatig ingesteld; gebruik de meest recente koers ≤ peildatum.
- Tijdzone voor "vandaag"/"te laat": `America/Paramaribo` (UTC−3).
- Elke tabel heeft `workspace_id uuid not null`; RLS: alleen leden van die workspace lezen/schrijven.
- Mobiel-eerst: elk scherm bruikbaar op 375px breed. Lead of contactmoment toevoegen ≤ 15 s (max. 3 velden verplicht).
- Dealfasen (exact, in deze volgorde): `nieuw, benaderd, gesprek, offerte, gewonnen, verloren`.
- Projectfasen (exact): `intake, design, bouw, review_klant, live, onderhoud`.
- Diensttypen: `booking, bestel, reservering, webshop, website`.
- Kanalen: `whatsapp, instagram, facebook, tiktok, mail, telefoon, persoonlijk`.
- Geprojecteerd inkomen (periode) = Σ(open deals met verwachte sluitdatum in periode × kans%) + Σ(verwachte `payments` in periode) + Σ(MRR van actieve subscriptions × maanden in periode).
- Visuele stijl: lichte kaarten op rustige achtergrond, donkere primaire kleur (navy `#0F1B3D`), één warm accent (goud `#D9A441`); eigen huisstijl, geen kopie van de referentie.
- Secrets (GitHub-token, Vercel-token, Supabase service key) alleen server-side, uit env vars.

## Review Focus

1. Totalen met gemengde valuta terwijl er **geen wisselkoers** is ingesteld → geen stille 0 of NaN; toon per valuta apart en een melding "Stel een wisselkoers in".
2. Actieve deal **zonder volgende actie/datum** → verschijnt rood op Vandaag ("Geen volgende stap").
3. "Vandaag" rond middernacht: een follow-up voor vandaag om 22:00 Paramaribo-tijd is niet "te laat" (server draait UTC).
4. Subscription **gepauzeerd/gestopt of halverwege de maand gestart** → telt niet / telt vanaf startmaand mee in MRR.
5. **Lege workspace** (eerste login) → elk scherm toont een lege staat met een knop om het eerste item toe te voegen, geen crash.

---

## File Structure

```
cockpit/
  supabase/migrations/0001_init.sql        schema, enums, RLS
  src/lib/money.ts                          Money, convert, sumMoney, formatMoney
  src/lib/forecast.ts                       projectedIncome, realizedIncome
  src/lib/mrr.ts                            mrr
  src/lib/today.ts                          todayItems
  src/lib/funnel.ts                         funnel, goalProgress
  src/lib/types.ts                          gedeelde domeintypes
  src/lib/supabase/{server,client}.ts       Supabase clients
  src/data/*.ts                             queries + server actions per entiteit
  src/integrations/{github,vercel}.ts       externe status
  src/app/(app)/{vandaag,pipeline,outreach,projecten,financien,koppelingen}/page.tsx
  src/app/login/page.tsx
  src/components/...                        kaarten, kanban, quick-add
  tests/lib/*.test.ts, tests/integrations/*.test.ts, e2e/smoke.spec.ts
```

---

### Task 1: Project, schema en login

**Files:**
- Create: `cockpit/` (create-next-app, TS, Tailwind, App Router, `src/`), `supabase/migrations/0001_init.sql`, `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/middleware.ts`, `src/app/login/page.tsx`, `src/lib/types.ts`, `vitest.config.ts`
- Test: `e2e/smoke.spec.ts`

**Interfaces:**
- Produces: tabellen `workspaces, workspace_members, contacts, deals, touchpoints, projects, payments, subscriptions, fx_rates, goals, routine_checks, notes`; enums `deal_stage, project_stage, service_type, channel, currency ('SRD','USD'), payment_type ('aanbetaling','eindbetaling','maandelijks'), payment_status ('verwacht','ontvangen'), subscription_status ('actief','gepauzeerd','gestopt')`. Geldkolommen `amount_cents bigint` + `currency`.
- Produces: `createServerSupabase(): SupabaseClient`, `getWorkspaceId(): Promise<string>` (maakt bij eerste login een workspace + membership aan).
- Produces in `types.ts`: `Currency`, `DealStage`, `ProjectStage`, `Channel`, `ServiceType`, en row-types `Deal, Contact, Touchpoint, Project, Payment, Subscription, FxRate, Goal, Note`.

Kolommen per tabel volgen spec §7 "Datamodel" + `deals.next_action text, deals.next_action_date date, deals.probability int check 0..100, deals.expected_close date`; `subscriptions(contact_id, project_id, plan text, amount_cents, currency, start_date, status)`; `fx_rates(date, usd_to_srd numeric(12,4))`; `goals(title, target int, current int, deadline)`; `routine_checks(date, done bool)`; `notes(body, contact_id null)`.

- [ ] **Step 1:** Scaffold Next.js-app, installeer `@supabase/ssr @supabase/supabase-js date-fns date-fns-tz`, dev: `vitest @playwright/test`; init shadcn/ui.
- [ ] **Step 2:** Schrijf `0001_init.sql` met tabellen, enums, `workspace_id` op elke tabel en RLS-policy `workspace_id in (select workspace_id from workspace_members where user_id = auth.uid())`.
- [ ] **Step 3:** Pas migratie toe op een Supabase dev-project (CLI `supabase db push` of Supabase MCP `apply_migration`). Verwacht: geen fouten; `get_advisors` security meldt geen tabel zonder RLS.
- [ ] **Step 4:** Magic-link login + middleware die niet-ingelogde gebruikers naar `/login` stuurt.
- [ ] **Step 5: Smoke-test** `e2e/smoke.spec.ts`: `test('niet ingelogd → login')` — bezoek `/vandaag`, verwacht URL `/login` en tekst "Inloggen".
- [ ] **Step 6:** Run `npx playwright test --trace off` → PASS.
- [ ] **Step 7:** Commit `feat: project, schema en login`.

---

### Task 2: Geld en valuta

**Files:** Create `src/lib/money.ts`; Test `tests/lib/money.test.ts`

**Interfaces:**
- Produces:
  - `type Money = { cents: number; currency: Currency }`
  - `convert(m: Money, to: Currency, usdToSrd: number | null): Money | null` — `null` als conversie nodig is en koers ontbreekt.
  - `sumMoney(items: Money[], to: Currency, usdToSrd: number | null): { total: Money | null; perCurrency: Record<Currency, number> }`
  - `formatMoney(m: Money): string` — `nl-SR`-notatie: `"SRD 1.250,00"`, `"USD 40,00"`.
  - `latestRate(rates: FxRate[], onDate: Date): number | null`

- [ ] **Step 1: Failing tests**
```ts
test('USD→SRD', () => expect(convert({cents:1000,currency:'USD'},'SRD',36.5)).toEqual({cents:36500,currency:'SRD'}))
test('zelfde valuta zonder koers', () => expect(convert({cents:5,currency:'SRD'},'SRD',null)).toEqual({cents:5,currency:'SRD'}))
test('ontbrekende koers → null', () => expect(convert({cents:1,currency:'USD'},'SRD',null)).toBeNull())
test('sum zonder koers houdt per valuta bij', () => {
  const r = sumMoney([{cents:100,currency:'USD'},{cents:200,currency:'SRD'}],'SRD',null)
  expect(r.total).toBeNull(); expect(r.perCurrency).toEqual({USD:100,SRD:200}) })
test('afronding naar hele centen', () => expect(convert({cents:333,currency:'SRD'},'USD',36.5)!.cents).toBe(9))
test('format', () => expect(formatMoney({cents:125000,currency:'SRD'})).toBe('SRD 1.250,00'))
test('latestRate pakt meest recente ≤ datum', () => expect(latestRate([{date:'2026-12-01',usd_to_srd:36},{date:'2026-12-10',usd_to_srd:37},{date:'2026-12-20',usd_to_srd:38}] as FxRate[], new Date('2026-12-11'))).toBe(37))
```
- [ ] **Step 2:** `npx vitest run tests/lib/money.test.ts` → FAIL (module ontbreekt).
- [ ] **Step 3:** Implementeer; afronding `Math.round`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: geld en valuta`.

---

### Task 3: Prognose, gerealiseerd en MRR

**Files:** Create `src/lib/forecast.ts`, `src/lib/mrr.ts`; Test `tests/lib/forecast.test.ts`, `tests/lib/mrr.test.ts`

**Interfaces:**
- Consumes: `Money, sumMoney, convert` (Task 2).
- Produces:
  - `type Period = { start: Date; end: Date }` (inclusief)
  - `mrr(subs: Subscription[], asOf: Date, to: Currency, rate: number|null): { total: Money|null; perCurrency: Record<Currency,number> }` — alleen `status='actief'` en `start_date ≤ asOf`.
  - `projectedIncome(input: { deals: Deal[]; payments: Payment[]; subs: Subscription[]; period: Period; to: Currency; rate: number|null }): { total: Money|null; perCurrency: Record<Currency,number>; parts: { pipeline: number; expected: number; recurring: number } }` — formule uit Global Constraints; pipeline = deals niet `gewonnen/verloren` met `expected_close` in periode; recurring = per actieve sub × aantal kalendermaanden in periode vanaf max(start_date, period.start). `parts` in doelvaluta-centen (0 als koers ontbreekt en conversie nodig is).
  - `realizedIncome(payments: Payment[], period: Period, to: Currency, rate: number|null)` — `status='ontvangen'` met datum in periode; zelfde returnvorm als `mrr`.

- [ ] **Step 1: Failing tests**
```ts
// mrr
test('alleen actieve subs', ...)      // actief 50 USD + gepauzeerd 30 USD → USD 50
test('start na asOf telt niet', ...)  // start 2027-01-01, asOf 2026-12-11 → 0
// projectedIncome, periode december 2026, koers 36
test('deal 1000 USD × 50% sluit 20-12 → pipeline 500 USD', ...)
test('gewonnen/verloren deals tellen niet in pipeline', ...)
test('verwachte payment telt, ontvangen niet', ...)
test('sub gestart 15 nov, periode dec–feb → 3 maanden recurring', ...)
test('gemengd zonder koers → total null, perCurrency gevuld', ...)
// realizedIncome
test('alleen ontvangen binnen periode', ...)
```
(Elke test met concrete getallen als in de commentaren; assert op `total.cents` of `perCurrency`.)
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementeer. **Step 4:** Run → PASS. **Step 5:** Commit `feat: prognose en MRR`.

---

### Task 4: Vandaag-lijst, funnel en doelen

**Files:** Create `src/lib/today.ts`, `src/lib/funnel.ts`; Test `tests/lib/today.test.ts`, `tests/lib/funnel.test.ts`

**Interfaces:**
- Produces:
  - `type TodayItem = { kind: 'followup'|'geen_stap'|'deadline'; title: string; detail: string; overdue: boolean; href: string }`
  - `todayItems(deals: (Deal & {contact_name: string})[], projects: Project[], now: Date, tz = 'America/Paramaribo'): TodayItem[]` — follow-up als `next_action_date ≤ vandaag(tz)`, `overdue` als `< vandaag`; `geen_stap` voor open deal zonder datum (overdue=true); `deadline` voor projecten niet `live/onderhoud` met deadline binnen 7 dagen. Sortering: overdue eerst, dan datum oplopend. `detail` voor offerte-fase: `"Offerte verstuurd, al N dagen geen reactie"` (N = dagen sinds laatste touchpoint-out, meegegeven als `deal.last_touch_at`).
  - `funnel(deals: Deal[], touchpointCount: number, sinceDays = 90): { interacties: number; gesprek: number; offerte: number; gewonnen: number }` — cumulatief: een deal in `offerte` telt ook bij `gesprek`.
  - `goalProgress(g: Goal): { pct: number; onSchedule: boolean }` — `onSchedule` als pct ≥ verstreken-tijd-pct sinds `created_at`.

- [ ] **Step 1: Failing tests** — o.a.:
```ts
test('22:00 Paramaribo voor vandaag is niet overdue', () => {
  const now = new Date('2026-12-12T01:00:00Z') // 11 dec 22:00 SRT
  const [i] = todayItems([deal({next_action_date:'2026-12-11'})], [], now)
  expect(i.overdue).toBe(false) })
test('open deal zonder datum → geen_stap, overdue', ...)
test('gewonnen deal zonder datum verschijnt niet', ...)
test('overdue eerst gesorteerd', ...)
test('project live met deadline morgen verschijnt niet', ...)
test('funnel cumulatief', ...) // 2 gesprek, 1 offerte, 1 gewonnen → gesprek 4, offerte 2, gewonnen 1
test('goalProgress 50% op helft looptijd → onSchedule', ...)
```
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementeer (date-fns-tz `toZonedTime`). **Step 4:** PASS. **Step 5:** Commit `feat: vandaag, funnel, doelen`.

---

### Task 5: Data-laag en server actions

**Files:** Create `src/data/{contacts,deals,touchpoints,projects,payments,subscriptions,fx,goals,notes,routine}.ts`; Test `tests/data/validation.test.ts`

**Interfaces:**
- Consumes: `createServerSupabase, getWorkspaceId` (Task 1).
- Produces per entiteit: `list<X>(filters?)`, `create<X>(input)`, `update<X>(id, patch)` als server actions (`'use server'`), invoer gevalideerd met zod-schema's geëxporteerd als `<X>Input`. Speciaal:
  - `quickAddLead(input: { name: string; phone?: string; channel: Channel }): Promise<{ dealId: string }>` — maakt contact + deal (`stage='nieuw'`, `next_action='Eerste bericht sturen'`, `next_action_date=vandaag`) in één call.
  - `logTouchpoint(input: { contactId: string; channel: Channel; direction: 'in'|'uit'; note?: string; replied?: boolean; nextActionDate?: string })` — werkt ook deal `next_action_date` bij als meegegeven; `uit` in fase `nieuw` → fase `benaderd`.
  - `moveDeal(id: string, stage: DealStage)`; bij `gewonnen` wordt automatisch een `projects`-rij (`stage='intake'`) aangemaakt.
  - `getDashboardData(): Promise<{ deals: (Deal & { contact_name: string; last_touch_at: string | null })[]; projects; payments; subs; rates; goals; routine; notes; touchpointCount }>`

- [ ] **Step 1: Failing tests** op zod-schema's: `QuickAddLeadInput` weigert lege naam; accepteert alleen naam+kanaal; bedrag negatief geweigerd; valuta buiten SRD/USD geweigerd.
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer schema's + actions. **Step 4:** PASS; daarnaast handmatig via een testpagina: `quickAddLead` → rij in `contacts` en `deals` met eigen `workspace_id`.
- [ ] **Step 5:** Commit `feat: data-laag`.

---

### Task 6: App-shell en Pipeline

**Files:** Create `src/app/(app)/layout.tsx` (zijbalk desktop / onderbalk mobiel; navy/goud tokens in `tailwind.config`), `src/app/(app)/pipeline/page.tsx`, `src/components/pipeline/{Kanban,DealCard,QuickAddLead}.tsx`; Test `e2e/pipeline.spec.ts`

**Interfaces:** Consumes `listDeals, quickAddLead, moveDeal` (Task 5).

- Kanban met kolommen in vaste fasevolgorde; kaart toont naam, dienst, waarde (`formatMoney`), volgende actie + datum (rood als overdue). Verplaatsen via drag én via een fase-dropdown (mobiel). Filter op kanaal en branche. `QuickAddLead`: zwevende "+"-knop → sheet met naam, telefoon, kanaal.
- [ ] **Step 1: Failing e2e** (ingelogde testgebruiker via Supabase admin-magic-link in `e2e/auth.setup.ts`):
  - `test('lege staat')` → tekst "Nog geen leads" en knop "Eerste lead toevoegen".
  - `test('lead toevoegen op 375px')` → viewport 375×812, vul naam + kanaal, opslaan; kaart verschijnt in kolom "Nieuw".
  - `test('fase wijzigen via dropdown')` → naar "Benaderd"; na reload nog daar.
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer. **Step 4:** `npx playwright test e2e/pipeline.spec.ts --trace off` → PASS. **Step 5:** Commit `feat: pipeline`.

---

### Task 7: Outreach

**Files:** Create `src/app/(app)/outreach/page.tsx`, `src/components/outreach/{TouchpointList,LogTouchpoint,ChannelStats}.tsx`, `src/lib/outreach.ts`; Test `tests/lib/outreach.test.ts`, `e2e/outreach.spec.ts`

**Interfaces:**
- Consumes: `logTouchpoint`, `listTouchpoints` (Task 5).
- Produces: `responseRateByChannel(tps: Touchpoint[]): Record<Channel, { sent: number; replied: number; rate: number }>` — alleen `direction='uit'`; `rate` 0 als `sent` 0.

- [ ] **Step 1: Failing tests:** `responseRateByChannel` — 4 uit whatsapp waarvan 1 replied → rate 0.25; inkomende tellen niet; kanaal zonder berichten → rate 0. E2E: contactmoment loggen met kanaal + "volgende actie over 3 dagen" → deal krijgt die datum.
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer. **Step 4:** PASS. **Step 5:** Commit `feat: outreach`.

---

### Task 8: Projecten + GitHub/Vercel

**Files:** Create `src/integrations/github.ts`, `src/integrations/vercel.ts`, `src/app/(app)/projecten/page.tsx`, `src/components/projects/ProjectCard.tsx`, `src/app/(app)/koppelingen/page.tsx`; Test `tests/integrations/github.test.ts`, `tests/integrations/vercel.test.ts`

**Interfaces:**
- Produces:
  - `getRepoStatus(repo: string /* "owner/name" */, token = process.env.GITHUB_TOKEN): Promise<{ ok: true; lastCommitAt: string; lastCommitMsg: string; openIssues: number } | { ok: false; reason: 'geen_token'|'niet_gevonden'|'fout' }>` — `GET /repos/{repo}` (open_issues_count) + `GET /repos/{repo}/commits?per_page=1`.
  - `getLatestDeployment(projectId: string, token = process.env.VERCEL_TOKEN): Promise<{ ok: true; state: 'READY'|'ERROR'|'BUILDING'|'QUEUED'|'CANCELED'; url: string; createdAt: string } | { ok: false; reason: 'geen_token'|'niet_gevonden'|'fout' }>` — `GET https://api.vercel.com/v6/deployments?projectId=…&limit=1`.
  - Beide gecachet met `fetch(..., { next: { revalidate: 300 } })`.

- [ ] **Step 1: Failing tests** met gemockte `fetch`: succes-mapping; 404 → `niet_gevonden`; geen token → `geen_token` zonder fetch-call; netwerkfout → `fout` (nooit throw).
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer clients; Projecten-kanban per projectfase met kaart: klant, type, deadline (rood < 3 dagen), GitHub-regel, Vercel-badge (groen READY, rood ERROR) en live-URL. Koppelingen-pagina toont per integratie "verbonden / geen token".
- [ ] **Step 4:** PASS + handmatig: een echt repo/project koppelen toont status. **Step 5:** Commit `feat: projecten met GitHub en Vercel`.

---

### Task 9: Financiën en abonnementen

**Files:** Create `src/app/(app)/financien/page.tsx`, `src/components/finance/{IncomeChart,PaymentList,SubscriptionList,FxRateForm}.tsx`; Test `e2e/financien.spec.ts`

**Interfaces:** Consumes `projectedIncome, realizedIncome, mrr, latestRate, formatMoney` (Tasks 2–3), CRUD-actions payments/subscriptions/fx (Task 5).

- Toggle rapportagevaluta SRD/USD (default SRD, onthouden in cookie). Per maand (laatste 6 + komende 3) staafgrafiek verwacht vs. gerealiseerd; MRR-tegel; lijst openstaande verwachte betalingen; abonnementen (toevoegen, pauzeren, stoppen); koersformulier.
- [ ] **Step 1: Failing e2e:** zonder koers en met USD+SRD-data → melding "Stel een wisselkoers in" en bedragen per valuta; na koers 36 invoeren → één totaal. Abonnement pauzeren → MRR daalt.
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer (grafiek: recharts). **Step 4:** PASS. **Step 5:** Commit `feat: financien en abonnementen`.

---

### Task 10: Vandaag (bento) + weekritme + snel vastleggen

**Files:** Create `src/app/(app)/vandaag/page.tsx`, `src/components/today/{TodayList,RevenueCard,FunnelCard,GoalsCard,WeekRhythm,OpenDealsCard,QuickNote}.tsx`; Test `e2e/vandaag.spec.ts`

**Interfaces:** Consumes `getDashboardData` (Task 5), `todayItems, funnel, goalProgress` (Task 4), `realizedIncome, mrr` (Task 3).

- Raster: desktop 4 kolommen, mobiel 1. Kaarten: Vandaag doen (rode stip = overdue, link naar deal), Omzet deze maand (gerealiseerd vs. maanddoel uit `goals` met titel "Omzet"), Funnel 90 dagen, Doelen, Weekritme (ma–zo, vandaag gouden rand, klik = afvinken in `routine_checks`), Open deals (aantal + namen in `offerte`), Snel vastleggen (één veld → `notes`). De AI-vraagbalk komt in fase 2; geen placeholder tonen.
- [ ] **Step 1: Failing e2e:** lege workspace → elke kaart toont lege staat, geen fout; met een overdue deal → eerste item heeft rode stip; weekritme vandaag afvinken blijft na reload; notitie opslaan verschijnt in lijst.
- [ ] **Step 2:** FAIL. **Step 3:** Implementeer; `/` redirect naar `/vandaag`. **Step 4:** PASS. **Step 5:** Commit `feat: vandaag-scherm`.

---

### Task 11: Live op Vercel

**Files:** Create `README.md` (setup: env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GITHUB_TOKEN`, `VERCEL_TOKEN`), `.env.example`

- [ ] **Step 1:** `npm run build` → geen fouten; `npx vitest run` en `npx playwright test --trace off` → alles PASS.
- [ ] **Step 2:** Deploy naar Vercel (preview) met env vars; Supabase Auth redirect-URL instellen op het Vercel-domein.
- [ ] **Step 3:** Handmatige check op telefoon: inloggen, lead toevoegen in ≤ 15 s, Vandaag toont hem.
- [ ] **Step 4:** Commit `chore: deploy-setup`.
