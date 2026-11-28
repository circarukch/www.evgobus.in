import Link from "next/link";
import { Logo } from "@/components/Logo";
import { currentUser } from "@/lib/auth";

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="rounded-lg">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-3">
          <span className="mr-2 hidden text-brand-800 lg:inline">Electric travel, end to end.</span>
          <Link
            href="/manage"
            className="hidden rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50 min-[400px]:inline"
          >
            Find booking
          </Link>
          <Link
            href={user ? "/trips" : "/login"}
            className="rounded-lg bg-brand-50 px-3 py-1.5 text-brand-900 hover:bg-brand-100"
          >
            {user ? "My trips" : "Log in"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
