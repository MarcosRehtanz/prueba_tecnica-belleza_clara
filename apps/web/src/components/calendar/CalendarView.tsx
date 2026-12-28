import { Fragment, type JSX } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import type { AgendaView, ListedAppointment } from "@belleza-clara/shared";
import { EmptyState, ErrorState, Skeleton } from "../states.js";
import { AppointmentChip } from "./AppointmentChip.js";
import type { UseAgendaQueryResult } from "../../hooks/useAgendaQuery.js";
import type { AgendaFromSearch } from "../../utils/nav.js";
import { dayName, daySlots, monthGrid, slotFor, todayKey, weekDays } from "../../utils/calendar.js";
import styles from "./Calendar.module.css";

const routeApi = getRouteApi("/agenda");
const SLOTS = daySlots();
const SLOT_PX = 28; // alto de franja de 30 min (coincide con .slotCellFull)

interface CalendarViewProps {
  view: Exclude<AgendaView, "lista">;
  anchor: string;
  state: UseAgendaQueryResult;
  /** Filtros de la agenda para que el retorno los restaure [4]. */
  from?: AgendaFromSearch;
  /** Abrir el alta en modal con el hueco precargado (en vez de navegar). */
  onCreateSlot?: (fecha: string, hora: string) => void;
}

/** Agrupa las citas por día (clave AAAA-MM-DD). */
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

/** Vista calendario Día/Semana/Mes compartiendo la consulta de rango ya cargada. */
export function CalendarView({ view, anchor, state, from, onCreateSlot }: CalendarViewProps): JSX.Element {
  const navigate = routeApi.useNavigate();
  const { data, status, retry } = state;
  const today = todayKey();

  if (status === "loading" && !data) return <Skeleton rows={6} />;
  if (status === "error") return <ErrorState message="No pudimos cargar el calendario." onRetry={retry} />;
  if (!data) return <EmptyState title="Sin datos para mostrar." />;

  const grouped = byDay(data.items);

  if (view === "mes") {
    const grid = monthGrid(anchor);
    const month = anchor.slice(0, 7);
    return (
      <section className={styles.gridWrap} aria-label="Calendario mensual" aria-busy={status === "loading"}>
        <div className={styles.monthGrid} role="grid" aria-label="Mes con citas">
          {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => (
            <span key={d} className={styles.weekdayHead} role="columnheader">{d}</span>
          ))}
          {grid.map((day) => {
            const appts = grouped.get(day) ?? [];
            const outside = !day.startsWith(month);
            return (
              <div
                key={day}
                role="gridcell"
                className={`${styles.monthCell} ${outside ? styles.outside : ""} ${day === today ? styles.isToday : ""}`}
                aria-label={`${day}${appts.length ? `, ${appts.length} cita${appts.length === 1 ? "" : "s"}` : ", sin citas"}`}
              >
                <button
                  type="button"
                  className={styles.monthDayButton}
                  onClick={() => void navigate({ search: (prev) => ({ ...prev, view: "dia", fecha: day }) })}
                >
                  {Number(day.slice(8, 10))}
                </button>
                {appts.slice(0, 4).map((a) => (
                  <AppointmentChip key={a.id} appointment={a} from={from} />
                ))}
                {appts.length > 4 && <span className={styles.chipHour}>+{appts.length - 4} más</span>}
              </div>
            );
          })}
        </div>
        {data.items.length === 0 && <p className={styles.emptyPeriod}>No hay citas este mes.</p>}
      </section>
    );
  }

  const days = view === "dia" ? [anchor] : weekDays(anchor);
  return (
    <section className={styles.gridWrap} aria-label={view === "dia" ? "Agenda del día" : "Agenda semanal"} aria-busy={status === "loading"}>
      <div
        className={styles.timeGrid}
        role="grid"
        aria-rowcount={SLOTS.length + 1}
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(96px, 1fr))`, gridTemplateRows: `46px repeat(${SLOTS.length}, ${SLOT_PX}px)` }}
      >
        <div className={styles.timeCorner} aria-hidden="true" />
        {days.map((day) => (
          <div key={`h-${day}`} className={`${styles.dayHead} ${day === today ? styles.isToday : ""}`} role="columnheader">
            {dayName(day)} <span className={styles.dayNum}>{Number(day.slice(8, 10))}</span>
          </div>
        ))}
        {SLOTS.map((slot, row) => (
          <Fragment key={slot}>
            <div className={styles.slotLabel} aria-hidden="true">{slot}</div>
            {days.map((day) => {
              const appts = (grouped.get(day) ?? []).filter((a) => slotFor(a.dateTime.slice(11, 16), SLOTS) === row);
              if (appts.length === 0) {
                return (
                  <button
                    key={`${day}-${slot}`}
                    type="button"
                    role="gridcell"
                    className={styles.slotCell}
                    aria-label={`Crear cita el ${day} a las ${slot}`}
                    onClick={() => (onCreateSlot ? onCreateSlot(day, slot) : void navigate({ to: "/agenda/nueva", search: { fecha: day, hora: slot, from } }))}
                  />
                );
              }
              return (
                <div key={`${day}-${slot}`} className={styles.dayCell} role="gridcell" aria-label={`${day} ${slot}: ${appts.length} cita${appts.length === 1 ? "" : "s"}`}>
                  {appts.map((a) => (
                    <Link
                      key={a.id}
                      to="/agenda/cita/$id"
                      params={{ id: a.id }}
                      search={from ? { from } : undefined}
                      className={`${styles.eventBlock} ${styles[a.status] ?? ""}`}
                      aria-label={`Cita ${slot}, ${a.clientName}, ${a.serviceName}`}
                    >
                      {slot} · {a.clientName}
                    </Link>
                  ))}
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
      {data.items.length === 0 && <p className={styles.emptyPeriod}>No hay citas en este período.</p>}
    </section>
  );
}
