---
name: teamwerk
description: Voert een Cockpit-opdracht uit met het volledige agent-team, van plan tot release notes. Gebruik bij /teamwerk of als de eigenaar vraagt een feature of fix "met het team" te bouwen.
---

# Teamwerk: opdracht van plan tot release

Jij (de hoofdsessie) bent de **leider**. Subagents kunnen geen andere subagents starten, dus jij roept ze aan, geeft elke agent de overdracht van de vorige mee en bewaakt de poorten. Werkwijze en verantwoordelijkheden: `docs/engineering/agent-team.md`.

## 1. Plan (leider)
- Lees `AGENTS.md`. Schrijf de opdracht uit: doel, gebruiker, wat moet blijven werken, acceptatiecriteria, risiconiveau (laag / hoog: auth, data, migratie, betaling, klantflow, productieconfig).
- Maak een branch volgens `development-process.md` (`feature/…`, `fix/…`).
- Bepaal welke agents nodig zijn. Een tekstwijziging heeft geen security-review nodig; een migratie altijd.

## 2. Bouwen
- Logica, data, API, migraties → **software-engineer**.
- Schermen en componenten → **frontend-ux-specialist** (na de engineer als het van nieuwe data afhangt; anders parallel op aparte bestanden).

## 3. Controleren (mag parallel)
- **qa-engineer**: tests per acceptatiecriterium, volledige suite + e2e desktop en mobiel.
- **security-engineer**: verplicht bij hoog risico. Kritieke of hoge bevindingen gaan terug naar stap 2.

## 4. Pijplijn
- **devops-engineer**: build en CI groen op de PR-head; bij een fout: oorzaak uit de log, juiste agent herstelt.

## 5. Documenteren
- **technical-writer**: handleiding/technische docs bijwerken en release notes schrijven.

## 6. Afronden (leider)
- PR volgens `.github/pull_request_template.md`, met de werkelijke testresultaten uit de rapporten van QA en DevOps.
- Stop hier. Mergen en productie-uitrol alleen na expliciete goedkeuring van de eigenaar; daarna doet **devops-engineer** de deploymentcontrole.

Rapporteer aan de eigenaar in het Nederlands: wat er gebouwd is, bewijs per acceptatiecriterium, openstaande bevindingen en wat er van hen nodig is.
