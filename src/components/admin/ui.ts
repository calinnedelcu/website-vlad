export const INPUT = "border-line bg-paper text-ink mt-1 block w-full border px-3 py-3 text-base";
export const BUTTON = "bg-ink text-paper px-5 py-3 text-sm transition-opacity duration-300 hover:opacity-85 disabled:opacity-40";
export const BUTTON_LINE = "border-ink text-ink border px-5 py-3 text-sm transition-colors duration-300 hover:bg-paper-deep disabled:opacity-40";
export const BUTTON_DANGER = "border-bronze text-bronze border px-5 py-3 text-sm transition-colors duration-300 hover:bg-paper-deep disabled:opacity-40";
/** A quiet text action, tall enough for a thumb. */
export const ACTION = "text-ink inline-block py-2 text-sm underline underline-offset-4 disabled:opacity-40";
/** An entry in a "⋯" menu. */
export const MENU_ITEM = "text-ink hover:bg-paper-deep block w-full px-4 py-3 text-left text-sm disabled:opacity-40";
/** One row of "Toate documentele": columns from `md` up, a title and one running line on phones. */
export const ROW = "min-w-0 flex-1 gap-x-6 md:grid md:grid-cols-[1.4fr_1fr_1fr_0.7fr_1fr] md:items-center";
export const CELL = "text-muted text-sm after:content-['_·_'] md:after:hidden";
export const LEGEND = "display-sm text-ink";
/** The page's main button: fixed to the bottom on phones, in the page from `md` up. */
export const BOTTOM_BAR =
  "border-line bg-paper max-md:m-0! fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t px-5 py-3 *:flex-1 *:text-center md:static md:border-0 md:p-0 md:*:flex-none";

const dateTime = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Bucharest" });
const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeZone: "Europe/Bucharest" });
export const fmtDateTime = (iso: string): string => dateTime.format(new Date(iso));
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" });
const time = new Intl.DateTimeFormat("ro-RO", { timeStyle: "short", timeZone: "Europe/Bucharest" });
/** "azi, 10:05", "ieri, 10:05" or the full date, by the calendar day in Bucharest. */
export function fmtWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = (Date.parse(day.format(now)) - Date.parse(day.format(d))) / 86_400_000;
  return days === 0 ? `azi, ${time.format(d)}` : days === 1 ? `ieri, ${time.format(d)}` : fmtDateTime(iso);
}
export const fmtDate = (iso: string): string => date.format(new Date(iso));
