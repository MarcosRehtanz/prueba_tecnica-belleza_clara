import type { HistoryState } from "@tanstack/react-router";

/** href de la agenda visitada por última vez (filtros + vista incluidos). */
const AGENDA_LAST_KEY = "belleza-clara.agenda.lastHref";

export function rememberAgendaLocation(href: string): void {
  try {
    localStorage.setItem(AGENDA_LAST_KEY, href);
  } catch {
    /* almacenamiento no disponible: state.from de la navegación sigue funcionando */
  }
}

export function lastAgendaHref(): string {
  return localStorage.getItem(AGENDA_LAST_KEY) ?? "/agenda";
}

/** Filtros/vista tal como viajan en la URL de /agenda. */
export interface AgendaBackSearch {
  q?: string;
  estado?: string;
  categoria?: string;
  fecha?: string;
  view?: string;
  page?: number;
}

/**
 * Destino "volver a la agenda" [4]: prefiere el `state.from` del link (href exacto
 * de origen) y cae en la última agenda recordada. Extrae los search params para
 * navegar con ellos y que validateSearch los coaccione igual que al entrar directo.
 */
export function agendaBackSearch(state: HistoryState | undefined): AgendaBackSearch {
  const href = typeof state?.from === "string" ? state.from : lastAgendaHref();
  let params: URLSearchParams;
  try {
    const url = new URL(href, window.location.origin);
    if (!url.pathname.startsWith("/agenda")) return {};
    params = url.searchParams;
  } catch {
    return {};
  }
  const out: AgendaBackSearch & Record<string, string> = {};
  for (const [key, value] of params) out[key] = value;
  if (out.page) out.page = Number(out.page);
  return out;
}
