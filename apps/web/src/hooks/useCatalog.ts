import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";

export type QueryStatus = "loading" | "ok" | "error";

/**
 * Estado de un catálogo: consulta al montar con cancelación [5], reintento,
 * y mutaciones locales tras crear/editar. Reutilizado por Servicios y Empleadas.
 */
export function useCatalog<T extends { id: string }>(path: string) {
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<QueryStatus>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    apiFetch<T[]>(path, { signal: controller.signal })
      .then((data) => {
        setItems(data);
        setStatus("ok");
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setStatus("error");
      });
    return () => controller.abort();
  }, [path, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  /** Inserta o reemplaza localmente una fila ya persistida (evita un segundo fetch). */
  const upsert = useCallback((item: T) => {
    setItems((list) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]));
  }, []);

  return { items, status, retry, upsert };
}
