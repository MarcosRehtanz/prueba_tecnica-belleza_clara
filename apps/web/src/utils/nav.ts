import { z } from "zod";
import { agendaFromSearchSchema } from "@belleza-clara/shared";
import { getStorage } from "./storage.js";

/** Clave del href de la agenda visitada por última vez (filtros + vista incluidos). */
const AGENDA_LAST_KEY = "belleza-clara.agenda.lastHref";

export function rememberAgendaLocation(href: string): void {
  try {
    localStorage.setItem(AGENDA_LAST_KEY, href);
  } catch {
    /* almacenamiento no disponible: el href en la URL de retorno sigue funcionando */
  }
}

export function lastAgendaHref(): string {
  return getStorage()?.getItem(AGENDA_LAST_KEY) ?? "/agenda";
}

/** Filtros/vista que acompañan la navegación a páginas hermanas (`?from=…`); mismo tipo del schema compartido [2]. */
export type AgendaFromSearch = NonNullable<z.output<typeof agendaFromSearchSchema>>;

/** Filtros/vista tal como viajan en la URL de /agenda. */
export interface AgendaBackSearch {
  q?: string;
  estado?: string;
  categoria?: string;
  fecha?: string;
  view?: string;
  page?: number;
}

/** Convierte un search de TanStack (puede venir coaccionado o crudo) en querystring. */
function encodeSearch(search: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null || value === "") continue;
    parts.push(`${key}=${encodeURIComponent(String(value))}`);
  }
  return parts.join("&");
}

/**
 * Search de retorno a /agenda [4]: usa el objeto `from` que las páginas hermanas
 * reciben como search param estructurado (`?from[view]=dia&from[fecha]=…`), y si
 * no viene nada, la última agenda recordada. validateSearch ya coaccionó los tipos.
 */
export function agendaBackSearch(from?: Partial<AgendaBackSearch>): AgendaBackSearch {
  const source: Partial<AgendaBackSearch> = from && Object.keys(from).length > 0 ? from : parseHref(lastAgendaHref());
  const out: AgendaBackSearch = {};
  if (source.q) out.q = source.q;
  if (source.estado) out.estado = source.estado;
  if (source.categoria) out.categoria = source.categoria;
  if (source.fecha) out.fecha = source.fecha;
  if (source.view) out.view = source.view;
  if (source.page && Number(source.page) > 1) out.page = Number(source.page);
  return out;
}

/** `/agenda?view=dia&fecha=2026-12-29` → sus search params. */
function parseHref(href: string): Partial<AgendaBackSearch> {
  try {
    const url = new URL(href, window.location.origin);
    if (!url.pathname.startsWith("/agenda")) return {};
    const out: Partial<AgendaBackSearch> = {};
    for (const [k, v] of url.searchParams) (out as Record<string, unknown>)[k] = v;
    return out;
  } catch {
    return {};
  }
}

export { encodeSearch };
