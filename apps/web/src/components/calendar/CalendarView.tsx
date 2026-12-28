import { useState, type JSX, type KeyboardEvent } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { APPOINTMENT_STATUS_LABELS, type AgendaView, type ListedAppointment } from "@belleza-clara/shared";
import { EmptyState, ErrorState, Skeleton } from "../states.js";
import { AppointmentChip } from "./AppointmentChip.js";
import { StatusBadge } from "../ui/Badge.js";
import { Button } from "../ui/Button.js";
import type { UseAgendaQueryResult } from "../../hooks/useAgendaQuery.js";
import type { AgendaFromSearch } from "../../utils/nav.js";
import { dayName, daySlots, longDate, monthGrid, slotFor, todayKey, weekDays } from "../../utils/calendar.js";
import styles from "./Calendar.module.css";

const routeApi = getRouteApi("/agenda");
const SLOTS = daySlots();
const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
/** Máximo de chips por día en la vista Mes; el resto se resume en "+N más". */
const MONTH_CHIPS = 3;

interface CalendarViewProps {
  view: Exclude<AgendaView, "lista">;
  anchor: string;
  state: UseAgendaQueryResult;
  /** Filtros de la agenda para que el retorno los restaure [4]. */
  from?: AgendaFromSearch;
  /** Hay filtros de búsqueda/estado/categoría activos (cambia el mensaje de vacío). */
  filtersActive: boolean;
  onClearFilters: () => void;
  /** Abrir el alta en modal con el hueco precargado (en vez de navegar). */
  onCreateSlot?: (fecha: string, hora: string) => void;
}

/** Agrupa las citas por día (clave AAAA-MM-DD), ordenadas por hora. */
function byDay(items: ListedAppointment[]): Map<string, ListedAppointment[]> {
  const map = new Map<string, ListedAppointment[]>();
  for (const a of items) {
    const key = a.dateTime.slice(0, 10);
    const bucket = map.get(key);
    if (bucket) bucket.push(a);
    else map.set(key, [a]);
  }
  for (const list of map.values()) list.sort((x, y) => x.dateTime.localeCompare(y.dateTime));
  return map;
}

/** Celda activa del foco itinerante: fila y columna dentro del cuerpo de la grilla. */
interface Cell { row: number; col: number }

/**
 * Navegación con flechas del patrón ARIA grid [7]: la grilla es UNA sola parada
 * de Tab (antes eran 154 en Semana); dentro, ←→↑↓, Inicio/Fin mueven entre
 * celdas y Enter activa el botón o la cita enfocada.
 */
function useRovingGrid(rows: number, cols: number, initial: Cell) {
  const [active, setActive] = useState<Cell>(initial);
  // Si cambian las dimensiones (otra vista/período), la celda activa se acota.
  const current: Cell = { row: Math.min(active.row, rows - 1), col: Math.min(active.col, cols - 1) };

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-cell]") : null;
    if (!target) return;
    const [r, c] = (target.dataset.cell ?? "0:0").split(":").map(Number);
    let row = r ?? 0;
    let col = c ?? 0;
    switch (event.key) {
      case "ArrowRight": col = Math.min(cols - 1, col + 1); break;
      case "ArrowLeft": col = Math.max(0, col - 1); break;
      case "ArrowDown": row = Math.min(rows - 1, row + 1); break;
      case "ArrowUp": row = Math.max(0, row - 1); break;
      case "Home": col = 0; break;
      case "End": col = cols - 1; break;
      default: return;
    }
    event.preventDefault();
    setActive({ row, col });
    const grid = event.currentTarget;
    requestAnimationFrame(() => {
      grid.querySelector<HTMLElement>(`[data-cell="${row}:${col}"] :is(a, button)`)?.focus();
    });
  }

  /** tabIndex de los controles de una celda: solo la activa entra en el orden de Tab. */
  const tabIndexFor = (row: number, col: number) => (row === current.row && col === current.col ? 0 : -1);
  const focusCell = (row: number, col: number) => setActive({ row, col });
  return { onKeyDown, tabIndexFor, focusCell };
}

/** Vista calendario Día/Semana/Mes compartiendo la consulta de rango ya cargada. */
export function CalendarView(props: CalendarViewProps): JSX.Element {
  const { state } = props;
  const { data, status, fetching, retry } = state;

  if (status === "loading" && !data) return <Skeleton shape="calendar" />;
  if (status === "error") return <ErrorState message="No pudimos cargar el calendario." onRetry={retry} />;
  if (!data) return <EmptyState title="Sin datos para mostrar." />;

  const empty = data.items.length === 0 && (
    <div className={styles.emptyPeriod} role="status">
      {props.filtersActive ? (
        <>
          <p>Ninguna cita de este período coincide con los filtros.</p>
          <Button variant="secondary" size="sm" onClick={props.onClearFilters}>Limpiar filtros</Button>
        </>
      ) : (
        <p>No hay citas en este período. Elegí un horario libre para crear una.</p>
      )}
    </div>
  );

  return props.view === "mes" ? (
    <MonthGrid {...props} items={data.items} busy={fetching} empty={empty} />
  ) : (
    <TimeGrid {...props} view={props.view} items={data.items} busy={fetching} empty={empty} />
  );
}

interface GridProps extends CalendarViewProps {
  items: ListedAppointment[];
  busy: boolean;
  empty: JSX.Element | false;
}

function MonthGrid({ anchor, items, from, busy, empty }: GridProps): JSX.Element {
  const navigate = routeApi.useNavigate();
  const today = todayKey();
  const grid = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  const grouped = byDay(items);
  const weeks = Array.from({ length: grid.length / 7 }, (_, w) => grid.slice(w * 7, w * 7 + 7));
  const todayIndex = grid.indexOf(today);
  const firstOfMonth = grid.findIndex((d) => d.startsWith(month));
  const start = todayIndex >= 0 ? todayIndex : Math.max(0, firstOfMonth);
  const roving = useRovingGrid(weeks.length, 7, { row: Math.floor(start / 7), col: start % 7 });

  return (
    <section className={styles.gridWrap} aria-label="Calendario mensual" aria-busy={busy}>
      {/* tabIndex -1: la grilla es enfocable por script; el Tab entra a su celda activa (foco itinerante). */}
      <div className={styles.monthGrid} role="grid" aria-label="Mes con citas" tabIndex={-1} onKeyDown={roving.onKeyDown}>
        <div role="row" className={styles.contents}>
          {WEEKDAYS.map((d) => (
            <span key={d} className={styles.weekdayHead} role="columnheader">{d}</span>
          ))}
        </div>
        {weeks.map((week, row) => (
          <div key={week[0]} role="row" className={styles.contents}>
            {week.map((day, col) => {
              const appts = grouped.get(day) ?? [];
              const outside = !day.startsWith(month);
              const tab = roving.tabIndexFor(row, col);
              return (
                <div
                  key={day}
                  role="gridcell"
                  data-cell={`${row}:${col}`}
                  className={`${styles.monthCell} ${outside ? styles.outside : ""} ${day === today ? styles.isToday : ""}`}
                  onFocus={() => roving.focusCell(row, col)}
                >
                  <button
                    type="button"
                    tabIndex={tab}
                    className={styles.monthDayButton}
                    aria-label={`${longDate(day)}${day === today ? " (hoy)" : ""}: ${appts.length ? `${appts.length} cita${appts.length === 1 ? "" : "s"}` : "sin citas"}. Ver el día`}
                    aria-current={day === today ? "date" : undefined}
                    onClick={() => void navigate({ search: (prev) => ({ ...prev, view: "dia", fecha: day, page: undefined }) })}
                  >
                    <span className={styles.monthDayNum}>{Number(day.slice(8, 10))}</span>
                  </button>
                  {appts.slice(0, MONTH_CHIPS).map((a) => (
                    <AppointmentChip key={a.id} appointment={a} from={from} tabIndex={tab} />
                  ))}
                  {appts.length > MONTH_CHIPS && (
                    <button
                      type="button"
                      tabIndex={tab}
                      className={styles.moreLink}
                      onClick={() => void navigate({ search: (prev) => ({ ...prev, view: "dia", fecha: day, page: undefined }) })}
                    >
                      +{appts.length - MONTH_CHIPS} más
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {empty}
    </section>
  );
}

function TimeGrid({ view, anchor, items, from, busy, empty, onCreateSlot }: GridProps & { view: "dia" | "semana" }): JSX.Element {
  const navigate = routeApi.useNavigate();
  const today = todayKey();
  const days = view === "dia" ? [anchor] : weekDays(anchor);
  const grouped = byDay(items);
  const todayCol = days.indexOf(today);
  const roving = useRovingGrid(SLOTS.length, days.length, { row: 0, col: Math.max(0, todayCol) });

  return (
    <section className={styles.gridWrap} aria-label={view === "dia" ? "Agenda del día" : "Agenda semanal"} aria-busy={busy}>
      <div
        className={`${styles.timeGrid} ${view === "dia" ? styles.dayView : ""}`}
        role="grid"
        tabIndex={-1}
        aria-label={view === "dia" ? `Citas del ${longDate(anchor)}` : "Citas de la semana por franja horaria"}
        onKeyDown={roving.onKeyDown}
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(${view === "dia" ? 200 : 96}px, 1fr))` }}
      >
        <div role="row" className={styles.contents}>
          <div className={styles.timeCorner} role="columnheader"><span className={styles.srOnly}>Hora</span></div>
          {days.map((day) => (
            <div key={`h-${day}`} className={`${styles.dayHead} ${day === today ? styles.isToday : ""}`} role="columnheader" aria-label={`${longDate(day)}${day === today ? " (hoy)" : ""}`}>
              {dayName(day)} <span className={styles.dayNum}>{Number(day.slice(8, 10))}</span>
            </div>
          ))}
        </div>
        {SLOTS.map((slot, row) => (
          <div key={slot} role="row" className={styles.contents}>
            <div className={styles.slotLabel} role="rowheader">{slot}</div>
            {days.map((day, col) => {
              const appts = (grouped.get(day) ?? []).filter((a) => slotFor(a.dateTime.slice(11, 16), SLOTS) === row);
              const tab = roving.tabIndexFor(row, col);
              return (
                <div
                  key={`${day}-${slot}`}
                  role="gridcell"
                  data-cell={`${row}:${col}`}
                  className={appts.length ? styles.dayCell : styles.slotCellWrap}
                  onFocus={() => roving.focusCell(row, col)}
                >
                  {appts.length === 0 ? (
                    <button
                      type="button"
                      tabIndex={tab}
                      className={styles.slotCell}
                      aria-label={`Crear cita el ${longDate(day)} a las ${slot}`}
                      onClick={() => (onCreateSlot ? onCreateSlot(day, slot) : void navigate({ to: "/agenda/nueva", search: { fecha: day, hora: slot, from } }))}
                    />
                  ) : (
                    // Varias citas en la misma franja se APILAN (la fila crece):
                    // el modelo admite superposición, nada queda tapado.
                    appts.map((a) => {
                      const hour = a.dateTime.slice(11, 16);
                      return (
                        <Link
                          key={a.id}
                          to="/agenda/cita/$id"
                          params={{ id: a.id }}
                          search={from ? { from } : undefined}
                          tabIndex={tab}
                          className={`${styles.eventBlock} ${styles[a.status] ?? ""}`}
                          aria-label={`Cita ${hour}, ${a.clientName}, ${a.serviceName}, ${a.employeeName}, ${APPOINTMENT_STATUS_LABELS[a.status].toLowerCase()}`}
                        >
                          <StatusBadge status={a.status} compact />
                          <span className={styles.chipHour}>{hour}</span> · {a.clientName}
                          {view === "dia" && <span className={styles.chipService}> · {a.serviceName} · {a.employeeName}</span>}
                        </Link>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {empty}
    </section>
  );
}
