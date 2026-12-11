"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/vandaag", label: "Vandaag", icon: "◎" },
  { href: "/opdrachten", label: "Opdrachten", icon: "☷" },
  { href: "/pipeline", label: "Pipeline", icon: "▤" },
  { href: "/outreach", label: "Outreach", icon: "↗" },
  { href: "/projecten", label: "Projecten", icon: "▦" },
  { href: "/financien", label: "Financiën", icon: "₿" },
  { href: "/koppelingen", label: "Koppelingen", icon: "⚭" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Hoofdmenu"
      className="fixed bottom-0 inset-x-0 z-20 bg-card border-t border-line flex justify-around py-2
                 md:static md:shrink-0 md:flex-col md:justify-start md:gap-1 md:w-52 md:min-h-dvh md:border-t-0 md:border-r md:p-4">
      <div className="hidden md:flex items-center gap-2 mb-6 px-2">
        <span className="grid place-items-center size-8 rounded-lg bg-navy text-gold font-bold">b</span>
        <div><div className="text-sm font-semibold">Cockpit</div><div className="text-xs text-muted">bookingpage.sr</div></div>
      </div>
      {ITEMS.map((i) => {
        const active = path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={`flex flex-col md:flex-row items-center gap-1 md:gap-3 rounded-xl px-1 py-1 md:px-3 md:py-2 text-[11px] md:text-sm
              ${active ? "text-navy md:bg-navy md:text-white font-medium" : "text-muted hover:text-ink"}
              ${i.href === "/koppelingen" ? "hidden md:flex" : ""}`}>
            <span aria-hidden className={`text-base ${active ? "text-gold" : ""}`}>{i.icon}</span>{i.label}
          </Link>
        );
      })}
    </nav>
  );
}
