import { getDict } from "@/i18n";

export async function SiteFooter() {
  const { t } = await getDict();
  return (
    <footer className="mt-16 bg-brand-950 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-8 text-sm text-brand-100/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          © {new Date().getFullYear()} EVGO Private Limited. {t.meta.tagline}
        </p>
        <p>{t.meta.allTimesIst}</p>
      </div>
    </footer>
  );
}
