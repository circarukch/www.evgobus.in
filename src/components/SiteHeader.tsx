import Link from "next/link";
import { Logo } from "@/components/Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="rounded-lg">
          <Logo />
        </Link>
        <p className="hidden text-sm font-medium text-brand-800 sm:block">Electric travel, end to end.</p>
      </div>
    </header>
  );
}
