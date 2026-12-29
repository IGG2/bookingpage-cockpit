"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Lijniconen in de geest van SF Symbols: 24px raster, ronde uiteinden, één lijndikte. */
const ICONS: Record<string, React.ReactNode> = {
  offertes: <><path d="M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h5" /></>,
  pricing: <><path d="M3 4h9l9 9-8 8L3 11z" /><circle cx="8" cy="8.5" r="1.4" /></>,
  vandaag: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></>,
  pipeline: <><rect x="3" y="4" width="5" height="16" rx="1.6" /><rect x="9.5" y="4" width="5" height="11" rx="1.6" /><rect x="16" y="4" width="5" height="7" rx="1.6" /></>,
  projecten: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-10Z" /></>,
  financien: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 9.5h19M6.5 15h4" /></>,
  koppelingen: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1m0-13.4-2.1 2.1m-9.2 9.2-2.1 2.1" /><circle cx="12" cy="12" r="6.5" /></>,
};
function Icon({ name, className = "" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden className={className}>{ICONS[name]}</svg>
  );
}

const ITEMS = [
  { href: "/vandaag", label: "Vandaag", icon: "vandaag", paths: ["/vandaag"] },
  { href: "/pipeline", label: "Verkoop", icon: "pipeline", paths: ["/pipeline", "/outreach", "/verkoop"] },
  { href: "/projecten", label: "Uitvoering", icon: "projecten", paths: ["/projecten", "/opdrachten", "/salons", "/templates"] },
  { href: "/financien", label: "Financiën", icon: "financien", paths: ["/financien"] },
  { href: "/offertes", label: "Offertes", icon: "offertes", paths: ["/offertes"] },
  { href: "/pricing", label: "Pricing", icon: "pricing", paths: ["/pricing"] },
];

export function SettingsLink({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const active = path === "/koppelingen" || path === "/infrastructure";
  return (
    <Link href="/koppelingen" aria-label="Instellingen en koppelingen" aria-current={active ? "page" : undefined}
      className={mobile ? "btn-ghost inline-flex size-10 items-center justify-center p-0" : "mt-auto hidden items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted hover:bg-black/5 md:flex"}>
      <Icon name="koppelingen" className="size-[18px] text-accent" />
      {!mobile && "Instellingen"}
    </Link>
  );
}

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Hoofdmenu"
      className="fixed bottom-0 inset-x-0 z-20 flex justify-around border-t border-black/10 bg-white/80 px-1 pt-1.5
                 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-xl backdrop-saturate-150
                 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:justify-start md:gap-0.5 md:border-t-0 md:border-r
                 md:bg-white/55 md:px-3 md:pt-6 md:pb-4">
      <div className="mb-6 hidden items-center gap-2.5 px-2.5 md:flex">
        <span aria-hidden className="grid size-9 place-items-center rounded-[10px] bg-gradient-to-b from-[#2b8cff] to-accent text-[17px] font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_1px_2px_rgb(0_0_0/0.15)]">b</span>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-[-0.02em]">Cockpit</div>
          <div className="text-xs text-muted">bookingpage.sr</div>
        </div>
      </div>
      {ITEMS.map((i) => {
        const active = path.endsWith("/offerte") ? i.icon === "offertes"
          : i.paths.some((prefix) => path === prefix || path.startsWith(prefix + "/"));
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-0.5 text-[10px] max-[360px]:text-[9px] font-medium tracking-normal transition-colors
              md:min-h-0 md:flex-row md:justify-start md:gap-2.5 md:px-2.5 md:py-[7px] md:text-[14px] md:font-normal md:tracking-[-0.01em]
              ${active ? "text-accent md:bg-black/[0.07] md:text-ink md:font-medium" : "text-muted md:text-ink/85 md:hover:bg-black/[0.04]"}`}>
            <Icon name={i.icon} className={`size-6 md:size-[18px] ${active ? "text-accent" : "md:text-accent"}`} />
            {i.label}
          </Link>
        );
      })}
      <SettingsLink />
    </nav>
  );
}
