import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, getRouteApi, useRouterState } from "@tanstack/react-router";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
  buildAppointmentsQuery,
  type Appointment,
  type AppointmentStatus,
  type PagedAppointments,
  type PaymentMethod,
  type ListedAppointment,
  canComplete,
} from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useAgendaQuery, type AgendaFetcher } from "../hooks/useAgendaQuery.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Modal } from "../components/Modal.js";
import { StatusChangeDialog } from "../components/StatusChangeDialog.js";
import { EditAppointmentForm } from "../components/EditAppointmentForm.js";
import { Button, IconButton } from "../components/ui/Button.js";
import { STATUS_LOOK, StatusBadge } from "../components/ui/Badge.js";
import { PageHeader, SegmentedControl, StatCards, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import { PersonCell } from "../components/ui/Avatar.js";
import tableStyles from "../components/ui/Table.module.css";
import { useToast } from "../components/Toast.js";
import { setSimulateError, simulateQuery, useSimulateError } from "../hooks/useSimulateError.js";
import { NewAppointmentForm } from "./agenda.nueva.js";
import { formatMoney } from "../utils/money.js";
import { rememberAgendaLocation } from "../utils/nav.js";
import {
  AGENDA_VIEW_LABELS,
  buildRangeQuery,
  type AgendaView,
} from "@belleza-clara/shared";
import { CalendarView } from "../components/calendar/CalendarView.js";
import { addDays, dayName, formatDateTime, longDate, monthGrid, monthLabel, todayKey, weekDays, weekRangeLabel } from "../utils/calendar.js";
import calendarStyles from "../components/calendar/Calendar.module.css";
import styles from "./Agenda.module.css";

const routeApi = getRouteApi("/agenda");

type TargetStatus = "completed" | "cancelled";

interface PendingChange {
  appointment: Appointment;
  status: TargetStatus;
  /** Solo al completar: cómo pagó la clienta. */
  paymentMethod?: PaymentMethod;
}

/** Mueve una cita completada↔otro estado dentro del summary local (optimista [3]). */
function shiftSummary(
  summary: PagedAppointments["summary"],
  precioCobrado: number,
  from: AppointmentStatus,
  to: AppointmentStatus,
): PagedAppointments["summary"] {
  const countByStatus = { ...summary.countByStatus };
  countByStatus[from] = Math.max(0, countByStatus[from] - 1);
  countByStatus[to] = countByStatus[to] + 1;
  let completedRevenue = summary.completedRevenue;
  if (from === "completed") completedRevenue -= precioCobrado;
  if (to === "completed") completedRevenue += precioCobrado;
  return { completedRevenue, countByStatus };
}

const DEBOUNCE_MS = 300;

/**
 * El calendario necesita TODAS las citas del período: recorre las páginas de
 * `RANGE_PAGE_SIZE` (máximo de la API) y las junta. Antes pedía una sola página
 * de 50 y un mes cargado se cortaba en silencio. Respeta el abort [5].
 */
const fetchWholeRange: AgendaFetcher = async (query, signal) => {
  const first = await apiFetch<PagedAppointments>(`/api/appointments?${query}`, { signal });
  if (first.totalPages <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, i) =>
      apiFetch<PagedAppointments>(`/api/appointments?${query}&page=${i + 2}`, { signal }),
    ),
  );
  const items = [first, ...rest].flatMap((page) => page.items);
  return { ...first, items, page: 1, totalPages: 1, total: Math.max(first.total, items.length) };
};

/** Consulta vacía para la vista que no se está mostrando (no pide nada a la API). */
const idleFetcher: AgendaFetcher = async () => ({ items: [], total: 0, page: 1, totalPages: 0, summary: EMPTY_SUMMARY });
// Clave de la consulta en reposo: distinta de cualquier consulta real. Con "" la
// lista sin filtros (cuya consulta también es "") no veía cambio de clave al
// mostrarse y se quedaba con el resultado vacío del reposo.
const IDLE_QUERY = "(oculta)";


export function AgendaPage() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // Texto de búsqueda local: se debouncea antes de escribirlo en la URL [4][5],
  // así cada tecla no dispara una consulta (y las viejas se cancelan/descartan).
  const [qInput, setQInput] = useState(search.q ?? "");
  // Debounce real: cada tecla reinicia la espera y la URL se escribe recién
  // cuando la usuaria deja de tipear DEBOUNCE_MS (antes se cancelaba un
  // requestIdleCallback con cancelAnimationFrame y no se cancelaba nada).
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sincroniza si la URL cambió por otro medio (botón Limpiar, atrás/adelante):
  // solo cuando el valor de la URL difiere del último aplicado a este input.
  const lastAppliedQ = useRef(search.q ?? "");
  useEffect(() => {
    const urlQ = search.q ?? "";
    if (urlQ === lastAppliedQ.current) return; // fue escrito por este mismo input: no re-sincronizar
    lastAppliedQ.current = urlQ;
    setQInput(urlQ);
  }, [search.q]);
  useEffect(() => () => { if (debounceTimer.current !== null) clearTimeout(debounceTimer.current); }, []);
  // Clave de consulta derivada de VALORES (no del objeto search, que puede ser
  // una identidad nueva en cada render). Así el efecto solo se re-dispara cuando
  // cambia un filtro real, no en cada parpadeo de navegación.
  // Vista predeterminada: SEMANA (decisión de producto F4b). En las vistas de
  // calendario `fecha` es el día ANCLA del período (hoy si no viene) y NO
  // filtra; en la vista lista `fecha` sí es un filtro de día exacto.
  const view: AgendaView = search.view ?? "semana";
  const isList = view === "lista";
  const anchor = search.fecha ?? todayKey();
  const query = useMemo(
    () => buildAppointmentsQuery({ q: search.q, estado: search.estado, categoria: search.categoria, fecha: search.fecha, page: search.page }),
    [search.q, search.estado, search.categoria, search.fecha, search.page],
  );
  // La lista solo consulta cuando se muestra (antes corría también detrás del calendario).
  const list = useAgendaQuery(isList ? query : IDLE_QUERY, isList ? undefined : idleFetcher);
  const { data, status, fetching, retry } = list;
  // Filtros actuales como objeto de retorno: viaja en el search (`from`) de las
  // rutas hermanas para que "Volver" restaure exactamente esta vista. [4]
  const fromSearch = useMemo(
    () => ({ q: search.q, estado: search.estado, categoria: search.categoria, fecha: search.fecha, view: search.view, page: search.page }),
    [search.q, search.estado, search.categoria, search.fecha, search.view, search.page],
  );
  // Última agenda vista (con filtros y view): fallback de "Volver" cuando la ficha
  // o el alta se abrieron directo por URL sin `from`. [4]
  const currentLocation = useRouterState({ select: (rs) => rs.location.href });
  useEffect(() => { rememberAgendaLocation(currentLocation); }, [currentLocation]);

  // Para Día/Semana/Mes consultamos el RANGO completo (una sola request por vista):
  // semana = lunes→domingo del ancla; mes = grilla completa; día = ese día.
  const rangeKey = useMemo(() => {
    if (view === "lista") return null;
    let desde: string;
    let hasta: string;
    if (view === "dia") desde = hasta = anchor;
    else if (view === "semana") {
      const w = weekDays(anchor);
      desde = w[0] ?? anchor;
      hasta = w[6] ?? anchor;
    } else {
      const g = monthGrid(anchor);
      desde = g[0] ?? anchor;
      hasta = g[g.length - 1] ?? anchor;
    }
    return buildRangeQuery({ q: search.q, estado: search.estado, categoria: search.categoria }, desde, hasta);
  }, [view, anchor, search.q, search.estado, search.categoria]);

  const calendar = useAgendaQuery(rangeKey ?? IDLE_QUERY, rangeKey ? fetchWholeRange : idleFetcher);
  // El resumen corresponde SIEMPRE a lo que se ve: el período del calendario
  // o el conjunto filtrado de la lista (regla "resumen sobre el conjunto filtrado").
  const summary = isList ? data?.summary : calendar.status === "ok" ? calendar.data?.summary : undefined;

  // Página fuera de rango (p. ej. `?page=99`): la API devuelve la última; la URL
  // se corrige para que "Anterior" retroceda desde la página real.
  useEffect(() => {
    if (!isList || !data || status !== "ok") return;
    const urlPage = search.page ?? 1;
    if (data.page < urlPage) void navigate({ search: (prev) => ({ ...prev, page: data.page > 1 ? data.page : undefined }), replace: true });
  }, [isList, data, status, search.page, navigate]);

  const [pending, setPending] = useState<PendingChange | null>(null);
  const [editingAppt, setEditingAppt] = useState<ListedAppointment | null>(null);
  // Alta como modal a pantalla completa (el deep link /agenda/nueva sigue existiendo).
  const [newOpen, setNewOpen] = useState(false);
  const [newPrecarga, setNewPrecarga] = useState<{ fecha?: string; hora?: string } | undefined>();
  const nuevaBtnRef = useRef<HTMLButtonElement>(null);
  const closeNew = useCallback(() => {
    setNewOpen(false);
    setNewPrecarga(undefined);
    // el foco vuelve al botón que abrió el modal [7]
    requestAnimationFrame(() => nuevaBtnRef.current?.focus());
  }, []);
  // Herramienta de demo/E2E: fuerza el fallo del PATCH para demostrar reversión [3].
  const simulateError = useSimulateError();
  const { notify } = useToast();

  /** Click → modal confirmar (fuera) → optimista aquí, después del confirm [3]. */
  const applyChange = useCallback(
    async ({ appointment, status: next, paymentMethod }: PendingChange) => {
      const previous = appointment.status;
      setPending(null);

      // Optimista: fila y resumen de caja cambian juntos, al instante (en la
      // vista visible y en la otra, por si la usuaria cambia de vista).
      const forward = (sm: PagedAppointments["summary"]) => shiftSummary(sm, appointment.precioCobrado, previous, next);
      const backward = (sm: PagedAppointments["summary"]) => shiftSummary(sm, appointment.precioCobrado, next, previous);
      list.patchOptimistic(appointment.id, { status: next, paymentMethod }, forward);
      calendar.patchOptimistic(appointment.id, { status: next, paymentMethod }, forward);

      try {
        await apiFetch<Appointment>(
          `/api/appointments/${appointment.id}/status${simulateQuery(simulateError)}`,
          { method: "PATCH", body: { status: next, paymentMethod } },
        );
        notify("success", `Cita marcada como ${APPOINTMENT_STATUS_LABELS[next]}.`);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          // El servidor ya la tiene completada/cancelada (otra pestaña): revertir
          // mentiría; se recarga la verdad del servidor.
          list.retry();
          calendar.retry();
          notify("error", `No se pudo guardar: ${error.message} Se actualizó la agenda.`);
          return;
        }
        // Reversión ante fallo real o simulado: deshace SOLO este cambio
        // (cambio inverso), sin pisar otros optimistas en vuelo ni datos nuevos.
        list.revertOptimistic(appointment.id, next, { status: previous, paymentMethod: undefined }, backward);
        calendar.revertOptimistic(appointment.id, next, { status: previous, paymentMethod: undefined }, backward);
        notify(
          "error",
          error instanceof ApiError && error.message
            ? `No se pudo guardar: ${error.message} (se revirtió)`
            : "No se pudo guardar la cita. Se revirtió el cambio.",
        );
      }
    },
    [list, calendar, simulateError, notify],
  );

  // En calendario `fecha` es navegación, no filtro: moverse de semana no debe
  // hacer aparecer "Limpiar filtros".
  const filtersActive = Boolean(search.q || search.estado || search.categoria || (isList && search.fecha));
  /** Limpia los filtros conservando la vista (y en calendario, el período mostrado). */
  function clearFilters() {
    setQInput("");
    lastAppliedQ.current = "";
    void navigate({ search: () => ({ view: search.view, ...(isList ? {} : { fecha: search.fecha }) }) });
  }

  /** Etiqueta del período mostrado según la vista. */
  const periodLabel =
    view === "dia" ? longDate(anchor) : view === "mes" ? monthLabel(anchor) : weekRangeLabel(weekDays(anchor));
  const shiftAmount = view === "dia" ? 1 : view === "semana" ? 7 : 30; // mes ≈ 30 días, se recalcula abajo
  function periodShift(dir: 1 | -1): string {
    if (view === "mes") {
      const d = new Date(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1 + dir, Math.min(Number(anchor.slice(8, 10)), 28));
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    }
    return addDays(anchor, dir * shiftAmount);
  }
  function shiftPeriod(dir: 1 | -1) {
    void navigate({ search: (prev) => ({ ...prev, fecha: periodShift(dir), page: undefined }) });
  }
  function periodAriaLabel(dir: 1 | -1): string {
    const what = view === "dia" ? "el día" : view === "semana" ? "la semana" : "el mes";
    return dir === -1 ? `Ir a ${what} anterior` : `Ir a ${what} siguiente`;
  }

  return (
    <div className={layoutStyles.page}>
      <PageHeader
        title="Agenda"
        manual="agenda"
        actions={<Button ref={nuevaBtnRef} icon="crear" onClick={() => setNewOpen(true)}>Nueva cita</Button>}
      />

      {/* Conmutador de vista sincronizado a la URL [4]. */}
      <div className={calendarStyles.toolbar}>
        <SegmentedControl
          label="Vista de la agenda"
          value={view}
          options={(["semana", "dia", "mes", "lista"] as const).map((v) => [v, AGENDA_VIEW_LABELS[v]])}
          onChange={(v) =>
            void navigate({
              search: (prev) => {
                // Calendario → lista: el ancla no se convierte en filtro de día.
                const next = { ...prev, view: v === "semana" ? undefined : v, page: undefined };
                if (v === "lista" && !isList) delete next.fecha;
                return next;
              },
            })
          }
        />
        {view !== "lista" && (
          // Hoy y las flechas van juntos y ANTES del rótulo: no cambian de lugar
          // aunque el rótulo del período cambie de largo.
          <nav className={calendarStyles.periodNav} aria-label="Navegación de período">
            <Button
              variant="neutral"
              disabled={anchor === todayKey()}
              onClick={() =>
                void navigate({
                  search: (prev) => {
                    const next = { ...prev };
                    delete next.fecha; // sin fecha = hoy
                    return { ...next, page: undefined };
                  },
                })
              }
            >
              Hoy
            </Button>
            <IconButton icon="anterior" label={periodAriaLabel(-1)} onClick={() => shiftPeriod(-1)} />
            <IconButton icon="siguiente" label={periodAriaLabel(1)} onClick={() => shiftPeriod(1)} />
            <h2 className={calendarStyles.periodLabel} aria-live="polite">{periodLabel}</h2>
          </nav>
        )}
      </div>

      {/* Filtros sincronizados a la URL [4]: cada control escribe su search param. */}
      <form
        className={styles.filters}
        role="search"
        aria-label="Filtros de agenda"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Búsqueda</span>
          {/* El nombre accesible empieza con la etiqueta visible (WCAG 2.5.3). */}
          <input
            type="search"
            placeholder="Nombre o teléfono"
            aria-label="Búsqueda por nombre o teléfono"
            value={qInput}
            onChange={(e) => {
              const v = e.target.value;
              setQInput(v);
              if (debounceTimer.current !== null) clearTimeout(debounceTimer.current);
              debounceTimer.current = setTimeout(() => {
                debounceTimer.current = null;
                const nextQ = v.trim() || undefined;
                lastAppliedQ.current = nextQ ?? "";
                void navigate({ search: (prev) => ({ ...prev, q: nextQ, page: undefined }), replace: true });
              }, DEBOUNCE_MS);
            }}
          />
        </label>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Estado</span>
          <select
            value={search.estado ?? ""}
            onChange={(e) => {
              const estado = APPOINTMENT_STATUSES.find((st) => st === e.target.value);
              void navigate({ search: (prev) => ({ ...prev, estado, page: undefined }) });
            }}
          >
            <option value="">Todos</option>
            {APPOINTMENT_STATUSES.map((st) => (
              <option key={st} value={st}>{APPOINTMENT_STATUS_LABELS[st]}</option>
            ))}
          </select>
        </label>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Categoría</span>
          <select
            value={search.categoria ?? ""}
            onChange={(e) => {
              const categoria = SERVICE_CATEGORIES.find((c) => c === e.target.value);
              void navigate({ search: (prev) => ({ ...prev, categoria, page: undefined }) });
            }}
          >
            <option value="">Todas</option>
            {Object.entries(SERVICE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>{isList ? "Fecha" : "Ir a la fecha"}</span>
          <input
            type="date"
            value={isList ? (search.fecha ?? "") : anchor}
            onChange={(e) => void navigate({ search: (prev) => ({ ...prev, fecha: e.target.value || undefined, page: undefined }) })}
          />
        </label>
        {filtersActive && (
          <Button variant="secondary" onClick={clearFilters}>Limpiar filtros</Button>
        )}
      </form>

      {/* Resumen de caja de lo que se está viendo: período del calendario o
          conjunto filtrado de la lista (se mueve con el optimista [3]). */}
      {summary && (
        <StatCards
          items={[
            {
              label: `Ingresos ${isList ? (filtersActive ? "del filtro" : "totales") : view === "dia" ? "del día" : view === "semana" ? "de la semana" : "del mes"}`,
              value: summary.completedRevenue,
              icon: "caja",
              wide: true,
              hint: `${summary.countByStatus.completed} ${summary.countByStatus.completed === 1 ? "cita cobrada" : "citas cobradas"}`,
            },
            ...APPOINTMENT_STATUSES.map((st) => ({ label: APPOINTMENT_STATUS_LABELS[st], value: summary.countByStatus[st], format: "count" as const, icon: STATUS_LOOK[st].icon })),
          ]}
        />
      )}

      {view !== "lista" ? (
        <CalendarView
          view={view}
          anchor={anchor}
          state={calendar}
          from={fromSearch}
          filtersActive={filtersActive}
          onClearFilters={clearFilters}
          onCreateSlot={(fecha, hora) => {
            setNewPrecarga({ fecha, hora });
            setNewOpen(true);
          }}
        />
      ) : (
      <section className={tableStyles.section} aria-label="Listado de citas" aria-busy={fetching}>
        {status === "loading" && <Skeleton rows={6} />}
        {status === "error" && <ErrorState message="No pudimos cargar la agenda." onRetry={retry} />}
        {status === "ok" && data && data.items.length === 0 && (
          <EmptyState title={filtersActive ? "Ninguna cita coincide con los filtros." : "Todavía no hay citas cargadas."}>
            {filtersActive ? (
              <Button variant="secondary" onClick={clearFilters}>Limpiar filtros</Button>
            ) : (
              <Button icon="crear" onClick={() => setNewOpen(true)}>Crear la primera cita</Button>
            )}
          </EmptyState>
        )}
        {status === "ok" && data && data.items.length > 0 && (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Citas del estudio</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Clienta</th>
                    <th scope="col">Servicio</th>
                    <th scope="col">Empleada</th>
                    <th scope="col" className={tableStyles.num}>Precio cobrado</th>
                    <th scope="col">Estado</th>
                    <th scope="col"><span className={tableStyles.caption}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Fecha y hora" className={tableStyles.nowrap}><strong className="tabular">{a.dateTime.slice(11, 16)}</strong><span className={tableStyles.secondaryLine}>{dayName(a.dateTime.slice(0, 10))} {formatDateTime(a.dateTime).slice(0, 10)}</span></td>
                      <td data-label="Clienta" className={tableStyles.lead}>
                        <PersonCell
                          name={a.clientName}
                          muted={a.status === "cancelled"}
                          label={<Link to="/agenda/cita/$id" params={{ id: a.id }} search={{ from: fromSearch }} className={tableStyles.rowLink}>{a.clientName}</Link>}
                          sub={a.clientPhone}
                        />
                      </td>
                      <td data-label="Servicio">{a.serviceName}</td>
                      <td data-label="Empleada">{a.employeeName}</td>
                      <td data-label="Precio cobrado" className={tableStyles.num}>{formatMoney(a.precioCobrado)}</td>
                      <td data-label="Estado"><StatusBadge status={a.status} /></td>
                      <td data-label="Acciones" className={tableStyles.actionsCell}>
                        {a.status === "pending" ? (
                          <div className={tableStyles.rowActions}>
                            {/* una cita futura todavía no ocurrió: no se puede completar */}
                            {canComplete(a.dateTime) && (
                              <Button variant="success" size="sm" icon="completar" onClick={() => setPending({ appointment: a, status: "completed" })}>
                                Completar
                              </Button>
                            )}
                            <Button variant="secondary" size="sm" icon="editar" onClick={() => setEditingAppt(a)}>
                              Editar<span className={layoutStyles.srOnly}> la cita de {a.clientName}</span>
                            </Button>
                            <Button variant="dangerOutline" size="sm" onClick={() => setPending({ appointment: a, status: "cancelled" })}>
                              Cancelar
                            </Button>
                          </div>
                        ) : (
                          <span className={tableStyles.muted}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              label="Paginación de citas"
              page={data.page}
              pageCount={data.totalPages}
              total={data.total}
              noun="citas"
              onChange={(page) => void navigate({ search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }) })}
            />
          </>
        )}
      </section>
      )}

      {/* Confirmación ANTES de escribir (regla de interacción) — optimiza recién al confirmar. */}
      {pending && (
        <StatusChangeDialog
          appointment={pending.appointment}
          status={pending.status}
          onCancel={() => setPending(null)}
          onConfirm={(paymentMethod) => void applyChange({ ...pending, paymentMethod })}
        />
      )}

      {editingAppt && (
        <EditAppointmentForm
          appointment={editingAppt}
          onClose={(saved) => {
            setEditingAppt(null);
            if (saved) { notify("success", "Cita actualizada."); list.retry(); calendar.retry(); }
          }}
        />
      )}

      {/* Alta en modal a pantalla completa: no abandona la vista de la agenda. */}
      {newOpen && (
        <Modal title="Nueva cita" size="full" onClose={closeNew}>
          <NewAppointmentForm
            precarga={newPrecarga}
            returnFocus={nuevaBtnRef.current}
            fromSearch={fromSearch}
            onCancel={closeNew}
            onCreated={() => {
              setNewOpen(false);
              setNewPrecarga(undefined);
              list.retry();
              calendar.retry();
            }}
          />
        </Modal>
      )}

      {/* Herramienta de demostración del punto [3], plegada y lejos del uso diario. */}
      <details className={styles.demoTools}>
        <summary>Herramientas de prueba</summary>
        <label className={styles.demoToggle}>
          <input type="checkbox" checked={simulateError} onChange={(e) => setSimulateError(e.target.checked)} />
          Simular error al guardar cambios de estado (para ver cómo se revierte)
        </label>
      </details>
    </div>
  );
}


const EMPTY_SUMMARY: PagedAppointments["summary"] = {
  completedRevenue: 0,
  countByStatus: { pending: 0, completed: 0, cancelled: 0 },
};
