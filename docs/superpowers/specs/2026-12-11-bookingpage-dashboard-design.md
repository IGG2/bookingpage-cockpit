# Ontwerp: Bedrijfsdashboard bookingpage.sr ("Cockpit")

Datum: 2026-12-11 · Status: goedgekeurd (wijzigingen voorbehouden)

## 1. Doel en waarom

bookingpage.sr bouwt booking-, bestel- en reserveringspagina's, webshops en websites voor
kleine ondernemers (kapsalons, nagelstylisten, coaches, enz.). De oprichter wil één scherm
waarop hij elke dag ziet wat er in het bedrijf speelt: berichten, prospects, outreach,
lopende bouwopdrachten en geld. Nu loopt acquisitie handmatig via WhatsApp; binnenkort komt
een offensief via social kanalen. Het dashboard moet dus vooral **opvolging** borgen en
meegroeien naar meerdere kanalen.

Strategisch doel (tweede orde): het systeem later als product "Klantcockpit" aan eigen
klanten verkopen. USP: niet alleen een website, maar ook het systeem erachter. Daarom
wordt de opzet vanaf dag één multi-tenant-klaar (een `workspace_id` op elke tabel), maar
in v1 is er maar één gebruiker.

## 2. Doelen

- Dagelijks overzicht ("Vandaag"-scherm): wat moet ik vandaag opvolgen, wat brandt er.
- Prospectlijsten + pipeline met fasen en volgende actie per lead.
- Outreach-tracker: elk contactmoment (kanaal, datum, reactie), met follow-up-herinneringen.
- Projectstatus per opdracht, gekoppeld aan GitHub-repo en Vercel-deployment.
- Inkomsten: geprojecteerd (pipeline × kans + getekende opdrachten + terugkerend onderhoud)
  vs. gerealiseerd (ontvangen betalingen).
- Kerncijfers: leads per kanaal, conversie per fase, gemiddelde dealwaarde, doorlooptijd
  per project, MRR uit onderhoud/hosting.
- Eén inbox voor alle berichten (via Chatwoot), met AI-samenvatting en antwoordvoorstel.
- Koppelingen: GitHub, Vercel, Gmail/mail, Chatwoot (WhatsApp/IG/FB/mail), OpenAI of Claude.

## 3. Geen doelen (v1)

- Geen eigen inbox-engine bouwen (dat doet Chatwoot).
- Geen boekhouding/facturatie-pakket; alleen bedragen en status registreren.
- Geen meerdere gebruikers/rollen in v1 (wel voorbereid).
- Geen massale geautomatiseerde koude WhatsApp-berichten.

## 4. Anti-doelen (mislukt, ook als het technisch werkt)

- Het dashboard kost meer tijd om bij te houden dan het oplevert. Invoer van een lead of
  contactmoment moet in < 15 seconden kunnen, ook op mobiel.
- Leads vallen alsnog tussen wal en schip: elke actieve lead heeft altijd een volgende
  actie met datum, anders staat hij rood op "Vandaag".
- WhatsApp-nummer wordt geblokkeerd door spamachtig gebruik van de API.

## 5. Randvoorwaarden

- Mobiel-eerst: de oprichter werkt veel vanaf de telefoon (WhatsApp).
- Lage vaste kosten: Vercel (hobby/pro), Supabase (free → pro), Chatwoot self-hosted op een
  goedkope VPS (~$5–10/m), AI per gebruik.
- Valuta: SRD en USD naast elkaar. Elk bedrag wordt opgeslagen in de valuta van de klant;
  rapportage toont beide en een totaal in een gekozen rapportagevaluta via een handmatig
  in te stellen wisselkoers (tabel `fx_rates`, datum + koers USD→SRD).
- Taal van de interface: Nederlands.
- WhatsApp Business Platform vereist geverifieerd Meta Business-account en goedgekeurde
  templates voor berichten buiten het 24-uursvenster.

## 6. Aanpakken (overwogen)

| | Aanpak | Voordeel | Nadeel |
|---|---|---|---|
| A | Alles zelf bouwen | Volledig eigendom, verkoopbaar | Inbox voor WA/IG/FB zelf bouwen = maanden werk |
| B | Bestaande SaaS koppelen (HubSpot + respond.io + Notion) | Snel live | Maandkosten, versnipperd, niets eigens |
| **C** | **Eigen dashboard + Chatwoot als inbox** | **Moeilijkste koppelingen kant-en-klaar, blijft eigen, verkoopbaar** | **Chatwoot zelf hosten** |

**Gekozen: C** (door de oprichter, op advies).

## 7. Hoe (besloten)

- **Frontend + API:** Next.js (App Router, TypeScript) op Vercel.
- **Database + auth:** Supabase (Postgres, Row Level Security, magic-link login).
- **Inbox:** Chatwoot (self-hosted), kanalen WhatsApp Cloud API, Instagram, Facebook, e-mail.
  Dashboard leest gesprekken via Chatwoot API en ontvangt webhooks
  (`message_created`, `conversation_created`) → koppelt aan lead/klant op telefoonnummer/e-mail.
- **AI:** één AI-laag (OpenAI of Claude via API) voor: berichtsamenvatting, antwoordvoorstel,
  lead-score, dagelijkse briefing. Provider is verwisselbaar.
- **GitHub:** per project een repo-koppeling; toon laatste commit, open issues.
- **Vercel:** per project; toon laatste deployment-status en live-URL.

### Datamodel (kern)

- `contacts` — naam, bedrijf, branche, telefoon, e-mail, IG-handle, bron-kanaal.
- `deals` — contact, dienst (booking/bestel/reservering/webshop/website), waarde, valuta,
  fase, kans %, volgende actie + datum, verwachte sluitdatum.
  Fasen: Nieuw → Benaderd → Gesprek → Offerte → Gewonnen / Verloren.
- `touchpoints` — contact, kanaal (WhatsApp/IG/FB/TikTok/mail/telefoon/persoonlijk),
  richting (in/uit), datum, notitie, reactie ja/nee.
- `projects` — deal, type, fase (Intake → Design → Bouw → Review klant → Live → Onderhoud),
  deadline, github_repo, vercel_project, live_url.
- `payments` — project, bedrag, valuta, type (aanbetaling/eindbetaling/maandelijks), status
  (verwacht/ontvangen), datum.
- `conversations` — spiegel van Chatwoot-gesprek + AI-samenvatting, gekoppeld aan contact.

### Schermen

1. **Vandaag** — follow-ups die vandaag/te laat zijn, nieuwe berichten, projecten met
   deadline deze week, inkomsten deze maand (verwacht vs. binnen), AI-briefing.
2. **Inbox** — gesprekken uit Chatwoot met samenvatting en antwoordvoorstel; link naar
   Chatwoot om te antwoorden.
3. **Pipeline** — kanban per fase, snel toevoegen, filter op kanaal/branche.
4. **Outreach** — lijst/campagnes, contactmomenten, reactiepercentage per kanaal.
5. **Projecten** — kanban per bouwfase met GitHub/Vercel-status.
6. **Financiën** — verwacht vs. gerealiseerd per maand, MRR, openstaande betalingen.
7. **Cijfers** — conversie per fase, leads per kanaal, doorlooptijd, dealwaarde.
8. **Koppelingen** — status en instellingen van elke integratie.

### Visuele richting (referentie aangeleverd door de oprichter)

De oprichter deelde een voorbeeld-dashboard (een kaartenraster in een "bento"-stijl) als
inspiratie. Daaruit overnemen, in een eigen huisstijl van bookingpage.sr (dus niet gekopieerd):
- **Lichte kaarten in een raster** op een rustige achtergrond, met een donkere hoofdkleur en
  één warme accentkleur voor highlights en voortgang.
- **Vraagbalk bovenaan** ("Vraag me iets…"): een AI-assistent die de eigen data kent
  ("welke leads heb ik deze week niet opgevolgd?").
- **Kaart "Vandaag doen"**: follow-ups met een rode stip als ze te laat zijn ("Offerte
  verstuurd, al 4 dagen geen reactie").
- **Omzet deze maand** met een voortgangsbalk naar het maanddoel.
- **Funnel**: interacties → gesprek → offerte → gewonnen.
- **Doelen** met voortgang (bijv. aantal klanten dit kwartaal, volgers per kanaal).
- **Weekritme**: vinkjes per dag voor de dagelijkse outreach- en contentroutine.
- **Open deals**: het aantal, met de namen van de deals die wachten.
- **Volgers en interacties per social kanaal** (fase 3).
- **Snel vastleggen**: één invoerveld om een beslissing, idee of klantfeit te noteren.

Gevolg voor het datamodel: extra tabellen `goals` (doel, streefwaarde, deadline),
`routine_checks` (datum, afgevinkt) en `notes` (snel vastgelegd, eventueel gekoppeld aan
een contact).

### Fasering

- **Fase 1 (MVP):** auth, contacts/deals/touchpoints/projects/payments/goals/notes,
  bento-"Vandaag"-scherm met de kaarten uit de visuele richting, schermen
  Pipeline, Outreach, Projecten, Financiën; GitHub + Vercel-koppeling.
- **Fase 2:** Chatwoot (WhatsApp + mail) + Inbox-scherm + AI-samenvatting/briefing.
- **Fase 3:** Instagram/Facebook/TikTok via Chatwoot, campagnecijfers, Cijfers-scherm.

## 8. Calls van de assistent (corrigeerbaar)

- Fasen van pipeline en projecten zoals hierboven.
- "Geprojecteerd inkomen" = Σ(open deals × kans %) + verwachte betalingen van lopende projecten
  + MRR × resterende maanden in de periode.
- Chatwoot draait op een aparte VPS (bijv. Hetzner/DigitalOcean), niet op Vercel.
- Antwoorden verstuur je in v1 vanuit Chatwoot, niet vanuit het dashboard.

## 9. Overgelaten aan de bouwer

- Componentbibliotheek (bijv. shadcn/ui) en grafieken.
- Exacte RLS-policies, webhook-beveiliging (signature check), achtergrondtaken.

## 10. Besluiten van de oprichter

1. Afrekenen in **SRD en USD** (zie randvoorwaarden).
2. **Vaste maandelijkse inkomsten** voor onderhoud en hosting worden standaard. Extra tabel
   `subscriptions` (contact/project, plan, bedrag, valuta, startdatum, status
   actief/gepauzeerd/gestopt). MRR en "verwachte maandbetalingen" worden hieruit afgeleid;
   ontvangen maandbetalingen landen in `payments` met type `maandelijks`.
