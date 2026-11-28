import Link from "next/link";
import { setLocaleAction } from "@/app/lang/actions";
import { BoltIcon, Logo } from "@/components/Logo";
import { ENABLED_LOCALES, LOCALE_NAMES, getDict } from "@/i18n";
import { currentUser } from "@/lib/auth";

const SHORT: Record<string, string> = { en: "EN", te: "తె", hi: "हि" };

export async function SiteHeader() {
  const [user, { locale, t }] = await Promise.all([currentUser(), getDict()]);
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="shrink-0 rounded-lg">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-3">
          <span className="mr-1 hidden items-center gap-1 whitespace-nowrap rounded-full bg-leaf-50 px-2.5 py-1 text-xs font-bold text-leaf-700 ring-1 ring-leaf-500/30 min-[400px]:inline-flex sm:mr-2 sm:text-sm">
            <BoltIcon className="h-3.5 w-3.5" /> {t.nav.electric}
          </span>
          {ENABLED_LOCALES.length > 1 && (
            <form action={setLocaleAction} aria-label={t.nav.language} className="flex rounded-lg bg-slate-100 p-0.5">
              {ENABLED_LOCALES.map((l) => (
                <button
                  key={l}
                  name="locale"
                  value={l}
                  lang={l}
                  title={LOCALE_NAMES[l]}
                  aria-pressed={l === locale}
                  className={`min-h-8 min-w-8 rounded-md px-1.5 text-xs font-bold ${
                    l === locale ? "bg-white text-brand-900 shadow-sm" : "text-slate-500 hover:text-brand-900"
                  }`}
                >
                  {SHORT[l]}
                </button>
              ))}
            </form>
          )}
          {user && (user.role === "ADMIN" || user.role === "OPERATOR") && (
            <Link href="/admin" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
              Admin
            </Link>
          )}
          {user?.role === "CONDUCTOR" && (
            <Link href="/conductor" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
              Boarding
            </Link>
          )}
          {user?.role === "AGENT" && (
            <Link href="/agent" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
              Agent
            </Link>
          )}
          <Link href="/manage" className="hidden rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50 md:inline">
            {t.nav.findBooking}
          </Link>
          <Link
            href={user ? "/trips" : "/login"}
            className="whitespace-nowrap rounded-lg bg-brand-50 px-2.5 py-1.5 text-brand-900 hover:bg-brand-100"
          >
            {user ? t.nav.myTrips : t.nav.login}
          </Link>
        </nav>
      </div>
    </header>
  );
}
