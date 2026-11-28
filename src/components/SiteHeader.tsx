import Link from "next/link";
import { Logo } from "@/components/Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="rounded-lg">
          <Logo />
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold">
          <span className="hidden text-brand-800 md:inline">Electric travel, end to end.</span>
          <Link href="/manage" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
            My booking
          </Link>
        </nav>
      </div>
    </header>
  );
}
