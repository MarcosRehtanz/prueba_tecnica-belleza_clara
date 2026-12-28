/**
 * Períodos de la pantalla Caja: día, semana (lunes a domingo), mes o rango
 * libre, y el período anterior con el que se compara. Puro (sin DOM).
 */
import type { CajaSearch, CashPeriod } from "@belleza-clara/shared";
import { addDays, fromDateKey, longDate, monthLabel, startOfWeek, toDateKey, todayKey, weekDays, weekRangeLabel } from "./calendar.js";

export interface Period {
  from: string;
  to: string;
}

export interface ResolvedPeriod extends Period {
  periodo: CashPeriod;
  /** Día ancla (navegación). */
  anchor: string;
  /** Título del período ("marzo 2027", "10 – 16 mar 2027"…). */
  label: string;
  /** Período de comparación y su rótulo corto para las tarjetas ("vs. 1–15 feb"). */
  previous: Period & { label: string };
  /** ¿Incluye hoy? (el período está en curso). */
  current: boolean;
}

const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Días entre dos fechas (`b − a`). */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromDateKey(b).getTime() - fromDateKey(a).getTime()) / 86_400_000);
}

function monthBounds(key: string): Period {
  const d = fromDateKey(key);
  return { from: toDateKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: toDateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

/** `2027-02-01`…`2027-02-15` → `1–15 feb`; mismo día → `15 feb`. */
function shortRange({ from, to }: Period): string {
  const f = fromDateKey(from);
  const t = fromDateKey(to);
  const tm = MONTH_SHORT[t.getMonth()] ?? "";
  if (from === to) return `${t.getDate()} ${tm}`;
  const sameMonth = f.getMonth() === t.getMonth() && f.getFullYear() === t.getFullYear();
  return sameMonth ? `${f.getDate()}–${t.getDate()} ${tm}` : `${f.getDate()} ${MONTH_SHORT[f.getMonth()] ?? ""} – ${t.getDate()} ${tm}`;
}

/**
 * Resuelve el período de la URL. Si el período está EN CURSO (incluye hoy),
 * se compara contra la misma cantidad de días del anterior: el 15 de marzo se
 * compara 1–15 mar contra 1–15 feb, no contra febrero entero.
 */
export function resolvePeriod(search: CajaSearch, today: string = todayKey()): ResolvedPeriod {
  const periodo: CashPeriod = search.periodo ?? "mes";
  const anchor = search.fecha ?? today;
  let from: string;
  let to: string;
  let label: string;
  let prev: Period;
  switch (periodo) {
    case "dia":
      from = to = anchor;
      label = longDate(anchor);
      prev = { from: addDays(anchor, -1), to: addDays(anchor, -1) };
      break;
    case "semana": {
      const days = weekDays(anchor);
      from = days[0] ?? anchor;
      to = days[6] ?? anchor;
      label = weekRangeLabel(days);
      prev = { from: addDays(from, -7), to: addDays(to, -7) };
      break;
    }
    case "mes": {
      ({ from, to } = monthBounds(anchor));
      label = monthLabel(anchor);
      prev = monthBounds(addDays(from, -1));
      break;
    }
    case "rango": {
      const a = search.desde ?? anchor;
      const b = search.hasta ?? a;
      [from, to] = a <= b ? [a, b] : [b, a];
      label = from === to ? longDate(from) : `${shortRange({ from, to })} ${fromDateKey(to).getFullYear()}`;
      const len = daysBetween(from, to);
      prev = { from: addDays(from, -len - 1), to: addDays(from, -1) };
      break;
    }
  }
  const current = from <= today && today <= to;
  if (current && periodo !== "dia") {
    // en curso: mismos días transcurridos (sin pasarse del fin del anterior)
    const elapsed = daysBetween(from, today);
    const cut = addDays(prev.from, elapsed);
    prev = { from: prev.from, to: cut < prev.to ? cut : prev.to };
  }
  return { periodo, anchor, from, to, label, current, previous: { ...prev, label: `vs. ${shortRange(prev)}` } };
}

/** Búsqueda del período siguiente (`+1`) o anterior (`-1`). */
export function shiftPeriod(search: CajaSearch, direction: 1 | -1, today: string = todayKey()): CajaSearch {
  const p = resolvePeriod(search, today);
  switch (p.periodo) {
    case "dia":
      return { ...search, fecha: addDays(p.anchor, direction) };
    case "semana":
      return { ...search, fecha: addDays(startOfWeek(p.anchor), 7 * direction) };
    case "mes":
      return { ...search, fecha: direction > 0 ? addDays(p.to, 1) : monthBounds(addDays(p.from, -1)).from };
    case "rango": {
      const len = daysBetween(p.from, p.to) + 1;
      return { ...search, desde: addDays(p.from, len * direction), hasta: addDays(p.to, len * direction) };
    }
  }
}

/** `AAAA-MM` del período (para repetir los gastos fijos del mes). */
export function monthOf(key: string): string {
  return key.slice(0, 7);
}

/** Querystring `desde=…&hasta=…` de un período. */
export function rangeQuery(p: Period): string {
  return `desde=${p.from}&hasta=${p.to}`;
}
