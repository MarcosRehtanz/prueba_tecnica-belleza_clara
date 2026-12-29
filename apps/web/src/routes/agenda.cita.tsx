import { useCallback, useEffect, useState, type JSX } from "react";
import { getRouteApi } from "@tanstack/react-router";
import {
  ACCOUNT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  SERVICE_CATEGORY_LABELS,
  canComplete,
  type AppointmentStatus,
  type PaymentMethod,
} from "@belleza-clara/shared";
import { ApiError, apiFetch, isAbort } from "../api/client.js";
import { AgendaBackLink } from "../components/calendar/AgendaBackLink.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { simulateQuery, useSimulateError } from "../hooks/useSimulateError.js";
import { StatusChangeDialog } from "../components/StatusChangeDialog.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { EditAppointmentForm } from "../components/EditAppointmentForm.js";
import { PaymentMethodField } from "../components/PaymentMethodField.js";
import { Button, buttonClass } from "../components/ui/Button.js";
import { StatusBadge } from "../components/ui/Badge.js";
import { Actions, DescriptionList, PageHeader, layoutStyles } from "../components/ui/Layout.js";
import { formatMoney } from "../utils/money.js";
import { dayName, formatDay, longDate, relativeDay } from "../utils/calendar.js";
import { Avatar } from "../components/ui/Avatar.js";
import { Icon } from "../components/Icon.js";
import { agendaBackSearch } from "../utils/nav.js";
import styles from "./Agenda.module.css";

const routeApi = getRouteApi("/agenda/cita/$id");

interface FichaAppointment {
  id: string;
  clientId: string;
  serviceId: string;
  employeeId: string;
  clientName: string;
  clientPhone: string;
  serviceName: string;
  serviceCategory: keyof typeof SERVICE_CATEGORY_LABELS | null;
  employeeName: string;
  dateTime: string;
  status: AppointmentStatus;
  precioCobrado: number;
  listPrice?: number;
  paymentMethod?: PaymentMethod;
  commissionPct?: number;
  notes?: string;
}

/** Ficha de cita con acciones de estado (mismo flujo optimista que la lista) [3]. */
export function AgendaCitaPage() {
  const { id } = routeApi.useParams();
  const navigate = routeApi.useNavigate();
  // `from`: filtros de la agenda de origen viajan en el search [4].
  const { from } = routeApi.useSearch();
  const { notify } = useToast();
  const [data, setData] = useState<FichaAppointment | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error" | "notFound">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [confirm, setConfirm] = useState<"completed" | "cancelled" | null>(null);
  // correcciones: editar (pendiente), reabrir (cerrada), cambiar el medio de pago (completada)
  const [dialog, setDialog] = useState<"edit" | "reopen" | "payment" | null>(null);
  const [busy, setBusy] = useState(false);
  const [newMethod, setNewMethod] = useState<PaymentMethod>("cash");
  const simulateError = useSimulateError();

  // Carga con AbortController: al cambiar de cita o salir de la página la
  // respuesta vieja se descarta (sin setState sobre un componente desmontado) [5].
  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    apiFetch<FichaAppointment>(`/api/appointments/${id}`, { signal: controller.signal })
      .then((d) => { setData(d); setStatus("ok"); })
      .catch((error) => {
        if (isAbort(error)) return;
        // 404 = la cita no existe: reintentar no tiene sentido [6].
        setStatus(error instanceof ApiError && error.status === 404 ? "notFound" : "error");
      });
    return () => controller.abort();
  }, [id, reloadKey]);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  /**
   * Corrección confirmada (reabrir / cambiar el pago), optimista como los demás
   * cambios de estado [3]: la ficha cambia al instante y, si el servidor falla,
   * vuelve a como estaba y avisa.
   */
  async function correct(path: string, method: "POST" | "PATCH", body: unknown, patch: Partial<FichaAppointment>, ok: string) {
    if (!data) return;
    const before = data;
    setBusy(true);
    setDialog(null);
    setData({ ...data, ...patch });
    try {
      await apiFetch(`${path}${simulateQuery(simulateError)}`, { method, body });
      notify("success", ok);
      load(); // la verdad del servidor (comisión, precio de lista)
    } catch (error) {
      setData(before); // reversión
      notify("error", error instanceof ApiError && error.message ? `No se pudo guardar: ${error.message} (se revirtió)` : "No se pudo guardar la corrección. Se revirtió el cambio.");
    } finally {
      setBusy(false);
    }
  }

  async function apply(next: "completed" | "cancelled", paymentMethod: PaymentMethod | undefined) {
    if (!data) return;
    const previous = data.status;
    setConfirm(null);
    setData({ ...data, status: next, paymentMethod }); // optimista en la ficha
    try {
      await apiFetch(`/api/appointments/${data.id}/status${simulateQuery(simulateError)}`, {
        method: "PATCH",
        body: { status: next, paymentMethod },
      });
      notify("success", `Cita marcada como ${APPOINTMENT_STATUS_LABELS[next]}.`);
      void navigate({ to: "/agenda", search: agendaBackSearch(from) });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // ya estaba completada/cancelada en el servidor: se muestra la verdad
        load();
        notify("error", `No se pudo guardar: ${error.message}`);
        return;
      }
      setData({ ...data, status: previous, paymentMethod: undefined }); // reversión
      notify(
        "error",
        error instanceof ApiError && error.message
          ? `No se pudo guardar: ${error.message} (se revirtió)`
          : "No se pudo guardar la cita. Se revirtió el cambio.",
      );
    }
  }

  if (status === "loading") return <Skeleton shape="detail" />;
  if (status === "error") return (
    <div className={layoutStyles.page}>
      <ErrorState message="No pudimos cargar la cita." onRetry={load} />
      <AgendaBackLink from={from}>Volver a la agenda</AgendaBackLink>
    </div>
  );
  if (status === "notFound" || !data) return (
    <EmptyState icon="buscar" title="Esta cita no existe o fue eliminada.">
      <AgendaBackLink from={from} className={buttonClass()}>Volver a la agenda</AgendaBackLink>
    </EmptyState>
  );

  return (
    <div className={layoutStyles.page}>
      <PageHeader
        title={`Cita · ${data.clientName}`}
        manual="completar"
        actions={<AgendaBackLink from={from} className={buttonClass({ variant: "neutral" })}>Volver a la agenda</AgendaBackLink>}
      />

      <div className={styles.fichaGrid}>
        <section className={styles.fichaMain} aria-label="Detalle de la cita">
          <div className={styles.fichaHead}>
            <Avatar name={data.clientName} size="lg" muted={data.status === "cancelled"} />
            <div className={styles.fichaWho}>
              <h2 className={styles.fichaName}>{data.clientName}</h2>
              <span className={styles.detailSub}>{data.clientPhone}</span>
            </div>
            <StatusBadge status={data.status} />
          </div>

          <div className={styles.fichaWhen}>
            <span className={styles.fichaWhenIcon}><Icon name="agenda" size={20} /></span>
            <div>
              <strong className={styles.fichaTime}>{data.dateTime.slice(11, 16)} h</strong>
              <span className={styles.detailSub}>{dayName(data.dateTime.slice(0, 10))} {longDate(data.dateTime.slice(0, 10))} · {relativeDay(data.dateTime)}</span>
            </div>
          </div>

          <DescriptionList
            items={[
              ["Servicio", <>{data.serviceName}{data.serviceCategory && <span className={styles.detailSub}>{SERVICE_CATEGORY_LABELS[data.serviceCategory]}</span>}</>],
              ["Empleada", <span className={styles.fichaPerson}><Avatar name={data.employeeName} size="sm" />{data.employeeName}</span>],
              ...(data.notes ? [["Notas", data.notes] as [string, string]] : []),
            ]}
          />

          {data.status === "pending" && (
            <>
              {!canComplete(data.dateTime) && (
                <p className={styles.detailSub}>Se va a poder completar desde el día de la cita ({formatDay(data.dateTime)}).</p>
              )}
              <Actions>
                <Button variant="secondary" icon="editar" onClick={() => setDialog("edit")}>Editar o reprogramar</Button>
                <Button variant="dangerOutline" onClick={() => setConfirm("cancelled")}>Cancelar cita</Button>
                {canComplete(data.dateTime) && <Button variant="success" icon="completar" onClick={() => setConfirm("completed")}>Completar</Button>}
              </Actions>
            </>
          )}
          {data.status !== "pending" && (
            <Actions>
              {data.status === "completed" && (
                <Button variant="secondary" onClick={() => { setNewMethod(data.paymentMethod === "cash" ? "transfer" : "cash"); setDialog("payment"); }}>Cambiar medio de pago</Button>
              )}
              <Button variant="neutral" icon="reintentar" onClick={() => setDialog("reopen")}>Reabrir cita</Button>
            </Actions>
          )}
        </section>

        <MoneyCard data={data} />
      </div>

      {dialog === "edit" && (
        <EditAppointmentForm
          appointment={data}
          onClose={(saved) => {
            setDialog(null);
            if (saved) { notify("success", "Cita actualizada."); load(); }
          }}
        />
      )}

      {dialog === "reopen" && (
        <ConfirmDialog
          title="Reabrir cita"
          message={data.status === "completed"
            ? `La cita de ${data.clientName} vuelve a Pendiente: deja de contar en la caja (${formatMoney(data.precioCobrado)} en ${data.paymentMethod ? ACCOUNT_LABELS[data.paymentMethod] : "la caja"}) y en la comisión de ${data.employeeName}. Usalo para corregir una cita completada por error.`
            : `La cita de ${data.clientName} vuelve a Pendiente, como si no se hubiera cancelado.`}
          confirmLabel="Reabrir"
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={() => void correct(`/api/appointments/${data.id}/reopen`, "POST", undefined, { status: "pending", paymentMethod: undefined, commissionPct: undefined }, "Cita reabierta: vuelve a estar pendiente.")}
        />
      )}

      {dialog === "payment" && (
        <ConfirmDialog
          title="Cambiar medio de pago"
          message={`Hoy figura cobrada en ${data.paymentMethod ? PAYMENT_METHOD_LABELS[data.paymentMethod].toLowerCase() : "—"}. Al cambiarlo, los ${formatMoney(data.precioCobrado)} pasan a la otra cuenta.`}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={() => void correct(`/api/appointments/${data.id}/payment`, "PATCH", { paymentMethod: newMethod }, { paymentMethod: newMethod }, "Medio de pago corregido.")}
        >
          <PaymentMethodField legend="¿Cómo pagó en realidad?" value={newMethod} onChange={setNewMethod} />
        </ConfirmDialog>
      )}

      {confirm && (
        <StatusChangeDialog
          appointment={data}
          status={confirm}
          onCancel={() => setConfirm(null)}
          onConfirm={(paymentMethod) => void apply(confirm, paymentMethod)}
        />
      )}
    </div>
  );
}


/** Tarjeta del cobro: precio, descuento, medio de pago y cómo se reparte (comisión / estudio). */
function MoneyCard({ data }: { data: FichaAppointment }): JSX.Element {
  const discount = data.listPrice !== undefined && data.listPrice > data.precioCobrado ? data.listPrice - data.precioCobrado : 0;
  const completed = data.status === "completed";
  const commission = completed && data.commissionPct !== undefined ? Math.round(data.precioCobrado * data.commissionPct) / 100 : null;
  return (
    <section className={styles.fichaMoney} aria-labelledby="ficha-cobro">
      <h2 id="ficha-cobro" className={styles.fichaEyebrow}>{completed ? "Cobrado" : data.status === "cancelled" ? "No se cobró" : "A cobrar"}</h2>
      <strong className={`${styles.fichaAmount} ${data.status === "cancelled" ? styles.fichaStruck : ""}`}>{formatMoney(data.precioCobrado)}</strong>
      <dl className={styles.fichaRows}>
        {discount > 0 && (
          <>
            <div><dt>Precio de lista</dt><dd>{formatMoney(data.listPrice ?? 0)}</dd></div>
            <div><dt>Descuento</dt><dd>−{formatMoney(discount)}</dd></div>
          </>
        )}
        <div>
          <dt>Medio de pago</dt>
          <dd>
            {completed && data.paymentMethod
              ? <span className={styles.fichaPerson}><Icon name={data.paymentMethod === "cash" ? "efectivo" : "banco"} size={16} />{PAYMENT_METHOD_LABELS[data.paymentMethod]} · {ACCOUNT_LABELS[data.paymentMethod]}</span>
              : <span className={styles.detailSub}>{data.status === "pending" ? "Se elige al completar" : "—"}</span>}
          </dd>
        </div>
        {commission !== null && (
          <>
            <div><dt>Comisión de {data.employeeName.split(" ")[0]} ({data.commissionPct} %)</dt><dd>{formatMoney(commission)}</dd></div>
            <div className={styles.fichaTotal}><dt>Queda para el estudio</dt><dd>{formatMoney(data.precioCobrado - commission)}</dd></div>
          </>
        )}
      </dl>
    </section>
  );
}
