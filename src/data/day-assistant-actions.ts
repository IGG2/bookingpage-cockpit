"use server";

import { isDemo } from "@/lib/env";
import { assistantModelInput, assistantPlan, DAY_BUDGETS, readAssistantAdvice, type DayBudget } from "@/lib/day-assistant";
import { getWorkspaceId } from "@/lib/supabase/server";
import { openAiEnabled, openAiText } from "@/integrations/openai";
import { getRepo } from "./index";
import { getDashboardData } from "./service";

const unavailable = { ok: false, error: "De AI-planner is nog niet geactiveerd voor deze werkruimte." } as const;

export async function refineDayPlanAction(budget: DayBudget) {
  if (!DAY_BUDGETS.includes(budget)) return { ok: false, error: "Kies een beschikbare hoeveelheid tijd." } as const;
  const demo = isDemo();
  if (!demo && (process.env.COCKPIT_ASSISTANT_AI !== "1" || !openAiEnabled(await getWorkspaceId()))) return unavailable;

  const repo = await getRepo();
  const now = new Date();
  const [data, tasks] = await Promise.all([getDashboardData(repo, now), repo.list("tasks")]);
  const plan = assistantPlan(data, tasks, now, budget);
  if (!plan.focus.length) return { ok: false, error: "Er zijn vandaag geen acties om in te plannen." } as const;

  if (demo) {
    return { ok: true, day: plan.day, ids: plan.focus.map(item => item.id), advice: plan.focus.map((item, index) => ({
      nummer: index + 1, aanpak: item.kind === "uitvoering" ? "Open de opdracht en begin met de vastgelegde volgende stap."
        : "Open de actie, beoordeel de situatie en leg de uitkomst vast.",
    })) } as const;
  }

  const result = await openAiText(
    "Help een Nederlandstalige werkdag plannen. De acties zijn geanonimiseerd en staan al in prioriteitsvolgorde. " +
    'Geef voor elke actie één korte, concrete werkwijze passend bij type, urgentie en tijd. Geef alleen JSON als [{"nummer":1,"aanpak":"…"}]. ' +
    "Gebruik iedere aangeleverde nummer precies één keer, in dezelfde volgorde. Verzin geen feiten, namen, afspraken of deadlines. " +
    "Stel bij opvolging of reacties een menselijke beoordeling voor en claim geen uitvoering of verzending.",
    JSON.stringify(assistantModelInput(plan.focus, budget)), 520,
  );
  if (!result.ok) return result;
  const advice = readAssistantAdvice(result.text, plan.focus.length);
  if (!advice) return { ok: false, error: "Het AI-advies kon niet worden verwerkt. Je dagplan blijft beschikbaar." } as const;
  return { ok: true, day: plan.day, ids: plan.focus.map(item => item.id), advice } as const;
}
