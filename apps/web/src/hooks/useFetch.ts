import { useCallback, useEffect, useState } from "react";
import { apiFetch, isAbort } from "../api/client.js";
import type { QueryStatus } from "./useCatalog.js";

/**
 * GET con cancelación [5]: si cambia `path` (otro período) o `reloadKey`, la
 * consulta anterior se aborta y su respuesta se descarta. Conserva los datos
 * previos mientras recarga (la pantalla no parpadea a esqueleto). `null` = no pedir.
 */
export function useFetch<T>(path: string | null, reloadKey = 0) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<QueryStatus>("loading");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    setStatus("loading");
    apiFetch<T>(path, { signal: controller.signal })
      .then((d) => { setData(d); setStatus("ok"); })
      .catch((error) => { if (!isAbort(error)) setStatus("error"); });
    return () => controller.abort();
  }, [path, reloadKey, retryKey]);

  const retry = useCallback(() => setRetryKey((k) => k + 1), []);
  return { data, status, retry };
}
