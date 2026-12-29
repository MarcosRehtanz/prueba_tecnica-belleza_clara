import { useEffect, useState, type JSX } from "react";
import { OVERLAP_WINDOW_MIN, type ListedAppointment } from "@belleza-clara/shared";
import { apiFetch, isAbort } from "../api/client.js";
import { Icon } from "./Icon.js";
import styles from "./OverlapWarning.module.css";

const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Citas de la misma empleada a menos de OVERLAP_WINDOW_MIN minutos. Consulta
 * a la API cuando cambian empleada o fecha y hora (con cancelación [5]).
 * Devuelve [] mientras no haya datos completos.
 */
export function useOverlaps(employeeId: string, dateTime: string, excludeId?: string): ListedAppointment[] {
  const [result, setResult] = useState<{ key: string; items: ListedAppointment[] }>({ key: "", items: [] });
  const key = `${employeeId}|${dateTime}|${excludeId ?? ""}`;
  const ready = Boolean(employeeId) && DATETIME.test(dateTime);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ employeeId, dateTime, ...(excludeId ? { excludeId } : {}) });
    apiFetch<ListedAppointment[]>(`/api/appointments/conflicts?${qs.toString()}`, { signal: controller.signal })
      .then((items) => setResult({ key, items }))
      .catch((error) => { if (!isAbort(error)) setResult({ key, items: [] }); });
    return () => controller.abort();
  }, [key, ready, employeeId, dateTime, excludeId]);
  // solo resultados del pedido ACTUAL (uno viejo nunca se muestra)
  return ready && result.key === key ? result.items : [];
}

/** Aviso (no bloquea): la empleada ya tiene otra cita muy cerca de ese horario. */
export function OverlapWarning({ overlaps, employeeName }: { overlaps: ListedAppointment[]; employeeName: string }): JSX.Element | null {
  if (overlaps.length === 0) return null;
  return (
    <div className={styles.warning} role="status">
      <Icon name="pendiente" size={16} />
      <div>
        <strong>{employeeName} ya tiene {overlaps.length === 1 ? "otra cita" : `${overlaps.length} citas`} a menos de {OVERLAP_WINDOW_MIN} minutos:</strong>
        <ul>
          {overlaps.map((a) => <li key={a.id}>{a.dateTime.slice(11, 16)} · {a.clientName} · {a.serviceName}</li>)}
        </ul>
        <span>Podés guardarla igual si las dos entran (por ejemplo, un servicio corto).</span>
      </div>
    </div>
  );
}
