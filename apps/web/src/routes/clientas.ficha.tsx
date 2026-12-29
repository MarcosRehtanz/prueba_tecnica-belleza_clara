import { useState, type JSX } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import type { ClientWithStats, PagedAppointments } from "@belleza-clara/shared";
import { useFetch } from "../hooks/useFetch.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Avatar } from "../components/ui/Avatar.js";
import { StatusBadge } from "../components/ui/Badge.js";
import { Button, buttonClass } from "../components/ui/Button.js";
import { PageHeader, StatCards, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import { dayName, formatDateTime, relativeDay } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { ClientForm } from "./clientas.js";
import styles from "./Clientas.module.css";

const routeApi = getRouteApi("/clientas/$id");
const HISTORY_PAGE = 10;

/** Ficha de clienta: datos, totales y su historial de citas (paginado en el servidor). */
export function ClientaFichaPage(): JSX.Element {
  const { id } = routeApi.useParams();
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const client = useFetch<ClientWithStats>(`/api/clients/${id}`, reload);
  const history = useFetch<PagedAppointments>(`/api/appointments?clientId=${encodeURIComponent(id)}&limit=${HISTORY_PAGE}${search.page ? `&page=${search.page}` : ""}`, reload);

  if (client.status === "error") {
    return (
      <div className={layoutStyles.page}>
        <ErrorState message="No pudimos cargar la clienta (puede que no exista)." onRetry={client.retry} />
        <Link to="/clientas" className={buttonClass({ variant: "neutral" })}>Volver a Clientas</Link>
      </div>
    );
  }
  if (!client.data) return <Skeleton shape="detail" />;
  const c = client.data;
  const h = history.data;

  return (
    <div className={layoutStyles.page}>
      <PageHeader
        title={`Clienta · ${c.name}`}
        manual="clientas"
        actions={<Link to="/clientas" className={buttonClass({ variant: "neutral" })}>Volver a Clientas</Link>}
      />

      <section className={styles.head} aria-label="Datos de la clienta">
        <Avatar name={c.name} size="lg" muted={c.appointmentsCount === 0} />
        <div className={styles.headText}>
          <h2 className={styles.name}>{c.name}</h2>
          <span className={styles.phone}>{c.phone}</span>
        </div>
        <Button variant="secondary" icon="editar" onClick={() => setEditing(true)}>Editar datos</Button>
      </section>

      <StatCards
        label="Historial de la clienta"
        items={[
          { label: "Citas", value: c.appointmentsCount, format: "count", icon: "agenda", hint: c.lastVisit ? `la más reciente: ${formatDateTime(c.lastVisit)} (${relativeDay(c.lastVisit)})` : "todavía no tiene" },
          { label: "Total cobrado", value: c.totalCompleted, icon: "caja", hint: "solo citas completadas" },
          { label: "Pendientes", value: h?.summary.countByStatus.pending ?? 0, format: "count", icon: "pendiente" },
          { label: "Canceladas", value: h?.summary.countByStatus.cancelled ?? 0, format: "count", icon: "cancelar" },
        ]}
      />

      <section className={tableStyles.section} aria-label="Citas de la clienta" data-loading={history.status === "loading" ? "" : undefined}>
        {history.status === "error" && <ErrorState message="No pudimos cargar sus citas." onRetry={history.retry} />}
        {history.status !== "error" && !h && <Skeleton rows={4} />}
        {h && h.total === 0 && (
          <EmptyState title="Esta clienta todavía no tiene citas.">
            <Link to="/agenda" search={{ view: "lista" }} className={buttonClass()}>Ir a la agenda</Link>
          </EmptyState>
        )}
        {h && h.total > 0 && (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Citas de {c.name}, de la más nueva a la más vieja</caption>
                <thead><tr><th scope="col">Fecha y hora</th><th scope="col">Servicio</th><th scope="col">Empleada</th><th scope="col" className={tableStyles.num}>Precio</th><th scope="col">Estado</th></tr></thead>
                <tbody>
                  {h.items.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Fecha y hora">
                        <Link to="/agenda/cita/$id" params={{ id: a.id }} className={tableStyles.rowLink}>{a.dateTime.slice(11, 16)} · {dayName(a.dateTime.slice(0, 10))} {formatDateTime(a.dateTime).slice(0, 10)}</Link>
                        <span className={tableStyles.secondaryLine}>{relativeDay(a.dateTime)}</span>
                      </td>
                      <td data-label="Servicio">{a.serviceName}</td>
                      <td data-label="Empleada">{a.employeeName}</td>
                      <td data-label="Precio" className={tableStyles.num}>{formatMoney(a.precioCobrado)}</td>
                      <td data-label="Estado"><StatusBadge status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={h.page}
              pageCount={h.totalPages}
              total={h.total}
              noun={h.total === 1 ? "cita" : "citas"}
              onChange={(page) => void navigate({ search: { page: page > 1 ? page : undefined } })}
              label="Paginación del historial"
            />
          </>
        )}
      </section>

      {editing && (
        <ClientForm
          initial={c}
          onClose={(saved) => {
            setEditing(false);
            // el formulario ya avisa "Clienta actualizada."
            if (saved) setReload((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
