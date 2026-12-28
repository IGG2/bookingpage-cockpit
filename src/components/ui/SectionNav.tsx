"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = {
  Verkoop: [
    { href: "/pipeline", label: "Pipeline" },
    { href: "/klanten", label: "Klanten" },
    { href: "/verkoop/koude-leads", label: "Koude leads" },
    { href: "/verkoop/reacties", label: "Reactie-inbox" },
    { href: "/outreach/agent", label: "Agent" },
    { href: "/outreach", label: "Contactmomenten" },
    { href: "/verkoop/resultaten", label: "Resultaten" },
  ],
  Uitvoering: [
    { href: "/projecten", label: "Projecten" },
    { href: "/opdrachten", label: "Opdrachten" },
    { href: "/templates", label: "Templates" },
  ],
};

export function SectionNav({ section }: { section: keyof typeof sections }) {
  const path = usePathname();
  return (
    <nav aria-label={section} className="flex flex-wrap gap-1.5 border-b border-line pb-3">
      {sections[section].map(({ href, label }) => (
        <Link key={href} href={href} aria-current={path === href || (href === "/klanten" && path.startsWith("/klanten/")) ? "page" : undefined} className="chip min-h-9">
          {label}
        </Link>
      ))}
    </nav>
  );
}
