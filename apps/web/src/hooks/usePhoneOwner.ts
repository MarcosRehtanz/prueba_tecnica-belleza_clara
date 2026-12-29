import { useEffect, useState } from "react";
import type { Client } from "@belleza-clara/shared";
import { apiFetch, isAbort } from "../api/client.js";

/**
 * Clienta que ya tiene ese teléfono (o null). Consulta mientras se escribe,
 * con espera entre teclas y cancelación [5]; solo responde al texto actual.
 */
export function usePhoneOwner(phone: string): Client | null {
  const digits = phone.replace(/[^0-9]/g, "");
  const [result, setResult] = useState<{ phone: string; client: Client | null }>({ phone: "", client: null });
  useEffect(() => {
    if (digits.length < 6) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiFetch<{ client: Client | null }>(`/api/clients/lookup?phone=${encodeURIComponent(phone)}`, { signal: controller.signal })
        .then((r) => setResult({ phone, client: r.client }))
        .catch((error) => { if (!isAbort(error)) setResult({ phone, client: null }); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [phone, digits.length]);
  return digits.length >= 6 && result.phone === phone ? result.client : null;
}
