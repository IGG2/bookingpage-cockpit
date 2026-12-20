---
name: teamwerk
description: Organiseer expliciet aangevraagde Cockpit-teamopdrachten volgens de gedeelde ontwikkelstandaard.
disable-model-invocation: true
---

# Teamwerk

Opdracht: $ARGUMENTS

Lees AGENTS.md, CLAUDE.md en docs/engineering/agent-team.md. Alleen gebruiken wanneer de eigenaar dit commando aanroept of expliciet toestemming geeft voor het specialistenteam. Eerst bevestigen: geïsoleerde standalone single-repo sessie, exacte base/head, effectieve permissiemodus, geen live MCP of credentials, acceptatiecriteria, risiconiveau en toegewezen paden. Stop bij onbekende runtime-isolatie.

1. Plan: gebruik dezelfde aanpak als /bookingpage-plan. Kies alleen de noodzakelijke rollen, geen automatisch volledig team.
2. Bouw: software-engineer of frontend-ux-specialist in één toegewezen branch/worktree per bouwer. Wijs elk testpad toe aan één eigenaar; geen gelijktijdige writers op dezelfde files of branch. Elke Agent-call vereist bevestiging indien de runtime de ask-regel laadt; zonder bewijs stop. Coordinator verwerpt wijzigingen aan guardrails, CI-workflows en de guardrailtests (ook indirecte shellwijzigingen).
3. QA: qa-engineer in een afzonderlijke synthetische testlane; bewijs per acceptatiecriterium, inclusief negatieve gevallen.
4. Review: bij hoog risico security-engineer (Read/Grep/Glob), devops-engineer voor statisch pipelinebewijs en zo nodig bookingpage-reviewer voor algemene inspectie. Geen Bash of MCP bij statische review. Onafhankelijk betekent aparte niet-bouwer sessie, niet alleen een andere rol in hetzelfde gesprek.
5. Docs/overdracht: technical-writer indien nodig. Gebruik /bookingpage-handoff als formaat. Laat Codex of een bevoegde synthetische CI-lane de exacte head controleren.
6. Stop bij de PR. Geen merge, deploy, productiedata, live klantcommunicatie, permission-escalatie of kosten zonder afzonderlijke toestemming.

Rapporteer in het Nederlands met werkelijke tests, exact SHA, open bevindingen, rollback en benodigde eigenaarbeslissing. Gebruik geen agents voor ontbrekende tools door de deny-regels te omzeilen.
