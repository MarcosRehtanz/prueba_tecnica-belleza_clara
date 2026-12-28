import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PagedAppointments } from "@belleza-clara/shared";
import { apiFetch, isAbort } from "../api/client.js";

export type AgendaStatus = "loading" | "ok" | "error";

/** Función de consulta inyectable (los tests simulan desorden con ella) [5]. */
export type AgendaFetcher = (query: string, signal: AbortSignal) => Promise<PagedAppointments>;

/** `b=2&a=1` → `a=1&b=2`: clave canónica para comparar consultas. */
function normalizeQuery(query: string): string {
  if (!query.includes("&")) return query;
  return query.split("&").sort().join("&");
}

export interface AgendaResult {
  data: PagedAppointments | null;
  status: AgendaStatus;
}

/**
 * Consulta paginada de la agenda sincronizada con los filtros de la URL [4].
 * Protege contra respuestas fuera de orden [5] con DOS mecanismos:
 *  - AbortController: cancela el fetch en vuelo cuando cambian los filtros.
 *  - Secuencia monótona (`latest`): cada consulta toma un número creciente y
 *    SOLO se aplica si sigue siendo la última emitida. Si una respuesta llega
 *    tarde (el abort no la cortó a tiempo, o `fetcher` es inyectable en tests
 *    y resuelve desordenada), se descarta: nunca gana una búsqueda vieja.
 * `fetcher` es inyectable para poder probar el escenario de desorden [5].
 */
export function useAgendaQuery(
  query: string,
  fetcher?: AgendaFetcher,
) {
  const [data, setData] = useState<PagedAppointments | null>(null);
  const [status, setStatus] = useState<AgendaStatus>("loading");
  // Hay una consulta en vuelo (también con datos en pantalla): alimenta aria-busy.
  const [fetching, setFetching] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const latestRef = useRef(0);
  const dataRef = useRef<PagedAppointments | null>(null);
  dataRef.current = data;
  // El fetcher vive en un ref: cambiar la IDENTIDAD de la función (p. ej. una
  // lambda inline del llamador) NO re-dispara el efecto. Solo importa la QUERY.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  // Clave estable: ordena los parámetros para que "a=1&b=2" y "b=2&a=1"
  // sean la misma consulta (evita refetches por objetos search de nueva identidad).
  const queryKey = useMemo(() => normalizeQuery(query), [query]);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++latestRef.current;
    // Solo mostrar skeleton cuando no hay NADA en pantalla. Si ya hay datos,
    // la vista anterior queda visible mientras llega la nueva respuesta
    // (aria-busy informa); esto corta el parpadeo skeleton↔tabla [6].
    const hasData = dataRef.current !== null;
    if (!hasData) setStatus("loading");
    setFetching(true);
    const isStale = () => seq !== latestRef.current; // ¿nos superó una consulta más nueva?
    const run = fetcherRef.current ?? ((q: string, signal: AbortSignal) => apiFetch<PagedAppointments>(`/api/appointments?${q}`, { signal }));
    run(queryKey, controller.signal)
      .then((result) => {
        if (isStale()) return; // respuesta vieja descartada [5]
        setData(result);
        setStatus("ok");
        setFetching(false);
      })
      .catch((error) => {
        if (isAbort(error) || isStale()) return; // cancelado o superado: silencioso
        setStatus("error");
        setFetching(false);
      });
    return () => controller.abort();
  }, [queryKey, reloadKey]);

  const retry = () => setReloadKey((k) => k + 1);

  // Funciones ESTABLES (solo dependen de setData): el consumidor puede ponerlas
  // en useCallback sin provocar re-renders ni re-consultas encadenadas.
  /** Aplica un parche local a una fila ya persistida (usado por el optimista [3]). */
  const patchRow = useCallback((id: string, patch: Partial<PagedAppointments["items"][number]>) => {
    setData((current) =>
      current
        ? { ...current, items: current.items.map((a) => (a.id === id ? { ...a, ...patch } : a)) }
        : current,
    );
  }, []);

  /**
   * Parche local combinado (optimista [3]): actualiza la fila Y el resumen de
   * caja en el mismo setState para que UI y tarjeta cambien/revertidan juntas.
   * `revert` restaura el snapshot previo cuando el servidor falla.
   */
  const patchOptimistic = useCallback((
    id: string,
    rowPatch: Partial<PagedAppointments["items"][number]>,
    summaryPatch: (summary: PagedAppointments["summary"]) => PagedAppointments["summary"],
  ) => {
    setData((current) =>
      current
        ? { ...current, items: current.items.map((a) => (a.id === id ? { ...a, ...rowPatch } : a)), summary: summaryPatch(current.summary) }
        : current,
    );
  }, []);

  /**
   * Reversión [3]: deshace SOLO el cambio de esta cita (cambio inverso sobre el
   * resumen), y solo si la fila sigue en pantalla con el estado optimista.
   * Restaurar una foto entera del resumen pisaba otros cambios concurrentes o
   * los datos de un filtro recién cargado; si la fila ya no está, los datos
   * actuales vinieron del servidor y son la verdad: no se toca nada.
   */
  const revertOptimistic = useCallback((
    id: string,
    expectedStatus: PagedAppointments["items"][number]["status"],
    rowPatch: Partial<PagedAppointments["items"][number]>,
    summaryPatch: (summary: PagedAppointments["summary"]) => PagedAppointments["summary"],
  ) => {
    setData((current) => {
      if (!current) return current;
      const row = current.items.find((a) => a.id === id);
      if (!row || row.status !== expectedStatus) return current;
      return { ...current, items: current.items.map((a) => (a.id === id ? { ...a, ...rowPatch } : a)), summary: summaryPatch(current.summary) };
    });
  }, []);

  return { data, status, fetching, retry, patchRow, patchOptimistic, revertOptimistic };
}

export type UseAgendaQueryResult = ReturnType<typeof useAgendaQuery>;
