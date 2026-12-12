import { t } from "../i18n";
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const ENGLISH_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n: number): string => String(n).padStart(2, "0");

/** «2026, nov 08 01:48» en hora local, con meses abreviados escritos a mano (no depende de la configuración regional). */
export function formatSyncDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}, ${t(MONTHS[d.getMonth()], ENGLISH_MONTHS[d.getMonth()])} ${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
