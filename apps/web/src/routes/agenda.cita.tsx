import { useCallback, useEffect, useState } from "react";
import { getRouteApi, useRouterState } from "@tanstack/react-router";
import {
  APPOINTMENT_STATUS_LABELS,
  SERVICE_CATEGORY_LABELS,
  type AppointmentStatus,
} from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { AgendaBackLink } from "../components/calendar/AgendaBackLink.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Modal } from "../components/Modal.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import { formatMoney } from "../utils/money.js";
import { agendaBackSearch } from "../utils/nav.js";
import styles from "./Agenda.module.css";
import cal from "../components/calendar/Calendar.module.css";

const routeApi = getRouteApi("/agenda/cita/$id");
const SIMULATE_KEY = "belleza-clara.simulateError";

interface FichaAppointment {
  id: string;
  clientName: string;
  clientPhone: string;
  serviceName: string;
  serviceCategory: keyof typeof SERVICE_CATEGORY_LABELS | null;
  employeeName: string;
  dateTime: string;
  status: AppointmentStatus;
  precioCobrado: number;
  notes?: string;
}

/** Ficha de cita con acciones de estado (mismo flujo optimista que la lista) [3]. */
export function AgendaCitaPage() {
  const { id } = routeApi.useParams();
  const navigate = routeApi.useNavigate();
  const historyState = useRouterState({ select: (rs) => rs.location.state });
  const { notify } = useToast();
  const [data, setData] = useState<FichaAppointment | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [confirm, setConfirm] = useState<"completed" | "cancelled" | null>(null);
  const simulateError = localStorage.getItem(SIMULATE_KEY) === "1";

  const load = useCallback(() => {
    setStatus("loading");
    apiFetch<FichaAppointment>(`/api/appointments/${id}`)
      .then((d) => { setData(d); setStatus("ok"); })
      .catch(() => setStatus("error"));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function apply(next: "completed" | "cancelled") {
    if (!data) return;
    const previous = data.status;
    setConfirm(null);
    setData({ ...data, status: next }); // optimista en la ficha
    try {
      await apiFetch(`/api/appointments/${data.id}/status${simulateError ? "?simulateError=true" : ""}`, {
        method: "PATCH",
        body: { status: next },
      });
      notify("success", `Cita marcada como ${APPOINTMENT_STATUS_LABELS[next]}.`);
      void navigate({ to: "/agenda", search: agendaBackSearch(historyState) as never });
    } catch (error) {
      setData({ ...data, status: previous }); // reversión
      notify(
        "error",
        error instanceof ApiError && error.message
          ? `No se pudo guardar: ${error.message} (se revirtió)`
          : "No se pudo guardar la cita. Se revirtió el cambio.",
      );
    }
  }

  if (status === "loading") return <Skeleton rows={5} />;
  if (status === "error") return <ErrorState message="No pudimos cargar la cita." onRetry={load} />;
  if (!data) return <EmptyState title="La cita no existe." />;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Cita · {data.clientName}</h1>
        <AgendaBackLink className={styles.clear} state={historyState}>Volver a la agenda</AgendaBackLink>
      </div>

      <section className={cal.monthCell} aria-label="Detalle de la cita" style={{ maxWidth: 520 }}>
        <dl className={styles.confirmList}>
          <div><dt><strong>Fecha y hora</strong></dt><dd>{data.dateTime.replace("T", " ")}</dd></div>
          <div><dt><strong>Clienta</strong></dt><dd>{data.clientName} · {data.clientPhone}</dd></div>
          <div><dt><strong>Servicio</strong></dt><dd>{data.serviceName}{data.serviceCategory ? ` (${SERVICE_CATEGORY_LABELS[data.serviceCategory]})` : ""}</dd></div>
          <div><dt><strong>Empleada</strong></dt><dd>{data.employeeName}</dd></div>
          <div><dt><strong>Precio cobrado</strong></dt><dd>{formatMoney(data.precioCobrado)}</dd></div>
          <div><dt><strong>Estado</strong></dt><dd>{APPOINTMENT_STATUS_LABELS[data.status]}</dd></div>
          {data.notes && <div><dt><strong>Notas</strong></dt><dd>{data.notes}</dd></div>}
        </dl>

        {data.status === "pending" && (
          <div className={styles.rowActions} style={{ marginTop: 16 }}>
            <button type="button" className={styles.complete} onClick={() => setConfirm("completed")}>
              <Icon name="completar" /> Completar
            </button>
            <button type="button" className={styles.cancelBtn} onClick={() => setConfirm("cancelled")}>Cancelar cita</button>
          </div>
        )}
      </section>

      {confirm && (
        <Modal title={confirm === "completed" ? "Completar cita" : "Cancelar cita"} onClose={() => setConfirm(null)}>
          <p>
            {confirm === "completed"
              ? `¿Marcar la cita de ${data.clientName} (${data.dateTime.replace("T", " ")}) como completada?`
              : `¿Cancelar la cita de ${data.clientName} (${data.dateTime.replace("T", " ")})?`}
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.cancelBtn} onClick={() => setConfirm(null)}>Volver</button>
            <button type="button" className={confirm === "completed" ? styles.complete : styles.danger} onClick={() => void apply(confirm)}>
              Confirmar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
