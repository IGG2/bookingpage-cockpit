# Cockpit — bedrijfsdashboard bookingpage.sr

Dagelijks overzicht met opdrachten, pipeline, outreach, projecten met GitHub- en Vercel-status
en financiën in SRD en USD met vaste maandinkomsten (MRR).

Ontwerp: `docs/superpowers/specs/` · Bouwplan: `docs/superpowers/plans/`

## Meteen proberen (demo, zonder account)

```bash
npm ci
COCKPIT_DEMO=1 npm run dev
```

Open http://localhost:3000 — voorbeelddata, niets wordt opgeslagen.

## Live zetten

1. **Supabase**: maak een (gratis) project op supabase.com en voer de migraties uit
   `supabase/migrations/` uit **op volgorde van bestandsnaam**:
   `20261211173019_init.sql` → `20261211173029_tasks.sql` → `20261211174705_rpc_grants.sql`
   → `20261211184111_prospect_import.sql`.
   Met de CLI: `supabase db push`. De versienummers zijn gelijk aan de historie van de live
   database, dus de CLI slaat migraties over die daar al zijn uitgevoerd.
2. **Auth**: Supabase → Authentication → URL Configuration: zet *Site URL* op je
   Vercel-domein en voeg `https://<jouw-domein>/auth/callback` toe aan *Redirect URLs*.
3. **Vercel**: importeer deze repo, zet de variabelen uit `.env.example`
   (laat `COCKPIT_DEMO` leeg) en deploy.
4. **Tokens (optioneel)**:
   - `GITHUB_TOKEN`: fine-grained token met *read-only* toegang tot je klant-repo's (Contents + Issues + Metadata).
   - `VERCEL_TOKEN`: Vercel → Account Settings → Tokens. Bij een team ook `VERCEL_TEAM_ID`.
5. Log in met je e-mail (magic link). Bij de eerste login wordt je workspace aangemaakt.

## Prospects en pipeline

Cockpit is de centrale bron voor prospects. Via **Pipeline → Prospects importeren (Excel)** lees je een
`.xlsx` in (max. 1 MB, max. 1000 rijen). Cockpit gebruikt het tabblad **Prospects** (kolommen o.a. `ID`,
`Status`, `Prospect`, `WhatsApp`, `Prioriteit`, `Volgende actie`, `Opvolgen op`, `Aanhaakpunt / pitch-hoek`)
en negeert andere tabbladen. Eerst zie je een voorvertoning met **nieuw**, **bestaand** en **ongeldig**
(met rijnummer en reden); pas na bevestigen wordt geïmporteerd, in één keer of helemaal niet.

- Status → fase: *Benaderd* → Benaderd, *Nog te benaderen* → Nieuw, *Afgewezen* → Verloren.
- Ontdubbelen op genormaliseerd WhatsApp-nummer (`+597…`), daarna op het ID. Een herimport voegt alleen
  nieuwe prospects toe; bestaande fase, volgende actie en datum blijven zoals in Cockpit, alleen lege
  bronvelden worden aangevuld. Ook **Lead toevoegen** herkent een bekend nummer.
- **Vandaag toegevoegd** en **Vandaag gewonnen** (kalender van Paramaribo) staan bovenaan de pipeline en op Vandaag.
- **WhatsApp-bericht klaarzetten** op een kaart zet een bewerkbaar bericht klaar en opent WhatsApp. Je drukt
  daar zelf op Verzenden; Cockpit legt niets automatisch vast. Leg het daarna vast met
  **Verstuurd? Contactmoment vastleggen** (de gewone outreach-log).

Fictieve testbestanden: `tests/fixtures/prospects-fictief*.xlsx` (opnieuw maken met
`python3 tests/fixtures/make_prospect_fixtures.py`).

### Klantnotities

Open in **Pipeline** een **Klantkaart** en kies **Notities**. Schrijf een interne notitie en kies
**Notitie opslaan**. Eerdere notities staan er met datum en tijd, nieuwste bovenaan.
Andere deals voor dezelfde klant tonen dezelfde notities. Algemene notities schrijf je op **Vandaag**.

### Offertes en Pricing

**Pricing** beheert de standaardprijzen in SRD. Bewerk per pakket de naam, agenda’s, het omzetdashboard,
WhatsApp-herinneringen en de eenmalige en maandelijkse prijs. Voeg vaste extra’s of opties op aanvraag toe.
Een eigen prijslijst voor een klant blijft los van latere standaardwijzigingen tot je **Standaardprijzen herstellen** kiest.
In de offerte kun je ook alleen voor die versie een totaalprijs afspreken.

Open **Offertes → Nieuwe offerte** of **Bookingpage-offerte** op de klantkaart. Met **Concept opslaan**
bewaar je de tekst en de bedragen van die versie. Gebruik **Open WhatsApp**, **Open e-mail**, kopiëren of PDF.
Een klik op een deellink opent alleen de bijbehorende app. Bevestig het kanaal en de verzenddatum na het versturen.
Gebruik **Extra verzending registreren** voor een tweede kanaal bij dezelfde offerte. De waarde telt één keer mee.

Gebruik **Verzending registreren** voor een offerte die buiten Cockpit is opgesteld. Vul een unieke referentie per deal,
datum, kanaal, valuta, bedragen en eventueel de documentlink of tekst in. Er is geen automatische import van een
mailbox of WhatsApp-geschiedenis. **Te controleren** toont aanwijzingen uit klantkaarten, gesprekken en offertelinks.
Alleen bevestigde verzendingen verschijnen in **Verstuurd**. Markeer achterhaalde versies als **Vervangen**.

Het dashboard splitst de geselecteerde open en geaccepteerde offertes per valuta uit naar inrichting en maandbedrag.
**Inkomsten** telt ontvangen betalingen en actieve abonnementen uit Financiën voor deals met verstuurde offertes.
De offertestatus boekt geen betaling en maakt geen abonnement aan. De bestaande afgeschermde notitieopslag bewaart
versies van prijzen, offertes en verzendingen apart van de vrije klantnotities. Er is geen databasemigratie nodig.

### Dagelijkse prospect-intake (Claude)

Een geplande Claude-taak kan elke ochtend maximaal 10 geverifieerde prospects toevoegen via `POST /api/prospect-intake`.
Die komen onder **Nieuw**, met bron, controledatum, passende dienst en aanleiding. De sleutel (alleen toevoegen,
één werkruimte, intrekbaar, atomair te roteren) maak je aan in **Koppelingen** en zet je bij voorkeur als
Network Secret in een aparte Claude-omgeving. Op de Pipeline-kaart kies je per prospect het kanaal
(WhatsApp, e-mail, bellen, Instagram of een eigen instructie) en bewaar je de aanpak. Openen en verzenden doe je zelf.
Het contactmoment leg je apart vast. Zie [docs/prospect-intake.md](docs/prospect-intake.md) en
[docs/claude-schedule-prospecting.md](docs/claude-schedule-prospecting.md).

### OpenAI voor contactconcepten

Stel in Vercel `OPENAI_WORKSPACE_ID` in op de Cockpit-werkruimte die de verbinding mag gebruiken.
Cockpit gebruikt OpenAI via Vercel AI Gateway met het OIDC-projecttoken. Met `OPENAI_API_KEY`
kan het ook via je eigen OpenAI-project. Controleer de verbinding in **Koppelingen → OpenAI**.
Bij een WhatsApp- of e-mailconcept gebruikt OpenAI de bedrijfsnaam, dienst en opgeslagen aanpak.
Je kiest zelf welk concept je gebruikt en verstuurt het via je gekozen kanaal.
Gelijktijdigheid (intrekking/rotatie tijdens een intake, daglimiet) controleer je op een wegwerp-Postgres met
`PGHOST=… PGPORT=… PGUSER=postgres scripts/intake-concurrency-check.sh`.

## Opdrachten

Volg werk per status, werkgebied of project. De kaart op Vandaag toont opdrachten die te laat, geblokkeerd of vandaag gepland zijn. Projectkaarten linken door naar hun opdrachten en tonen hoeveel er zijn afgerond. De voortgang telt afgeronde opdrachten en gebruikt de kalender van Paramaribo voor deadlines.

Via **Opdrachten → Opdrachten importeren** kun je maximaal 200 opdrachten tegelijk toevoegen uit een JSON-bestand. Gebruik `version` met waarde `1` en een `tasks`-lijst. Elke opdracht heeft minimaal `import_key` (een vaste sleutel van kleine letters, cijfers, `/`, `_` en `-`), `title` en `workstream`. Optioneel zijn `status`, `priority`, `due_date` (JJJJ-MM-DD), `next_step` en `source_url`. Herimport met dezelfde sleutel behoudt de eerder ingevoerde opdracht en latere wijzigingen. Koppel geïmporteerde opdrachten via **Bewerken** aan een project.

### Dagelijkse AI-assistent

Open **Vandaag → AI-assistent** en kies 30, 60 of 120 minuten. Cockpit maakt het dagplan uit open
opdrachten, projectdeadlines, nieuwe reacties en geplande klantopvolging. Je opent acties rechtstreeks
of werkt een opdrachtstatus bij vanuit het plan. Geblokkeerde en wachtende opdrachten staan apart.

Activeer AI-advies voor de bestaande OpenAI-werkruimte met `COCKPIT_ASSISTANT_AI=1` in Vercel.
Een modelaanroep gebeurt via **Maak een aanpak met AI**. Alleen actienummers, categorieën, urgentie,
prioriteit en geschatte minuten worden meegestuurd. Demomodus geeft een voorbeeldadvies.

## Ontwikkelen

```bash
npm ci
npm run check                      # lint, types en unit/data/migratietests
npx playwright install chromium    # eenmalig lokaal; CI installeert systeembibliotheken
npm run test:e2e                   # desktop + mobiele demo-regressies
npm run build
```

Ontwikkelafspraken: [AGENTS.md](AGENTS.md), [development process](docs/engineering/development-process.md), [quality & security](docs/engineering/quality-security.md), [productstandaarden](docs/engineering/product-standards.md) en [implementatieroadmap](docs/engineering/implementation-roadmap.md). De GitHub Actions-workflow draait uitsluitend met fictieve demo-configuratie; productiechecks en goedkeuring blijven afzonderlijk.

Alle rekenlogica staat in `src/lib/` (pure functies, getest). Data via `src/data/`:
één `Repo`-interface met een Supabase- en een in-memory (demo) implementatie.

## Volgende fases

- **Fase 2**: Chatwoot-inbox (WhatsApp Cloud API + mail), AI-samenvattingen, AI-vraagbalk, dagbriefing.
- **Fase 3**: Instagram/Facebook/TikTok via Chatwoot, campagnecijfers, Cijfers-scherm.

### Template Studio
Via **Uitvoering → Templates**: versieerbare Booking-, Webshop- en Quotation-plannen, optionele Admin/Automation-uitbreidingen, fictieve interactieve flows, JSON-export en idempotente projectopdrachten. Zie [Template Studio](docs/engineering/template-studio.md). Dit maakt nog geen externe infrastructuur aan.
