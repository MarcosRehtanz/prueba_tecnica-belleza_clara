import type { JSX } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import type { AgendaView, ListedAppointment } from "@belleza-clara/shared";
import { EmptyState, ErrorState, Skeleton } from "../states.js";
import { AppointmentChip } from "./AppointmentChip.js";
import type { UseAgendaQueryResult } from "../../hooks/useAgendaQuery.js";
import { dayName, daySlots, monthGrid, slotFor, todayKey, weekDays } from "../../utils/calendar.js";
import styles from "./Calendar.module.css";

const routeApi = getRouteApi("/agenda");
const SLOTS = daySlots();
const SLOT_PX = 28; // alto de franja de 30 min (coincide con .slotCellFull)

interface CalendarViewProps {
  view: Exclude<AgendaView, "lista">;
  anchor: string;
  state: UseAgendaQueryResult;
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
export function CalendarView({ view, anchor, state }: CalendarViewProps): JSX.Element {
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
                  <AppointmentChip key={a.id} appointment={a} />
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
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(96px, 1fr))` }}
      >
        {/* columna de horas */}
        <div className={styles.timeCol} aria-hidden="true">
          <div className={styles.dayHead} />
          {SLOTS.map((slot, i) => (
            <div key={slot} className={styles.slotLabel} style={{ height: SLOT_PX }}>
              {i % 2 === 0 ? slot : ""}
            </div>
          ))}
        </div>
        {days.map((day) => {
          const appts = grouped.get(day) ?? [];
          return (
            <div key={day} className={`${day === today ? styles.isToday : ""}`}>
              <div className={styles.dayHead}>
                {dayName(day)} <span className={styles.dayNum}>{Number(day.slice(8, 10))}</span>
              </div>
              <div className={styles.dayBody} style={{ height: SLOTS.length * SLOT_PX }} role="rowgroup">
                {SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    role="gridcell"
                    className={styles.slotCell}
                    style={{ height: SLOT_PX }}
                    aria-label={`Crear cita el ${day} a las ${slot}`}
                    onClick={() => void navigate({ to: "/agenda/nueva", search: { fecha: day, hora: slot } })}
                  />
                ))}
                {appts.map((a) => {
                  const idx = slotFor(a.dateTime.slice(11, 16), SLOTS);
                  // colisiones: desplaza levemente cada cita que cae en el mismo slot
                  const sameSlot = appts.filter((x) => slotFor(x.dateTime.slice(11, 16), SLOTS) === idx);
                  const dup = sameSlot.indexOf(a);
                  return (
                    <Link
                      key={a.id}
                      to="/agenda/cita/$id"
                      params={{ id: a.id }}
                      className={`${styles.eventBlock} ${styles[a.status] ?? ""}`}
                      style={{ top: idx * SLOT_PX + 1, left: 4 + dup * 6, right: Math.max(4, 4 - dup * 6) }}
                      aria-label={`Cita ${a.dateTime.slice(11, 16)}, ${a.clientName}, ${a.serviceName}`}
                    >
                      {a.dateTime.slice(11, 16)} · {a.clientName}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {data.items.length === 0 && <p className={styles.emptyPeriod}>No hay citas en este período.</p>}
    </section>
  );
}
