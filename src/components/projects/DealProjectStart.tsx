"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startDealProjectAction } from "@/data/actions";
import { projectHref, projectTemplateHref } from "@/lib/project-build";
import { SERVICE_LABELS, SERVICE_TYPES, type Deal } from "@/lib/types";

export function DealProjectStart({ deal }: { deal: Pick<Deal, "id" | "service" | "stage"> & { projectId: string | null } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (deal.projectId) return <Link href={projectHref(deal.projectId)} className="btn-ghost">Open bouwproject</Link>;
  if (deal.stage === "verloren") return null;
  return (
    <form className="flex flex-wrap items-end gap-2" action={fd => start(async () => {
      setError("");
      try {
        const id = await startDealProjectAction(deal.id, String(fd.get("type") ?? ""));
        router.push(projectTemplateHref(id));
      } catch {
        setError("Het bouwproject kon niet worden geopend. Herlaad de kaart of probeer opnieuw.");
      }
    })}>
      <label className="text-xs text-muted">Projecttype
        <select name="type" defaultValue={deal.service ?? "booking"} className="input">
          {SERVICE_TYPES.map(type => <option key={type} value={type}>{SERVICE_LABELS[type]}</option>)}
        </select>
      </label>
      <button className="btn-primary" disabled={pending}>Start bouwproject</button>
      {error && <p className="basis-full text-xs text-danger" role="alert">{error}</p>}
    </form>
  );
}
