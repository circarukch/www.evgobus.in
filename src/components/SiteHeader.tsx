import Link from "next/link";
import { Logo } from "@/components/Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 bg-navy-900 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="rounded-lg">
          <Logo />
        </Link>
        <p className="hidden text-sm text-navy-100/80 sm:block">Electric travel, end to end.</p>
      </div>
    </header>
  );
}
