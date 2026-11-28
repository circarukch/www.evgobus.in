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
            <>
              <a href={`tel:${tel}`} className="font-bold tabular-nums text-white hover:text-leaf-400">
                {SUPPORT_PHONE}
              </a>
              <a
                href={`https://wa.me/${tel.replace("+", "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold text-white hover:brightness-110"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2m0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2m4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3" />
                </svg>
                WhatsApp
              </a>
            </>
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
