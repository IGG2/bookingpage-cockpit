import { Nav } from "@/components/ui/Nav";
import { isDemo } from "@/lib/env";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh md:flex">
      <Nav />
      <main className="flex-1 min-w-0 p-4 pb-24 md:p-6 md:pb-6 max-w-[1400px] mx-auto w-full">
        {isDemo() && <p className="mb-3 pill bg-gold-soft! text-navy!">Demo-modus · voorbeelddata, niets wordt opgeslagen</p>}
        {children}
      </main>
    </div>
  );
}
