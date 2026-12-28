import { z } from "zod";
import { agendaFromSearchSchema, agendaSearchSchema, type AgendaSearch } from "@belleza-clara/shared";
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

/** Filtros/vista tal como viajan en la URL de /agenda (validados por el schema compartido). */
export type AgendaBackSearch = AgendaSearch;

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
 * reciben como search param estructurado, y si no viene nada, la última agenda
 * recordada en localStorage. TODO pasa por `agendaSearchSchema` (con `catch`
 * por campo): un valor manipulado en localStorage se descarta en vez de
 * colarse tipado como válido.
 */
export function agendaBackSearch(from?: Partial<Record<keyof AgendaSearch, unknown>>): AgendaBackSearch {
  const source = from && Object.keys(from).length > 0 ? from : parseHref(lastAgendaHref());
  const parsed = agendaSearchSchema.parse(source);
  const out: AgendaBackSearch = {};
  if (parsed.q) out.q = parsed.q;
  if (parsed.estado) out.estado = parsed.estado;
  if (parsed.categoria) out.categoria = parsed.categoria;
  if (parsed.fecha) out.fecha = parsed.fecha;
  if (parsed.view) out.view = parsed.view;
  if (parsed.page && parsed.page > 1) out.page = parsed.page;
  return out;
}

/** `/agenda?view=dia&fecha=2026-12-29` → sus search params. */
function parseHref(href: string): Record<string, string> {
  try {
    const url = new URL(href, window.location.origin);
    if (!url.pathname.startsWith("/agenda")) return {};
    return Object.fromEntries(url.searchParams);
  } catch {
    return {};
  }
}

export { encodeSearch };
