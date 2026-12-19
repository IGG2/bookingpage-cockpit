import { agentDaySummary, loadOutreachAgent } from "@/data/outreach-agent";
import { DEFAULT_DAILY_SALES_GOALS } from "@/lib/daily-sales-goals";
import { PITCH_DAILY_LIMIT, PITCH_MINIMUM } from "@/lib/booking-pitch";
import { inDailySalesWork, projectBlockages } from "@/lib/sales";
import { reminderReady, salesDayMetrics, salesPlan, type PlanLane } from "@/lib/sales-command";
import Link from "next/link";
import { addDays, differenceInCalendarDays, format, parseISO, startOfISOWeek, subDays } from "date-fns";
import { nl } from "date-fns/locale";
import { getRepo } from "@/data";
import { getDashboardData } from "@/data/service";
import { Amount } from "@/components/finance/Amount";
import { AddGoal, GoalStep, QuickNote, WeekRhythm, DailySalesGoalsEditor } from "@/components/today/TodayClient";
import { monthPeriods } from "@/lib/finance";
import { realizedIncome } from "@/lib/forecast";
import { latestRate } from "@/lib/money";
import { mrr } from "@/lib/mrr";
import { funnel, goalProgress } from "@/lib/funnel";
import { sortTasks, taskIsOverdue, taskStats, tasksHref } from "@/lib/tasks";
import { localDay, todayItems } from "@/lib/today";
import { dailyBriefing, withoutBriefed } from "@/lib/briefing";
import { pipelineToday } from "@/lib/pipeline";
import { parseWorkFilter, WORK_FILTERS, WORK_LABELS, workQueue, type WorkItem } from "@/lib/werkvoorraad";
import { IntakeRuns } from "@/components/integrations/IntakeRuns";
import { STAGE_LABELS, TASK_STATUS_LABELS, TASK_WORKSTREAM_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

const greet = (h: number) => (h < 12 ? "Goedemorgen" : h < 18 ? "Goedemiddag" : "Goedenavond");

function dueLabel(i: WorkItem, today: string) {
  if (i.bucket === "geen_stap") return "Geen volgende stap";
  if (i.bucket === "vandaag") return "Vandaag";
  const n = differenceInCalendarDays(parseISO(today), parseISO(i.date!));
  return `${n} ${n === 1 ? "dag" : "dagen"} te laat`;
}

export default async function VandaagPage({ searchParams }: { searchParams: Promise<{ werk?: string; volledig?: string; lane?: string }> }) {
  const params = await searchParams;
  const werk = parseWorkFilter(params.werk);
  const now = new Date();
  const today = localDay(now);
  const todayDate = parseISO(today);
  const repo = await getRepo();
  const [data, tasks, runs, keys, savedGoals] = await Promise.all([getDashboardData(repo), repo.list("tasks"), repo.listIntakeRuns(), repo.listIntakeKeys(), repo.getDailySalesGoals().catch(() => null)]);
  const goals = savedGoals ?? DEFAULT_DAILY_SALES_GOALS;
  // Pending responses are review tasks, not outreach tasks; retain their direct card links in the legacy work list.
  const workDeals=data.deals.filter(d=>!d.wait?.giveUp && (d.temperature!=="stop"||d.replyPending))
    .map(d=>d.replyPending ? {...d,next_action:"Reactie beoordelen — niet benaderen",next_action_date:today} : d);
  const queue = workQueue(workDeals, now);
  const allWork = queue.filter(werk);
  const shownWork = werk === "alle" && params.volledig !== "1" ? allWork.slice(0, 10) : allWork;
  const rate = latestRate(data.rates, now);

  const agent = await loadOutreachAgent(data, now).catch(() => null);
  const daily = agent ? agentDaySummary(agent) : null;
  const plan = salesPlan(data.deals.filter(d=>{
    return inDailySalesWork(d) || d.temperature==="warm" || d.temperature==="stop" || d.temperature==="later" || d.replyPending;
  }), data.touchpoints, today);
  const laneLabels: Record<PlanLane,string> = {persoonlijk:"Jouw acties",concept:"Concepten voorbereiden",onderzoek:"Onderzoek en kwalificatie",wachten:"Wachten / pauze"};
  const lane: PlanLane = params.lane && Object.prototype.hasOwnProperty.call(laneLabels,params.lane) ? params.lane as PlanLane : "persoonlijk";
  const laneItems=plan.items.filter(i=>i.lane===lane);
  const laneShown=laneItems.slice(0,params.volledig==="1"?laneItems.length:lane==="persoonlijk"?5:10);
  const metrics = salesDayMetrics({deals:data.deals,touches:data.touchpoints,deliveries:agent?.deliveries??null},now);
  const objectives = [
    {title:"Eerste pitches bezorgd",value:metrics.deliveredPitches,target:goals.pitch_min,goal:goals.pitch_min===goals.pitch_max?String(goals.pitch_min):`${goals.pitch_min}–${goals.pitch_max}`,href:"/outreach/agent"},
    {title:"Opvolgingen vastgelegd",value:metrics.followups,target:goals.followups,goal:String(goals.followups),href:"/pipeline?tab=wacht"},
    {title:"Warme leads benaderd",value:metrics.warmContacted,target:goals.warm_leads,goal:String(goals.warm_leads),href:"/pipeline?weergave=warm"},
    {title:"Reacties vandaag gelabeld",value:metrics.reviewedToday,target:metrics.repliesToday,goal:String(metrics.repliesToday),href:"/verkoop/reacties"},
  ];
  const blocked = new Set(projectBlockages(data.projects, tasks, now));
  const blockedProjects = data.projects.filter((project) => blocked.has(project.id));
  const briefing = dailyBriefing({ deals: workDeals.filter(inDailySalesWork), projects: data.projects, tasks }, now);
  const allItems = todayItems(data.deals, data.projects, now);
  // Klantopvolging die al als actie in de briefing staat niet herhalen; deadlines en overige klanten blijven.
  // Klantopvolging staat volledig in de werkvoorraad; hier alleen projectdeadlines.
  const items = withoutBriefed(allItems, briefing).filter((i) => i.kind === "deadline");
  const stats = taskStats(tasks, today);
  const attention = sortTasks(tasks.filter((task) => task.status !== "afgerond" && (
    task.status === "geblokkeerd" || (task.due_date !== null && task.due_date <= today)
  )), today);
  const month = monthPeriods(now, 0, 0)[0];
  const realized = realizedIncome(data.payments, month.period, "SRD", rate);
  const monthlyRecurring = mrr(data.subs, now, "SRD", rate);
  const revenueGoal = data.goals.find((g) => g.title.trim().toLowerCase() === "omzet");
  const otherGoals = data.goals.filter((g) => g !== revenueGoal);
  const realizedSrd = realized.total ? realized.total.cents / 100 : realized.perCurrency.SRD / 100;
  const revenuePct = revenueGoal ? Math.min(100, Math.round((realizedSrd / revenueGoal.target) * 100)) : 0;

  const since = subDays(todayDate, 90).toISOString().slice(0, 10);
  const f = funnel(data.deals.filter((d) => d.created_at.slice(0, 10) >= since), data.touchpoints.filter((t) => t.at.slice(0, 10) >= since).length);
  const pipeToday = pipelineToday(data.deals, now);
  const openDeals = data.deals.filter((d) => d.stage !== "gewonnen" && d.stage !== "verloren");
  const waiting = openDeals.filter((d) => d.wait);
  const remindersDue = waiting.filter((d) => reminderReady(d,today));
  const week = Array.from({ length: 7 }, (_, i) => format(addDays(startOfISOWeek(todayDate), i), "yyyy-MM-dd"));
  const notes = [...data.notes].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "America/Paramaribo" }).format(now));

  return (
    <div className="space-y-5">
      <section className="space-y-5" data-testid="dagbriefing" aria-label="Vandaag: overzicht">
        <header className="flex items-center gap-4 pb-1">
          <div aria-hidden className="flex h-[60px] w-14 shrink-0 flex-col items-center justify-center rounded-[14px] bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06),0_4px_14px_rgb(0_0_0/0.05)]">
            <span className="text-[11px] font-semibold leading-none text-danger">{format(todayDate, "EEE", { locale: nl })}</span>
            <span className="font-[family-name:var(--font-display)] text-[28px] font-normal leading-[1.05] tracking-[-0.03em]">{format(todayDate, "d")}</span>
          </div>
          <div className="min-w-0">
            <p className="text-[15px] text-muted first-letter:uppercase">{format(todayDate, "EEEE d MMMM", { locale: nl })}</p>
            <h1 className="large-title"><span className="sr-only">Vandaag: </span>{greet(hour)}</h1>
          </div>
        </header>
        <section className="space-y-3" data-testid="sales-command" aria-label="Dagelijkse verkoopdoelen">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="card-title mb-0">Dagelijkse verkoopdoelen</h2><Link href="/verkoop/reacties" className="text-sm text-accent">{metrics.reviewBacklog} {metrics.reviewBacklog===1?"reactie":"reacties"} te beoordelen</Link></div>
          <DailySalesGoalsEditor goals={goals} available={savedGoals!==null} />
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {objectives.map(o=><Link href={o.href} key={o.title} className="card min-w-0 space-y-2 p-3 hover:border-accent/40">
              <p className="text-xs text-muted">{o.title}</p>
              <p className="text-xl font-semibold tabular-nums">{o.target===0 ? "Geen" : o.value ?? "–"} {o.target>0 && <span className="text-xs font-normal text-muted">/ {o.goal}</span>}</p>
              {o.target>0 && o.value!==null ? <div role="progressbar" aria-label={o.title} aria-valuemin={0} aria-valuemax={o.target} aria-valuenow={Math.min(o.value,o.target)} className="h-1.5 w-full overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-accent" style={{width:`${Math.min(100,Math.round(o.value/o.target*100))}%`}}/></div> : <p className="text-xs text-muted">{o.target===0?"Nieuwe reacties vandaag":"Bron niet beschikbaar"}</p>}
            </Link>)}
          </div>
          <p className="text-xs text-muted">Eerste pitches van deze verzenddag tellen bij bevestigde bezorging; warme leads zijn volgens de huidige classificatie. Opvolgingen tellen bij registratie of bezorging. Concepten tellen niet mee. {!agent && "Verzendlog niet beschikbaar; opvolgingen zijn daarom alleen handmatige registraties."}</p>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {(Object.keys(laneLabels) as PlanLane[]).map(l=><Link key={l} href={`/vandaag?lane=${l}#verkoopacties`} aria-current={lane===l?"page":undefined} className={`card min-w-0 flex items-center justify-between gap-2 p-3 text-sm ${lane===l?"border-accent!":""}`}><span>{laneLabels[l]}</span><strong className="tabular-nums">{plan.counts[l]}</strong></Link>)}
          </div>
          <div className="card" id="verkoopacties">
            <h2 className="card-title">{lane==="persoonlijk"?"Jouw belangrijkste klantacties":laneLabels[lane]}</h2>
            {laneShown.length===0 ? <p className="text-sm text-muted">Geen acties in dit overzicht.</p> : <ul className="divide-y divide-line">
              {laneShown.map(i=><li key={i.id} data-testid="sales-priority"><Link href={i.href} className="flex items-center justify-between gap-3 py-2 min-h-12 hover:text-accent"><span className="min-w-0"><strong className="block break-words text-sm">{i.name}</strong><span className="block break-words text-xs text-muted">{i.reason} · {i.action}</span></span><span aria-hidden>↗</span></Link></li>)}
            </ul>}
            {laneShown.length<laneItems.length && <Link className="btn-ghost mt-2" href={`/vandaag?lane=${lane}&volledig=1#verkoopacties`}>Bekijk alle {laneItems.length} acties</Link>}
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Dagresultaat">
          <Link href="/outreach/agent" className="card transition-colors hover:border-accent/40">
            <h2 className="card-title">AI-opvolgagent</h2>
            <p className="text-sm font-medium">{!agent ? "Status tijdelijk niet beschikbaar"
              : !agent.ready ? "Wacht op WhatsApp Business" : agent.automatic ? "Verzending staat aan" : "Verzending gepauzeerd"}</p>
            {daily && <p className="mt-1 text-xs text-muted">{daily.accepted} aangenomen · {daily.delivered} bezorgd · {daily.replies} reacties</p>}
            {agent && <p className="mt-1 text-xs text-muted">{agent.pitchReady} klaar · agentbereik {PITCH_MINIMUM}–{PITCH_DAILY_LIMIT} eerste pitches</p>}
          </Link>
          <Link href="/pipeline?tab=wacht" className="card transition-colors hover:border-accent/40">
            <h2 className="card-title">Wachten op reactie</h2>
            <p className="text-2xl font-semibold tabular-nums">{waiting.length}</p>
            <p className="text-xs text-muted">{remindersDue.length} herinneringen klaar</p>
          </Link>
          <section className="card sm:col-span-2 xl:col-span-1">
            <h2 className="card-title">Vastlopende projecten</h2>
            {blockedProjects.length > 0 ? <ul className="space-y-1 text-sm">
              {blockedProjects.slice(0, 3).map((project) => <li key={project.id}><Link className="text-accent hover:underline" href={`/projecten#project-${project.id}`}>{project.name}</Link></li>)}
              {blockedProjects.length > 3 && <li><Link href="/projecten" className="text-accent">Alle {blockedProjects.length} projecten bekijken</Link></li>}
            </ul> : <p className="text-sm text-muted">Geen geblokkeerde of achterstallige projecten.</p>}
          </section>
        </div>
        <section className="card" data-testid="briefing-card" aria-labelledby="dagbriefing-titel">
          <h2 id="dagbriefing-titel" className="card-title">Dagbriefing</h2>
          <p className="text-sm" data-testid="briefing-samenvatting">{briefing.summary}</p>
          {(briefing.counts.overdueTasks > 0 || briefing.counts.blockedTasks > 0 || briefing.counts.followUps > 0) && (
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {briefing.counts.overdueTasks > 0 && <Link href={briefing.links.overdue} className="pill text-danger">{briefing.counts.overdueTasks} te laat</Link>}
              {briefing.counts.blockedTasks > 0 && <Link href={briefing.links.blocked} className="pill">{briefing.counts.blockedTasks} geblokkeerd</Link>}
              {briefing.counts.followUps > 0 && <Link href={briefing.links.followUps} className="pill">{briefing.counts.followUps} {briefing.counts.followUps === 1 ? "klant" : "klanten"}</Link>}
            </div>
          )}
          {briefing.actions.length > 0 && (
            <ol className="mt-2 divide-y divide-line">
              {briefing.actions.map((a) => (
                <li key={`${a.kind}-${a.id}`} data-testid="briefing-actie" data-tone={a.tone} data-kind={a.kind}>
                  <Link href={a.href} className="flex min-h-11 items-start gap-3 rounded-lg px-1 py-2 hover:bg-bg">
                    <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${a.tone === "vandaag" ? "bg-gold" : a.tone === "geblokkeerd" ? "bg-navy" : "bg-danger"}`} />
                    <span className="min-w-0 flex-1">
                      <span data-title className="block break-words text-sm font-medium">{a.title}</span>
                      <span className={`block break-words text-xs ${a.tone === "vandaag" ? "text-muted" : "text-danger"}`}>{a.kind === "opdracht" ? "Opdracht" : "Klant"} · {a.detail}</span>
                    </span>
                    <span className="text-muted" aria-hidden>↗</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {briefing.more > 0 && <p className="mt-1 text-xs text-muted">En nog {briefing.more} — zie <Link href={tasksHref()} className="text-accent hover:underline">opdrachten</Link> en <Link href="/pipeline" className="text-accent hover:underline">pipeline</Link>.</p>}
        </section>
      </section>

      <section className="card scroll-mt-4" id="werkvoorraad" data-testid="werkvoorraad" aria-labelledby="werkvoorraad-titel">
        <h2 id="werkvoorraad-titel" className="card-title">Werkvoorraad <span className="text-muted font-normal" data-testid="werkvoorraad-aantal">{allWork.length} {allWork.length === 1 ? "deal" : "deals"}</span></h2>
        <nav className="flex flex-wrap gap-1.5 pb-2" aria-label="Werkvoorraad filteren">
          {WORK_FILTERS.map((f) => (
            <Link key={f} href={f === "alle" ? "/vandaag#werkvoorraad" : `/vandaag?werk=${f}#werkvoorraad`} scroll={false}
              aria-current={werk === f ? "page" : undefined} data-testid={`werk-filter-${f}`}
              className="chip min-h-9">
              {WORK_LABELS[f]} <span className="opacity-70" data-testid={`werk-telling-${f}`}>{queue.counts[f]}</span>
            </Link>
          ))}
        </nav>
        {shownWork.length === 0 ? (
          <p className="text-sm text-muted" data-testid="werkvoorraad-leeg">{queue.counts.alle ? `Niets in “${WORK_LABELS[werk]}”.` : "Geen achterstand in de pipeline. Tijd voor nieuwe outreach."}</p>
        ) : (
          <ol className="divide-y divide-line">
            {shownWork.map((i) => (
              <li key={i.id} data-testid="werk-item" data-bucket={i.bucket} data-prio={i.priority ?? ""}>
                <Link href={i.href} className="flex min-h-12 items-start gap-3 rounded-lg px-1 py-2 hover:bg-bg">
                  <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${i.bucket === "vandaag" ? "bg-gold" : "bg-danger"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span data-title className="break-words text-sm font-medium">{i.name}</span>
                      {i.priority && <span className={`pill text-[11px] ${i.priority === "A" ? "bg-gold/30!" : ""}`}>Prio {i.priority}</span>}
                    </span>
                    <span className="block break-words text-xs text-muted">{i.action ?? "Volgende stap bepalen"} · {STAGE_LABELS[i.stage]}</span>
                    <span className={`block text-xs ${i.bucket === "vandaag" ? "text-muted" : "text-danger"}`}>{dueLabel(i, queue.today)}{i.date && i.bucket === "te_laat" ? ` (${i.date})` : ""}</span>
                  </span>
                  <span className="text-muted" aria-hidden>↗</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {shownWork.length < allWork.length && <Link href="/vandaag?volledig=1#werkvoorraad" className="btn-ghost mt-3">Toon alle {allWork.length} deals</Link>}
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <section className="card md:col-span-2" data-testid="kaart-vandaag">
          <h2 className="card-title">Deadlines deze week <span className="text-muted font-normal">{items.length} {items.length === 1 ? "project" : "projecten"}</span></h2>
          {items.length === 0 ? (
            <p className="text-sm text-muted">Geen projectdeadlines in de komende 7 dagen. Klantopvolging staat in de werkvoorraad.</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.slice(0, 6).map((i, n) => (
                <li key={n} data-testid="vandaag-item">
                  <Link href={i.href} className="flex items-start gap-3 py-2 hover:bg-bg rounded-lg px-1">
                    <span data-overdue={i.overdue} className={`mt-1.5 size-2 rounded-full shrink-0 ${i.overdue ? "bg-danger" : "bg-gold"}`} />
                    <span className="flex-1">
                      <span className="block text-sm font-medium">{i.title}</span>
                      <span className={`block text-xs ${i.overdue ? "text-danger" : "text-muted"}`}>{i.detail}</span>
                    </span>
                    <span className="text-muted" aria-hidden>↗</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="md:col-span-2"><IntakeRuns runs={runs} hasActiveKey={keys.some((k) => !k.revoked_at)} now={now} /></div>

        {/* Omzet deze maand */}
        <section className="card" data-testid="kaart-omzet">
          <h2 className="card-title">Omzet deze maand</h2>
          <Amount sum={realized} to="SRD" className="text-3xl font-semibold" />
          {revenueGoal ? (
            <>
              <div className="mt-4 h-2 rounded-full bg-bg overflow-hidden"><div className="h-full bg-gold" style={{ width: `${revenuePct}%` }} /></div>
              <p className="mt-2 text-xs text-muted">{revenuePct}% van doel SRD {revenueGoal.target.toLocaleString("nl-NL")}</p>
            </>
          ) : <p className="mt-3 text-xs text-muted">Stel een omzetdoel in (doel met de naam “Omzet”).</p>}
          <p className="mt-3 text-xs text-muted">Vaste inkomsten: <Amount sum={monthlyRecurring} to="SRD" inline className="font-medium text-ink" /> /mnd</p>
        </section>

        {/* Open deals */}
        <section className="card" data-testid="kaart-deals">
          <h2 className="card-title">Open deals <Link href="/pipeline" className="text-muted" aria-label="Naar pipeline">↗</Link></h2>
          <div className="text-3xl font-semibold">{openDeals.length}</div>
          <p className="mt-2 text-xs text-muted">
            {waiting.length > 0 ? <><Link href="/pipeline?tab=wacht" className="font-medium text-accent hover:underline">{waiting.length} wachten op reactie</Link>{remindersDue.length > 0 && <span className="text-orange-700"> · {remindersDue.length} herinnering{remindersDue.length > 1 ? "en" : ""} klaar</span>}: {waiting.map((d) => d.contact_name).join(", ")}</> : "Niemand wacht op een reactie."}
          </p>
          <p className="mt-2 flex flex-wrap gap-2 text-xs" data-testid="deals-vandaag">
            <Link href="/pipeline?vandaag=nieuw" className="pill">{pipeToday.added.length} nieuw vandaag</Link>
            <Link href="/pipeline?vandaag=gewonnen" className="pill">{pipeToday.won.length} gewonnen vandaag</Link>
          </p>
        </section>

        {/* Funnel */}
        <section className="card" data-testid="kaart-funnel">
          <h2 className="card-title">Funnel <span className="pill">90 dagen</span></h2>
          <div className="relative mx-auto size-44">
            {[
              { v: f.interacties, cls: "inset-0 bg-bg", pos: "top-2" },
              { v: f.gesprek, cls: "inset-5 bg-line", pos: "top-8" },
              { v: f.offerte, cls: "inset-11 bg-black/20", pos: "top-14" },
              { v: f.gewonnen, cls: "inset-[4.25rem] bg-gold", pos: "" },
            ].map((c, i) => (
              <div key={i} className={`absolute rounded-full ${c.cls} grid ${i === 3 ? "place-items-center" : "justify-items-center"}`}>
                <span className={`${i === 3 ? "" : "mt-1.5"} text-xs font-semibold`}>{c.v}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-muted">interacties › gesprek › offerte › gewonnen</p>
        </section>

        <section className="card md:col-span-2" data-testid="kaart-opdrachten">
          <h2 className="card-title">Opdrachten <Link href={tasksHref()} className="text-sm font-normal text-accent hover:underline">Naar opdrachten</Link></h2>
          <p className="text-sm text-muted">{stats.open} open · {stats.overdue} te laat · {stats.blocked} geblokkeerd</p>
          {attention.length > 0 ? (
            <ul className="mt-2 divide-y divide-line">
              {attention.slice(0, 3).map((task) => (
                <li key={task.id}>
                  <Link href={tasksHref({}, task.id)} className="block rounded-lg px-1 py-2 hover:bg-bg">
                    <span className="block break-words text-sm font-medium">{task.title}</span>
                    <span className="block text-xs text-muted">
                      <span className={taskIsOverdue(task, today) || task.status === "geblokkeerd" ? "text-red-800" : "text-navy"}>
                        {taskIsOverdue(task, today) ? "Te laat" : task.due_date === today ? "Vandaag" : TASK_STATUS_LABELS[task.status]}
                      </span>
                      {" · "}{TASK_WORKSTREAM_LABELS[task.workstream]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Geen verlopen, geblokkeerde of vandaag geplande opdrachten.</p>}
        </section>

        {/* Doelen */}
        <section className="card" data-testid="kaart-doelen">
          <h2 className="card-title">Doelen <AddGoal defaultDeadline={format(addDays(todayDate, 90), "yyyy-MM-dd")} /></h2>
          {otherGoals.length === 0 ? <p className="text-sm text-muted">Nog geen doelen.</p> : (
            <ul className="space-y-3">
              {otherGoals.map((g) => {
                const p = goalProgress(g, now);
                const left = differenceInCalendarDays(parseISO(g.deadline), todayDate);
                return (
                  <li key={g.id} className="text-sm">
                    <div className="flex justify-between gap-2"><span className="font-medium">{g.title}</span><GoalStep id={g.id} current={g.current} /></div>
                    <div className="mt-1 h-1.5 rounded-full bg-fill overflow-hidden"><div className={`h-full ${p.onSchedule ? "bg-accent" : "bg-danger"}`} style={{ width: `${p.pct}%` }} /></div>
                    <div className="mt-1 flex justify-between text-xs text-muted">
                      <span>{p.pct >= 100 ? "Gehaald" : p.onSchedule ? "Op schema" : "Achter op schema"}</span>
                      <span>{g.current.toLocaleString("nl-NL")} / {g.target.toLocaleString("nl-NL")}{p.pct < 100 && ` · nog ${Math.max(0, left)} dagen`}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Weekritme */}
        <section className="card" data-testid="kaart-week">
          <h2 className="card-title">Deze week <span className="text-muted font-normal">week {format(todayDate, "I")}</span></h2>
          <WeekRhythm week={week} today={today} done={data.routine.filter((r) => r.done).map((r) => r.date)} />
          <p className="mt-3 text-xs text-muted">Een vinkje = je dagelijkse outreach gedaan. De rode ring is vandaag.</p>
        </section>

        {/* Vastleggen */}
        <section className="card" data-testid="kaart-vastleggen">
          <h2 className="card-title">Vastleggen</h2>
          <QuickNote />
          <ul className="mt-3 space-y-1 text-sm">
            {notes.map((n) => <li key={n.id} className="text-muted">• {n.body}</li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
