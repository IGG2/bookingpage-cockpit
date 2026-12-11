# Prospect-import, dagelijks bijhouden en WhatsApp-openen — ontwerp

## Waarom
Cockpit wordt de centrale bron voor prospects (optie B). De bestaande Excel-prospectlijst gaat één keer
in de privéwerkruimte; daarna worden nieuwe prospects, opvolging en gewonnen deals in Cockpit bijgehouden.
Outreach blijft handmatig: Cockpit zet een WhatsApp-bericht klaar, de gebruiker drukt zelf op Verzenden
en legt daarna zelf het contactmoment vast.

## Doelen
- Excel-import in de gewone interface (Pipeline) met voorvertoning: nieuw / bestaand / ongeldig.
- Eerste import: tabblad **Prospects** (97 rijen). Het tabblad *Salons met boekingssysteem* is een andere
  doelgroep en wordt niet geïmporteerd.
- Atomair (alles of niets), herhaalbaar (geen dubbele contacten of deals), afgeschermd per werkruimte.
- Ontdubbelen op genormaliseerd WhatsApp-nummer (E.164), daarnaast op bron-ID (bv. `BP001`).
- Herimport overschrijft niets wat in Cockpit al is aangepast (fase, volgende actie, datum, velden).
- "Vandaag toegevoegd" en "vandaag gewonnen" op de kalender van Paramaribo.
- "Open in WhatsApp" met een bewerkbaar, passend klaargezet bericht; openen registreert niets.

## Niet-doelen
Automatisch leads zoeken, WhatsApp-API/automatisch verzenden, Chatwoot, AI-provider, import van het
salons-tabblad, wijzigen van live data in deze ronde.

## Aanpakken
1. **Gekozen: import via één database-functie (RPC) per werkruimte.** De server leest het Excel-bestand,
   valideert en stuurt de geldige rijen in één aanroep naar `import_prospects`, die in één transactie
   contacten en deals aanmaakt (RLS blijft gelden, security invoker, advisory lock per werkruimte).
   Atomair en veilig bij dubbel klikken of twee tabbladen.
2. Losse inserts vanuit de app — niet atomair; een halve import is niet te herstellen. Afgevallen.
3. Excel in de browser parsen en rijen meesturen — server moet de rijen toch opnieuw valideren; dubbel werk
   en minder controle. Afgevallen: het bestand gaat naar de server (max. 1 MB) en wordt daar gelezen.

## Mapping (Prospects-tabblad → Cockpit)
| Excel | Cockpit |
|---|---|
| Prospect | `contacts.name` |
| WhatsApp | `contacts.phone` (zoals ingevoerd) + `contacts.phone_e164` (genormaliseerd, uniek per werkruimte) |
| ID | `contacts.source_id` (uniek per werkruimte) |
| Branche, Locatie | `contacts.industry`, `contacts.location` |
| Prioriteit (A/B/C/D/X) | `contacts.priority` |
| Aanhaakpunt / pitch-hoek | `contacts.pitch` (interne notitie, niet de berichttekst) |
| Status, Detailfase, Laatste status / bewijs | `contacts.source_status`, `source_phase`, `source_note` |
| Status → fase | Benaderd → `benaderd`, Nog te benaderen → `nieuw`, Afgewezen → `verloren` |
| Volgende actie, Opvolgen op | `deals.next_action`, `deals.next_action_date` |
| Beste dienst | `deals.service` waar eenduidig (Bookingpage → booking, Webshop → webshop, Basis website → website) |

Kanaal = WhatsApp. Rekenkolommen (Actiesignaal, Dagen stil, Sorteer) worden niet overgenomen; Cockpit rekent zelf.

## Regels
- **Ongeldig**: geen naam, geen of ongeldig nummer, onbekende status, nummer of ID dubbel in hetzelfde bestand.
- **Bestaand** (zelfde nummer of zelfde bron-ID in de werkruimte): fase, volgende actie en datum blijven zoals in
  Cockpit; alleen lege bronvelden van het contact worden aangevuld. Er komt geen extra deal bij.
- **Nieuw**: contact + één deal.
- Handmatige "Lead toevoegen" gebruikt dezelfde nummer-ontdubbeling.
- `deals.won_at` wordt gezet bij de overgang naar *gewonnen* (databasetrigger + service) en gewist bij teruggaan.
- Nummernormalisatie: Surinaams nationaal nummer van 6–7 cijfers (begint met 2–9), met of zonder `+597`/`00597`/`0`;
  buitenlands alleen met `+`/`00` en 8–15 cijfers. Dezelfde regels in TypeScript en SQL (getest op gelijkheid).

## Privacy
Repo, tests, screenshots en PR bevatten alleen fictieve gegevens (nummers in het niet-uitgegeven 555-patroon).
Het echte bestand blijft in de privéomgeving; de dry-run rapporteert alleen aantallen.

## Uitrol (door de gebruiker)
Migratie `20261212090000_prospect_import.sql` op Supabase toepassen vóór de deploy van deze code.
