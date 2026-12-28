import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRouteApi, useRouterState } from "@tanstack/react-router";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  SERVICE_CATEGORY_LABELS,
  buildAppointmentsQuery,
  type Appointment,
  type AppointmentStatus,
  type PagedAppointments,
  type ServiceCategory,
} from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useAgendaQuery } from "../hooks/useAgendaQuery.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Modal } from "../components/Modal.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import { NewAppointmentForm } from "./agenda.nueva.js";
import { formatMoney } from "../utils/money.js";
import { rememberAgendaLocation } from "../utils/nav.js";
import {
  AGENDA_VIEW_LABELS,
  buildRangeQuery,
  type AgendaView,
} from "@belleza-clara/shared";
import { CalendarView } from "../components/calendar/CalendarView.js";
import { addDays, longDate, monthGrid, monthLabel, todayKey, weekDays, weekRangeLabel } from "../utils/calendar.js";
import calendarStyles from "../components/calendar/Calendar.module.css";
import styles from "./Agenda.module.css";

const routeApi = getRouteApi("/agenda");

type TargetStatus = "completed" | "cancelled";

interface PendingChange {
  appointment: Appointment;
  status: TargetStatus;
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

/** Persistido en localStorage para que la herramienta sobreviva a los redirects de E2E. */
const SIMULATE_KEY = "belleza-clara.simulateError";

export function AgendaPage() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // Texto de búsqueda local: se debouncea antes de escribirlo en la URL [4][5],
  // así cada tecla no dispara una consulta (y las viejas se cancelan/descartan).
  const [qInput, setQInput] = useState(search.q ?? "");
  // Debounce con rAF en vez de setTimeout: en entornos headless con reloj
  // virtual (capturas de docs) los timers no corren y rAF sí; en navegación
  // real agrupa escrituras rápidas del mismo modo.
  const debounceRaf = useRef<number | null>(null);
  // Sincroniza si la URL cambió por otro medio (botón Limpiar, atrás/adelante):
  // solo cuando el valor de la URL difiere del último aplicado a este input.
  const lastAppliedQ = useRef(search.q ?? "");
  useEffect(() => {
    const urlQ = search.q ?? "";
    if (urlQ === lastAppliedQ.current) return; // fue escrito por este mismo input: no re-sincronizar
    lastAppliedQ.current = urlQ;
    setQInput(urlQ);
  }, [search.q]);
  useEffect(() => () => { if (debounceRaf.current !== null) cancelAnimationFrame(debounceRaf.current); }, []);
  // Clave de consulta derivada de VALORES (no del objeto search, que puede ser
  // una identidad nueva en cada render). Así el efecto solo se re-dispara cuando
  // cambia un filtro real, no en cada parpadeo de navegación.
  const query = useMemo(
    () => buildAppointmentsQuery({ q: search.q, estado: search.estado, categoria: search.categoria, fecha: search.fecha, page: search.page }),
    [search.q, search.estado, search.categoria, search.fecha, search.page],
  );
  const { data, status, retry, patchRow, patchOptimistic, restoreSummary } = useAgendaQuery(query);

  // Vista predeterminada: SEMANA (decisión de producto F4b). El ancla es el día
  // mostrado (hoy si la URL no trae fecha).
  const view: AgendaView = search.view ?? "semana";
  const anchor = search.fecha ?? todayKey();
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

  const calendar = useAgendaQuery(rangeKey ?? "", rangeKey ? undefined : async () => ({ items: [], total: 0, page: 1, totalPages: 0, summary: EMPTY_SUMMARY }));

  const [pending, setPending] = useState<PendingChange | null>(null);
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
  const [simulateError, setSimulateError] = useState(() => localStorage.getItem(SIMULATE_KEY) === "1");
  const { notify } = useToast();

  /** Click → modal confirmar (fuera) → optimista aquí, después del confirm [3]. */
  const applyChange = useCallback(
    async ({ appointment, status: next }: PendingChange) => {
      const previous = appointment.status;
      const snapshot = data ? structuredClone(data.summary) : null;
      const calendarSnapshot = view !== "lista" && calendar.data ? structuredClone(calendar.data.summary) : null;
      setPending(null);

      // Optimista: fila y resumen de caja cambian juntos, al instante.
      const rowPatch = { status: next };
      const summaryFn = (sm: PagedAppointments["summary"]) => shiftSummary(sm, appointment.precioCobrado, previous, next);
      patchOptimistic(appointment.id, rowPatch, summaryFn);
      if (view !== "lista") calendar.patchOptimistic(appointment.id, rowPatch, summaryFn);

      try {
        await apiFetch<Appointment>(
          `/api/appointments/${appointment.id}/status${simulateError ? "?simulateError=true" : ""}`,
          { method: "PATCH", body: { status: next } },
        );
        notify("success", `Cita marcada como ${APPOINTMENT_STATUS_LABELS[next]}.`);
      } catch (error) {
        // Reversión completa ante fallo real o simulado: la fila vuelve al estado
        // anterior y el resumen de caja restaura su snapshot previo.
        patchRow(appointment.id, { status: previous });
        if (view !== "lista") calendar.patchRow(appointment.id, { status: previous });
        if (snapshot) restoreSummary(snapshot);
        if (calendarSnapshot) calendar.restoreSummary(calendarSnapshot);
        notify(
          "error",
          error instanceof ApiError && error.message
            ? `No se pudo guardar: ${error.message} (se revirtió)`
            : "No se pudo guardar la cita. Se revirtió el cambio.",
        );
      }
    },
    [data, view, calendar, patchRow, patchOptimistic, restoreSummary, simulateError, notify],
  );

  const filtersActive = Boolean(search.q || search.estado || search.categoria || search.fecha);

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
    void navigate({ search: (prev) => ({ ...prev, fecha: periodShift(dir), page: 1 }) });
  }
  function periodAriaLabel(dir: 1 | -1): string {
    const what = view === "dia" ? "el día" : view === "semana" ? "la semana" : "el mes";
    return dir === -1 ? `Ir a ${what} anterior` : `Ir a ${what} siguiente`;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Agenda</h1>
        <button type="button" ref={nuevaBtnRef} className={styles.submit} onClick={() => setNewOpen(true)}>
          <Icon name="crear" /> Nueva cita
        </button>
      </div>

      {/* Conmutador de vista sincronizado a la URL [4]. */}
      <div className={calendarStyles.toolbar}>
        <div className={calendarStyles.viewSwitch} role="group" aria-label="Vista de la agenda">
          {(["semana", "dia", "mes", "lista"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => void navigate({ search: (prev) => ({ ...prev, view: v === "semana" ? undefined : v, page: 1 }) })}
            >
              {AGENDA_VIEW_LABELS[v]}
            </button>
          ))}
        </div>
        {view !== "lista" && (
          <>
            <nav className={calendarStyles.periodNav} aria-label="Navegación de período">
              <button type="button" onClick={() => shiftPeriod(-1)} aria-label={periodAriaLabel(-1)}>‹</button>
              <span className={calendarStyles.periodLabel}>{periodLabel}</span>
              <button type="button" onClick={() => shiftPeriod(1)} aria-label={periodAriaLabel(1)}>›</button>
            </nav>
            {/* `fecha` es REQUIRED en el schema de la ruta; borrarla del objeto
                (en vez de mandar undefined) la omite de la URL y cae en hoy. */}
            {anchor !== todayKey() && (
              <button
                type="button"
                className={calendarStyles.todayLink}
                onClick={() =>
                  void navigate({
                    search: (prev) => {
                      const next = { ...prev };
                      delete next.fecha;
                      return { ...next, page: 1 };
                    },
                  })
                }
              >
                Hoy
              </button>
            )}
          </>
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
          <input
            type="search"
            placeholder="Nombre o teléfono"
            aria-label="Buscar por nombre o teléfono"
            value={qInput}
            onChange={(e) => {
              const v = e.target.value;
              setQInput(v);
              if (debounceRaf.current !== null) cancelAnimationFrame(debounceRaf.current);
              const apply = () => {
                debounceRaf.current = null;
                const nextQ = v.trim() || undefined;
                lastAppliedQ.current = nextQ ?? "";
                void navigate({ search: (prev) => ({ ...prev, q: nextQ, page: 1 }), replace: true });
              };
              if (typeof requestIdleCallback === "function") {
                debounceRaf.current = requestIdleCallback(apply, { timeout: DEBOUNCE_MS }) as unknown as number;
              } else {
                debounceRaf.current = requestAnimationFrame(() => apply());
              }
            }}
          />
        </label>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Estado</span>
          <select
            value={search.estado ?? ""}
            onChange={(e) => void navigate({ search: (prev) => ({ ...prev, estado: (e.target.value || undefined) as typeof prev.estado, page: 1 }) })}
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
            onChange={(e) => void navigate({ search: (prev) => ({ ...prev, categoria: (e.target.value || undefined) as ServiceCategory | undefined, page: 1 }) })}
          >
            <option value="">Todas</option>
            {Object.entries(SERVICE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Fecha</span>
          <input
            type="date"
            value={search.fecha ?? ""}
            onChange={(e) => void navigate({ search: (prev) => ({ ...prev, fecha: e.target.value || undefined, page: 1 }) })}
          />
        </label>
        {filtersActive && (
          <button
            type="button"
            className={styles.clear}
            onClick={() => void navigate({ search: () => ({}) })}
          >
            Limpiar filtros
          </button>
        )}
      </form>

      {/* Resumen de caja sobre el conjunto filtrado (se mueve con el optimista [3]). */}
      {data && (
        <section className={styles.summary} aria-label="Resumen de caja">
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>Ingresos (completadas por fecha de cita)</span>
            <strong>{formatMoney(data.summary.completedRevenue)}</strong>
          </div>
          {APPOINTMENT_STATUSES.map((st) => (
            <div key={st} className={styles.summaryCard}>
              <span className={styles.summaryLabel}>{APPOINTMENT_STATUS_LABELS[st]}</span>
              <strong>{data.summary.countByStatus[st]}</strong>
            </div>
          ))}
        </section>
      )}

      {view !== "lista" ? (
        <CalendarView
          view={view}
          anchor={anchor}
          state={calendar}
          from={fromSearch}
          onCreateSlot={(fecha, hora) => {
            setNewPrecarga({ fecha, hora });
            setNewOpen(true);
          }}
        />
      ) : (
      <section className={styles.tableSection} aria-label="Listado de citas" aria-busy={status === "loading"}>
        {status === "loading" && <Skeleton rows={6} />}
        {status === "error" && <ErrorState message="No pudimos cargar la agenda." onRetry={retry} />}
        {status === "ok" && data && data.items.length === 0 && (
          <EmptyState title={filtersActive ? "Ninguna cita coincide con los filtros." : "Todavía no hay citas cargadas."}>
            {filtersActive ? (
              <button type="button" className={styles.clear} onClick={() => void navigate({ search: () => ({}) })}>Limpiar filtros</button>
            ) : (
              <button type="button" className={styles.submit} onClick={() => setNewOpen(true)}>Crear la primera cita</button>
            )}
          </EmptyState>
        )}
        {status === "ok" && data && data.items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>Citas del estudio</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Clienta</th>
                    <th scope="col">Servicio</th>
                    <th scope="col">Empleada</th>
                    <th scope="col" className={styles.num}>Precio cobrado</th>
                    <th scope="col">Estado</th>
                    <th scope="col"><span className={styles.srOnly}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a.id}>
                      <td>{formatDateTime(a.dateTime)}</td>
                      <td>{a.clientName}<br /><small>{a.clientPhone}</small></td>
                      <td>{a.serviceName}</td>
                      <td>{a.employeeName}</td>
                      <td className={styles.num}>{formatMoney(a.precioCobrado)}</td>
                      <td><span className={`${styles.statusPill} ${styles[a.status]}`}>{APPOINTMENT_STATUS_LABELS[a.status]}</span></td>
                      <td>
                        {a.status === "pending" ? (
                          <div className={styles.rowActions}>
                            <button type="button" className={styles.complete} onClick={() => setPending({ appointment: a, status: "completed" })}>
                              <Icon name="completar" /> Completar
                            </button>
                            <button type="button" className={styles.cancelBtn} onClick={() => setPending({ appointment: a, status: "cancelled" })}>
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <span className={styles.muted}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <nav className={styles.pagination} aria-label="Paginación de citas">
              <button
                type="button"
                disabled={(search.page ?? 1) <= 1}
                onClick={() => void navigate({ search: (prev) => ({ ...prev, page: Math.max(1, (prev.page ?? 1) - 1) }) })}
              >
                Anterior
              </button>
              <span className={styles.pageInfo}>Página {data.page} de {Math.max(1, data.totalPages)} · {data.total} citas</span>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => void navigate({ search: (prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }) })}
              >
                Siguiente
              </button>
            </nav>
          </>
        )}
      </section>
      )}

      {/* Confirmación ANTES de escribir (regla de interacción) — optimiza recién al confirmar. */}
      {pending && (
        <Modal title={pending.status === "completed" ? "Completar cita" : "Cancelar cita"} onClose={() => setPending(null)}>
          <p>
            {pending.status === "completed"
              ? `¿Marcar la cita de ${pending.appointment.clientName} (${formatDateTime(pending.appointment.dateTime)}) como completada?`
              : `¿Cancelar la cita de ${pending.appointment.clientName} (${formatDateTime(pending.appointment.dateTime)})?`}
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.cancelBtn} onClick={() => setPending(null)}>Volver</button>
            <button
              type="button"
              className={pending.status === "completed" ? styles.complete : styles.danger}
              onClick={() => void applyChange(pending)}
            >
              Confirmar
            </button>
          </div>
        </Modal>
      )}

      {/* Alta en modal a pantalla completa: no abandona la vista de la agenda. */}
      {newOpen && (
        <Modal title="Nueva cita" size="full" onClose={closeNew}>
          <NewAppointmentForm
            precarga={newPrecarga}
            returnFocus={nuevaBtnRef.current}
            onCancel={closeNew}
            onCreated={() => {
              setNewOpen(false);
              setNewPrecarga(undefined);
              retry();
              calendar.retry();
            }}
          />
        </Modal>
      )}

      {/* Herramienta discreta de demo: provoca el 500 del servidor para ver la reversión [3]. */}
      <footer className={styles.demoTools}>
        <label>
          <input
            type="checkbox"
            checked={simulateError}
            onChange={(e) => {
              setSimulateError(e.target.checked);
              localStorage.setItem(SIMULATE_KEY, e.target.checked ? "1" : "0");
            }}
          />
          Simular error de servidor (demostración de reversión optimista)
        </label>
      </footer>
    </div>
  );
}

/** `2027-03-10T09:30` → `10/03/2027 09:30`. */
function formatDateTime(value: string): string {
  const date = value.slice(0, 10);
  const time = value.slice(11, 16);
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y} ${time}`;
}

const EMPTY_SUMMARY: PagedAppointments["summary"] = {
  completedRevenue: 0,
  countByStatus: { pending: 0, completed: 0, cancelled: 0 },
};
