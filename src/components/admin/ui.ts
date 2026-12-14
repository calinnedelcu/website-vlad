export const INPUT = "border-line bg-paper text-ink mt-1 block w-full border px-3 py-3 text-base";
export const BUTTON = "bg-ink text-paper px-5 py-3 text-sm transition-opacity duration-300 hover:opacity-85 disabled:opacity-40";
export const BUTTON_LINE = "border-ink text-ink border px-5 py-3 text-sm transition-colors duration-300 hover:bg-paper-deep disabled:opacity-40";
export const BUTTON_DANGER = "border-bronze text-bronze border px-5 py-3 text-sm transition-colors duration-300 hover:bg-paper-deep disabled:opacity-40";

const dateTime = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Bucharest" });
const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeZone: "Europe/Bucharest" });
export const fmtDateTime = (iso: string): string => dateTime.format(new Date(iso));
export const fmtDate = (iso: string): string => date.format(new Date(iso));
