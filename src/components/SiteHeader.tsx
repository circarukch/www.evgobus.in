import Link from "next/link";
import { setLocaleAction } from "@/app/lang/actions";
import { Logo } from "@/components/Logo";
import { ENABLED_LOCALES, LOCALE_NAMES, getDict } from "@/i18n";
import { currentUser } from "@/lib/auth";
import { isHouseStaff } from "@/lib/operators";

const SHORT: Record<string, string> = { en: "EN", te: "తె", hi: "हि" };

/** Phones and folded foldables: icon over a short label. sm and up: icon beside the full label. */
const ITEM =
  "flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 text-[11px] leading-none sm:min-h-0 sm:flex-row sm:gap-1.5 sm:px-2.5 sm:py-2 sm:text-sm";

function TicketIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0 sm:h-4 sm:w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"
        strokeLinejoin="round"
      />
      <path d="M14 6v2m0 3v2m0 3v2" strokeLinecap="round" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0 sm:h-4 sm:w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0 sm:h-4 sm:w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" strokeLinecap="round" />
    </svg>
  );
}

export async function SiteHeader() {
  const [user, { locale, t }] = await Promise.all([currentUser(), getDict()]);
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="EVGO bus home" className="min-w-0 shrink rounded-lg">
          <Logo />
        </Link>
        <nav className="flex items-center gap-0.5 text-sm font-semibold sm:gap-1.5">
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
          {user && (user.role === "ADMIN" || isHouseStaff(user)) && (
            <Link href="/admin" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
              Admin
            </Link>
          )}
          {user?.role === "OPERATOR" && !isHouseStaff(user) && (
            <Link href="/operator" className="rounded-lg px-2 py-1.5 text-brand-900 hover:bg-brand-50">
              Operator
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
          <Link href="/manage" className={`${ITEM} text-brand-900 hover:bg-brand-50`}>
            <TicketIcon />
            <span className="sm:hidden">{t.nav.manageShort}</span>
            <span className="hidden sm:inline">{t.nav.manageBookings}</span>
          </Link>
          <Link href="/contact" className={`${ITEM} text-brand-900 hover:bg-brand-50`}>
            <PhoneIcon />
            {t.nav.contact}
          </Link>
          <Link href={user ? "/trips" : "/login"} className={`${ITEM} bg-brand-50 text-brand-900 hover:bg-brand-100`}>
            <UserIcon />
            {user ? t.nav.myTrips : t.nav.login}
          </Link>
        </nav>
      </div>
    </header>
  );
}
