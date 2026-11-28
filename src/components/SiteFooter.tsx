import Link from "next/link";
import { getDict } from "@/i18n";

const LINKS = [
  { href: "/manage", label: "Find my booking" },
  { href: "/passes", label: "Passes" },
  { href: "/rewards", label: "EVGO Miles" },
  { href: "/developers", label: "Partner API" },
];

export async function SiteFooter() {
  const { t } = await getDict();
  return (
    <footer className="mt-16 bg-brand-950 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-8 text-sm text-brand-100/70">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 sm:px-6">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="font-semibold text-white/85 hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} EVGO Private Limited. {t.meta.tagline}
          </p>
          <p>{t.meta.allTimesIst}</p>
        </div>
      </div>
    </footer>
  );
}
