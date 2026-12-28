/** Utilidades de calendario puro (sin DOM): semana lunes-domingo, franjas y grilla mensual. */
import { studioToday } from "@belleza-clara/shared";


export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** `Date` local → `AAAA-MM-DD`. */
export function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `AAAA-MM-DD` → `Date` local a medianoche (parseo manual para no usar UTC). */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1);
}

/** Suma días preservando medianoche local. */
export function addDays(key: string, days: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Lunes de la semana que contiene `key`. */
export function startOfWeek(key: string): string {
  const d = fromDateKey(key);
  const dow = (d.getDay() + 6) % 7; // lunes=0 … domingo=6
  return addDays(key, -dow);
}

/** Los 7 días (lunes→domingo) de la semana que contiene `key`. */
export function weekDays(key: string): string[] {
  const start = startOfWeek(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Días del mes de `key`, completados desde el lunes anterior hasta el domingo posterior. */
export function monthGrid(key: string): string[] {
  const anchor = fromDateKey(key);
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const lastOfMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const days: string[] = [];
  let cursor = startOfWeek(toDateKey(firstOfMonth));
  // recorre como máximo hasta cubrir el último día del mes (6 semanas máx.)
  for (let i = 0; i < 42; i++) {
    days.push(cursor);
    if (cursor >= toDateKey(lastOfMonth) && (fromDateKey(cursor).getDay() + 6) % 7 === 6) break;
    cursor = addDays(cursor, 1);
  }
  return days;
}

/** Hoy en clave local. */
/** Hoy en la zona horaria del estudio (no la del navegador). */
export function todayKey(): string {
  return studioToday();
}

const DAY_NAMES = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** `2026-12-28` → `lun` (nombre corto español, lunes primero). */
export function dayName(key: string): string {
  return DAY_NAMES[(fromDateKey(key).getDay() + 6) % 7] ?? "";
}

/** `2026-12-28` → `28 dic 2026`. */
export function longDate(key: string): string {
  const d = fromDateKey(key);
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()] ?? ""} ${d.getFullYear()}`;
}

/** Rango legible de la semana: `22 – 28 dic 2026`. */
export function weekRangeLabel(week: string[]): string {
  const first = fromDateKey(week[0] ?? "");
  const last = fromDateKey(week[6] ?? week[week.length - 1] ?? "");
  const sameMonth = first.getMonth() === last.getMonth();
  const f = `${first.getDate()}${sameMonth ? "" : ` ${MONTH_NAMES[first.getMonth()]}`}`;
  return `${f} – ${last.getDate()} ${MONTH_NAMES[last.getMonth()]} ${last.getFullYear()}`;
}

/** `2026-12-28` → `diciembre 2026`. */
export function monthLabel(key: string): string {
  const d = fromDateKey(key);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** `HH:mm` → minutos desde medianoche. */
export function timeToMinutes(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

/** Franjas horarias del día (para Día/Semana), 9:00–20:00 por defecto. */
export function daySlots(startHour = 9, endHour = 20, stepMin = 30): string[] {
  const out: string[] = [];
  for (let m = startHour * 60; m < endHour * 60; m += stepMin) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

/** ¿La cita (`dateTime` completo) cae en el día `key`? */
export function isOnDay(dateTime: string, key: string): boolean {
  return dateTime.slice(0, 10) === key;
}

/** Slot (franja de 30 min) que contiene una hora `HH:mm`; clampa al rango. */
export function slotFor(time: string, slots: string[]): number {
  const mins = timeToMinutes(time);
  let idx = slots.findIndex((slot) => timeToMinutes(slot) > mins);
  if (idx === -1) idx = slots.length;
  return Math.max(0, idx - 1);
}

/** `2026-12-28` → `28/12/2026` (formato de fecha de toda la app). */
export function formatDay(key: string): string {
  const [y, m, d] = key.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** `2027-03-10T09:30` → `10/03/2027 09:30`. */
export function formatDateTime(value: string): string {
  return `${formatDay(value)} ${value.slice(11, 16)}`;
}

/** Distancia en días legible: "hoy", "ayer", "hace 5 días", "mañana", "en 3 días". */
export function relativeDay(key: string, today: string = todayKey()): string {
  const diff = Math.round((fromDateKey(key.slice(0, 10)).getTime() - fromDateKey(today).getTime()) / 86_400_000);
  if (diff === 0) return "hoy";
  if (diff === -1) return "ayer";
  if (diff === 1) return "mañana";
  return diff < 0 ? `hace ${-diff} días` : `en ${diff} días`;
}
