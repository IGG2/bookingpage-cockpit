import { Nav, SettingsLink } from "@/components/ui/Nav";
import { isDemo } from "@/lib/env";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh md:flex">
      <Nav />
      <main className="flex-1 min-w-0 w-full max-w-[1320px] mx-auto px-4 pt-5 pb-28 md:px-10 md:pt-9 md:pb-12">
        <div className="mb-2 flex justify-end md:hidden"><SettingsLink mobile /></div>
        {isDemo() && (
          <p className="mb-4 md:mb-5 inline-flex items-center gap-2 rounded-full bg-gold-soft px-3 py-1 text-[13px] text-amber-900">
            <span aria-hidden className="size-1.5 rounded-full bg-gold" /><span>Demo-modus: voorbeelddata<span className="hidden sm:inline">, er wordt niets opgeslagen</span></span>
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
