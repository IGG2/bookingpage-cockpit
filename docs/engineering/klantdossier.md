# Centraal klantdossier

Open **Verkoop → Klanten**, of klik op **Klantdossier** vanuit de Pipeline of een gekoppeld project. Het dossier volgt de bestaande contact-ID en alle gekoppelde deals en projecten. Het bevat zes onderdelen.

| Onderdeel | Gegevens |
| --- | --- |
| Gesprekken | Opgeslagen contactmomenten, kanaal, richting en reactie |
| Offertes | Opgeslagen concepten met de oorspronkelijke tekst en gekoppelde offertelinks |
| Projecten | Projectfase, deadline en projectkaart |
| Opdrachten | Gekoppelde projectopdrachten, status, volgende stap en bron |
| Betalingen | Registraties via deal of project, per betaling één vermelding in de oorspronkelijke valuta |
| Afspraken | CRM-afspraken en geregistreerde demo’s; datum en eventuele tijd volgens Surinaamse tijd |

Nieuwe CRM-afspraken worden centraal geregistreerd en kunnen als afgerond of geannuleerd worden gemarkeerd. Een demo die al op een deal staat blijft met zijn registratiedatum zichtbaar. De afspraken gaan over het contact in Cockpit. De bookingpages van klanten beheren hun eigen agenda.

## Pilot en terugval

Gebruik een geïsoleerde preview met `COCKPIT_DEMO=1` en `COCKPIT_DEMO_SCENARIO=klantdossier`. Die werkruimte bevat uitsluitend testgegevens en kan via `COCKPIT_DEMO_CUSTOMER_NAME` een herkenbare proefnaam krijgen. Bij productie leest de route de gekoppelde bronnen van de aangemelde werkruimte. Als de toevoegende afspraakmigratie nog ontbreekt, blijven de bestaande dossieronderdelen bereikbaar.

Test de migratie en het herstelpad in staging voordat afspraken live worden vastgelegd. De vorige applicatieversie kan op hetzelfde schema draaien. Laat bij rollback de nieuwe afspraakgegevens staan.
