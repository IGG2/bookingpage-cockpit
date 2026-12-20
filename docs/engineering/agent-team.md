# Agent-team voor Cockpit

PR #28 introduceerde zes specialismen; deze versie combineert ze met de gedeelde guardrails uit PR #40. AGENTS.md blijft de enige bron van algemene engineeringregels. Gebruik alleen een standalone single-repo sessie met geverifieerde runtime-permissies en synthetische omgeving; projectthreads dienen voor planning.

| Rol | Agent | Taak / gereedschap |
|---|---|---|
| Software | software-engineer | Logica, data, API, migratiebestanden; toegewezen builder-worktree |
| UX | frontend-ux-specialist | UI, responsive, toegankelijkheid; toegewezen builder-worktree |
| QA | qa-engineer | Alleen afgesproken tests en fixtures; synthetische testlane |
| Security | security-engineer | Read/Grep/Glob; gespecialiseerd statisch oordeel |
| DevOps | devops-engineer | Read/Grep/Glob; inspectie van CI- en releasebewijs, geen uitvoering |
| Documentatie | technical-writer | Toegewezen docs, geen Bash |
| Onafhankelijk algemeen | bookingpage-reviewer | Read/Grep/Glob; afzonderlijke exacte-head inspectie |

Gebruik /teamwerk uitsluitend op expliciet verzoek. De coordinator kiest de noodzakelijke rollen, geen automatische delegatie toegestaan. De repo vraagt bevestiging voor iedere Agent-call; dit is nog niet runtime-bewezen. Specialistbeschrijvingen alleen zijn geen technische delegatiebeperking. De vier /bookingpage-* skills blijven de bron voor plan, bouw, review en overdracht. Per writer één branch/worktree en afgesproken paden, inclusief één eigenaar per testpad. De coordinator verwerpt wijzigingen aan beschermde guardrails, CI-workflows en guardrailtests, ook indirecte. Alleen Codex/eigenaar mag deze configuratie via een afzonderlijke governance-PR aanpassen. Controleer de volledige diff na overdracht. Alle communicatie tussen specialisten loopt via de coordinator. Padgrenzen voor schrijvende rollen zijn procedureel, niet technisch afgedwongen. Read-only reviewers hebben geen shell of schrijftools; runtime moet bevestigen dat dit effectief wordt geladen. Bewijs van tests komt uit synthetische QA/CI, niet uit een statisch oordeel.

## Poorten

Plan → bouw → synthetische QA → onafhankelijke review → exact-head CI → eigenaarbeslissing. Bij auth, data, migraties, integraties en uploads is security-review verplicht. Geen open Critical/High. Aparte niet-bouwer sessie verplicht voor onafhankelijkheid. Stop bij ontbrekende runtime-isolatie, testbewijs of conflicterende paden.

De coordinator geeft per overdracht doel, base/head, gewijzigde paden, acceptatiecriteria, tests met werkelijke uitkomst, risico en rollback. Geen productieacties of automatische merges. Geen extra API/CI-agentkosten, secrets of nieuwe toegangsrechten.

## Afstemming PR's

Deze gecombineerde kandidaat laat de oorspronkelijke PR #28 en PR #40 ongemoeid. Pas na geslaagde runtimevalidatie, onafhankelijke beoordeling van de gecombineerde head en akkoord van de eigenaar één kandidaat kiezen; niet alle drie mergen. 
