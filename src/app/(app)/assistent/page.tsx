import Link from "next/link";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { AssistantAdvice } from "@/components/today/AssistantAdvice";
import { TaskEditor, TaskStatusSelect } from "@/components/tasks/TaskControls";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { openAiEnabled } from "@/integrations/openai";
import { assistantPlan, DAY_BUDGETS } from "@/lib/day-assistant";
import { isDemo } from "@/lib/env";
import { getWorkspaceId } from "@/lib/supabase/server";
import { TASK_STATUS_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

const actionLabels = {
  uitvoering: "Opdracht", opvolging: "Opvolging", reactie: "Reactie beoordelen", projectdeadline: "Oplevering",
} as const;

export default async function AssistentPage({ searchParams }: { searchParams: Promise<{ tijd?: string }> }) {
  const { tijd } = await searchParams;
  const budget = DAY_BUDGETS.find(value => String(value) === tijd) ?? 60;
  const now = new Date();
  const repo = await getRepo();
  const [data, tasks] = await Promise.all([getDashboardData(repo, now), repo.list("tasks")]);
  const plan = assistantPlan(data, tasks, now, budget);
  const canUseAi = isDemo() || (process.env.COCKPIT_ASSISTANT_AI === "1" && openAiEnabled(await getWorkspaceId()));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted first-letter:uppercase">{format(parseISO(plan.day), "EEEE d MMMM", { locale: nl })}</p>
          <h1 className="large-title">AI-assistent</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vandaag" className="btn-ghost">Vandaag</Link>
          <TaskEditor projects={data.projects.map(({ id, name }) => ({ id, name }))} />
        </div>
      </header>
      <section className="card space-y-4" aria-labelledby="dagplan">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="dagplan" className="card-title mb-0">Dagplan</h2>
            {plan.focus.length > 0 && <p className="mt-1 text-sm text-muted">{plan.plannedMinutes} minuten ingepland</p>}
          </div>
          <nav aria-label="Beschikbare tijd" className="flex flex-wrap gap-2">
            {DAY_BUDGETS.map(value => <Link key={value} href={`/assistent?tijd=${value}`}
              aria-current={value === budget ? "page" : undefined} className={`chip min-h-10 ${value === budget ? "chip-on" : ""}`}>
              {value} min
            </Link>)}
          </nav>
        </div>
        {plan.focus.length === 0 ? <p className="text-sm text-muted">Geen uitvoerbare acties voor dit dagplan.</p> : (
          <ol className="divide-y divide-line">
            {plan.focus.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-xs text-muted">{actionLabels[item.kind]} · {item.minutes} min
                  {item.timing === "te_laat" && <span className="text-danger"> · Te laat</span>}</p>
                <Link href={item.href} className="break-words font-semibold text-accent hover:underline">{item.title}</Link>
                <p className="break-words text-sm text-muted">{item.detail}</p>
              </div>
              {item.task && <TaskStatusSelect {...item.task} />}
            </li>)}
          </ol>
        )}
        {plan.pending > 0 && <p className="text-sm text-muted">Nog {plan.pending} acties. Bekijk <Link className="text-accent" href="/opdrachten?status=open">opdrachten</Link> of <Link className="text-accent" href="/vandaag#werkvoorraad">klantopvolging</Link>.</p>}
      </section>
      {canUseAi && plan.focus.length > 0 && <AssistantAdvice key={`${plan.day}-${budget}-${plan.focus.map(item => item.id).join(",")}`}
        budget={budget} day={plan.day} items={plan.focus.map(({ id, title, href }) => ({ id, title, href }))} />}
      <section className="card space-y-2" aria-labelledby="wachtende-opdrachten">
        <h2 id="wachtende-opdrachten" className="card-title">Geblokkeerd en wacht op feedback</h2>
        {plan.waiting.length === 0 ? <p className="text-sm text-muted">Geen wachtende of geblokkeerde opdrachten.</p> : (
          <ul className="divide-y divide-line">
            {plan.waiting.slice(0, 8).map(item => <li key={item.id} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
              <Link href={item.href} className="break-words text-accent hover:underline">{item.title}</Link>
              <span className="text-muted">{TASK_STATUS_LABELS[item.status]}</span>
            </li>)}
          </ul>
        )}
        {plan.waiting.length > 8 && <Link href="/opdrachten?status=open" className="text-sm text-accent hover:underline">
          Bekijk alle {plan.waiting.length} wachtende opdrachten
        </Link>}
      </section>
    </div>
  );
}
