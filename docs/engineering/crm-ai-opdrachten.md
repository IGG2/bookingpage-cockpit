# AI-opdrachten en projectfasen in Cockpit

Open een projectopdracht vanuit **Uitvoering → Opdrachten → AI-uitvoering**. De werkruimte, projectkoppeling en fase worden serverzijdig bepaald. Kies ChatGPT of Claude, schrijf de concrete opdracht en bevestig de uitvoering. Alleen de ingetikte opdracht en een algemene fase-instructie worden gedeeld. Cockpit bewaart de opdrachttekst, uitvoerder, fase, status, resultaat en beoordeling.

De eigenaar kan een resultaat terugsturen voor een nieuwe uitvoering of goedkeuren en de taak tegelijk afronden. De projectfase blijft onder menselijke regie. Bij fasewijziging of herindeling van de taak kan het oude resultaat worden teruggestuurd, maar het kan de gewijzigde taak niet automatisch afronden. DB-regels blokkeren een tweede actieve poging en beperken wie de provideruitkomst kan vastleggen.

| Projectfase | Eerste inzet vanuit Cockpit |
| --- | --- |
| Intake | Briefing en vervolgvraagstukken opstellen |
| Design | Inhoudsstructuur en criteria voor de referentie uitwerken |
| Bouw | Technisch werkpakket en testplan opstellen |
| Review klant | Aangeleverde bevindingen verwerken en een revisie voorbereiden |
| Live | Vrijgavecontrole en terugvalplan opstellen |
| Onderhoud | Afhandeling en verificatie van verbeterpunten voorbereiden |

## Pilot en activatie

Met `COCKPIT_DEMO=1` werken beide keuzes met fictieve resultaten, zonder providernetwerk. Een echte uitvoering wordt pas mogelijk na geïsoleerde migratievalidatie, review en configuratie van `CRM_AI_WORKSPACE_ID` en de server-side Supabase-sleutel. Activeer OpenAI aanvullend met `CRM_AI_OPENAI_ENABLED=1` voor de bestaande OpenAI-werkruimte. Voor Claude zijn `ANTHROPIC_API_KEY` en een expliciet gekozen `CRM_AI_CLAUDE_MODEL` nodig. Gebruikers starten elke modelaanroep zelf.

Voor de Nail Nation-pilot hoort een bestaande projectopdracht met een geanonimiseerde briefing bij de bouwfase. Gebruik als eerste opdracht een testplan voor afspraakherinneringen. Gebruik daarna een geïsoleerde code-uitvoerder met alleen toegang tot de private klantrepo. Die kan per opdracht een branch, pull request, preview en testbewijs teruggeven. Die codekoppeling vereist een afzonderlijke review van uitvoerrechten, resultaatvalidatie en annuleren. Publicatie en klantcontact blijven goedkeuringsacties.

## Terugval

Zet bij een incident de CRM-werkruimteactivering uit om nieuwe modelaanroepen te stoppen. Bestaande resultaten en beoordelingen blijven beschikbaar. Een eerdere applicatieversie werkt met de toevoegende migratie. Laat de tabellen staan om geschiedenis te behouden. Bij de eerste ingebruikname hoort een gecontroleerde back-up en herstelproef buiten productie.
