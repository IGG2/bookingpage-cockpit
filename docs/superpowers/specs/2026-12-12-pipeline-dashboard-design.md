# Pipeline als interactief dashboard (2026-12-12)

## Waarom
Imardio wil in één scherm zien waar elke prospect staat, wie wacht op een reactie, wat er al is betaald, en
prospects met en zonder boekingssysteem verschillend benaderen.

## Besluiten
- **Fases**: Nieuw (dagelijkse Claude-intake en handmatig toegevoegd) · Prospects (bestaande lijst/Excel, klaar
  om te benaderen) · Benaderd (met kanaal) · Gesprek · Demo · Offerte · Gewonnen · Verloren.
  `prospect` en `demo` zijn nieuwe enumwaarden. Bestaande deals in `nieuw` die niet uit de intake komen, gaan
  eenmalig naar `prospect`. De fase-trigger wordt pas **na** die herindeling geïnstalleerd, zodat de oude
  ingangsdatum blijft staan.
- **Dagen in fase**: `deals.stage_changed_at` plus `stage_since_estimated`. Historische fases waarvan de echte
  ingangsdatum onbekend is (benaderd/gesprek/… van vóór deze release, of direct in een latere fase aangemaakt,
  zoals een Excel-status "benaderd"), gebruiken `created_at` en tonen in de UI "≈12d in fase" met uitleg.
  Exact zijn: Nieuw/Prospects sinds aanmaken, Gewonnen met `won_at`, en elke faseovergang na deze release.
- **Wacht op reactie** is geen fase maar een afgeleide status. Een open deal waarbij het laatste contactmoment
  uitgaand is en er sindsdien niets binnenkwam: 0–1 dag "wacht" (geel), 2 dagen "herinnering" (oranje),
  ≥ 3 dagen "te laat" (rood). Een inkomend antwoord op een deal in Benaderd zet die automatisch naar Gesprek.
- **Herinnering**: nu **één klik door Imardio** (besluit 2026-12-12). Cockpit zet na 2 dagen een herinnering klaar
  met een passend bericht per kanaal en fase. De knop **opent alleen het concept** (wa.me of mailto). Versturen
  doet Imardio zelf, en het contactmoment legt hij apart vast met "Verstuurd? Herinnering vastleggen". Na 2 herinneringen
  zonder reactie stelt Cockpit "Verloren" of pauzeren voor. Automatisch versturen kan later via de officiële
  WhatsApp Business Cloud API; de modus staat centraal in `src/lib/reminders.ts` (`REMINDER_MODE`).
- **Betalingen**: `payments.deal_id` met een samengestelde FK `(deal_id, workspace_id)` → `deals(id, workspace_id)`,
  zodat een betaling alleen aan een deal uit dezelfde werkruimte kan hangen (naast RLS); deal weg → koppeling leeg.
  Een betaling die via deal én project zichtbaar is, telt één keer. Het saldo gebruikt alleen ontvangen bedragen. De kaart toont aanbetaling, totaal ontvangen en openstaand saldo
  (dealwaarde − ontvangen, omgerekend met de laatste koers). Betalingen via het project van de deal tellen mee.
- **Boekingssysteem**: `contacts.booking_system` (`geen` / `heeft` / leeg = onbekend) plus `booking_system_name`.
  Er is een filter op segment, en pitch en berichten verschillen per segment.
- **Dashboard**: kerncijfers, een conversiebalk, tabs met kleur en aantal, het bord blijft de standaardweergave,
  en een kaartkleur per status.

## Bewust niet
Er wordt niets automatisch naar prospects verstuurd en er worden geen externe accounts gekoppeld. Het
intakecontract van de Claude-taak blijft ongewijzigd.
