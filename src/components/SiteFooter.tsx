import { getDict } from "@/i18n";
import { SUPPORT_PHONE } from "@/lib/site";

export async function SiteFooter() {
  const { t } = await getDict();
  const tel = SUPPORT_PHONE.replace(/[^\d+]/g, "");
  return (
    <footer className="mt-16 bg-brand-950 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-8 text-sm text-brand-100/70">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 sm:px-6">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 text-leaf-400"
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
          <span className="font-semibold text-white/85">{t.footer.care}</span>
          {SUPPORT_PHONE ? (
            <a href={`tel:${tel}`} className="font-bold tabular-nums text-white hover:text-leaf-400">
              {SUPPORT_PHONE}
            </a>
          ) : (
            <span>{t.footer.careSoon}</span>
          )}
        </p>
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
