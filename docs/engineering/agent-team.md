# Agent-team voor Cockpit

Zes gespecialiseerde Claude Code-subagents werken samen aan Cockpit. Ze volgen allemaal `AGENTS.md`; hun definitiebestanden voegen alleen de rolspecifieke werkwijze toe.

| Agent | Bestand | Rol | Schrijft in |
|---|---|---|---|
| Software Engineer | `.claude/agents/software-engineer.md` | herbruikbare modules, logica, data, API, migraties | `src/`, `supabase/`, `tests/` |
| Frontend & UX Specialist | `.claude/agents/frontend-ux-specialist.md` | schermen, componenten, responsive, toegankelijkheid | `src/app/`, `src/components/` |
| Security Engineer | `.claude/agents/security-engineer.md` | autorisatie, RLS, kwetsbaarheden, gegevensbescherming | geen bestanden (geen Edit/Write; Bash alleen voor lezen, `git diff`, `npm audit` en tests — afgesproken in de instructies, niet technisch afgedwongen) |
| QA Engineer | `.claude/agents/qa-engineer.md` | functionele, regressie- en e2e-tests | `tests/`, `e2e/` |
| DevOps Engineer | `.claude/agents/devops-engineer.md` | builds, CI/CD, deploymentcontrole, foutanalyse | `.github/`, configuratie, `scripts/` |
| Technical Writer | `.claude/agents/technical-writer.md` | technische docs, release notes, handleidingen | `docs/`, `README.md` |

## Gebruik
- **Hele opdracht met het team**: `/teamwerk <opdracht>` (skill in `.claude/skills/teamwerk/`).
- **Eén specialist**: vraag het direct, bijvoorbeeld *"Laat de security-engineer de intake-API beoordelen"*, of typ `@security-engineer`.
- Claude kiest de juiste agent ook zelf op basis van de omschrijving in elk bestand.

## Werkstroom en poorten
```
Plan (leider) → Bouwen (engineer + frontend) → Controleren (QA + security) → Pijplijn (devops) → Documenteren (writer) → PR → goedkeuring eigenaar → release + deploymentcontrole (devops)
```
| Poort | Eigenaar | Gaat door als |
|---|---|---|
| Plan | leider | acceptatiecriteria en risiconiveau staan op papier |
| Bouw klaar | software-engineer / frontend | `npm run check` groen, schermafbeeldingen bij UI |
| Kwaliteit | qa-engineer | elk criterium heeft een test; suite + e2e desktop/mobiel werkelijk gedraaid |
| Beveiliging | security-engineer | geen open Kritiek/Hoog (verplicht bij auth, data, migratie, integratie, upload) |
| Pijplijn | devops-engineer | beide CI-jobs groen op de PR-head |
| Documentatie | technical-writer | docs en release notes kloppen met de code |
| Release | eigenaar | expliciete goedkeuring; daarna deploymentcontrole |

## Overdracht tussen agents
Elke agent sluit af met een overdracht in het Nederlands: wat er veranderd is, bewijs (commando + werkelijke uitkomst), risico's en welke agent als volgende iets moet doen. De leider geeft die overdracht mee aan de volgende agent.

## Grenzen voor alle agents
Geen productiedeploy, merge, wijziging aan branch protection, productiedatabase of uitgaande klantberichten zonder expliciete goedkeuring van de eigenaar. Geen geheimen of klantgegevens in de repo. Geen tests uitschakelen om groen te krijgen.

## Agent toevoegen of aanpassen
Een agent is een Markdown-bestand met YAML-frontmatter (`name`, `description`, `tools`, `model`, `color`). De omschrijving bepaalt wanneer Claude de agent inzet: zeg wanneer, niet alleen wat. `tests/agents.test.ts` controleert dat elk bestand geldig is.
