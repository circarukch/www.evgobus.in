// India has a single time zone with no daylight saving, so IST is a fixed
// UTC+05:30 offset. Every schedule time in the database is IST.
export const IST_OFFSET_MINUTES = 330;
const TZ = "Asia/Kolkata";

/** "2026-11-28" for the given instant, as seen in IST. */
export function istDateString(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(at);
}

/** Minutes after IST midnight for the given instant. */
export function istMinutesOfDay(at: Date = new Date()): number {
  const ist = new Date(at.getTime() + IST_OFFSET_MINUTES * 60_000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function isValidDateString(s: string | undefined | null): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function parseTime(s: string | undefined | null): number | null {
  const m = s?.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The UTC instant for an IST calendar date plus minutes after midnight. */
export function istInstant(date: string, minutes: number): Date {
  const base = Date.parse(`${date}T00:00:00Z`);
  return new Date(base + (minutes - IST_OFFSET_MINUTES) * 60_000);
}

/** ISO weekday (1 = Monday ... 7 = Sunday) of an IST calendar date. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function formatTime(at: Date, locale = "en"): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(at);
}

export function formatDay(date: string, style: "short" | "long" = "short", locale = "en"): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, {
    timeZone: "UTC",
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Milliseconds from now until `at` (negative once it has passed). */
export function msUntil(at: Date): number {
  return at.getTime() - Date.now();
}
