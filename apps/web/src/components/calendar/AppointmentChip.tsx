import type { JSX } from "react";
import { Link } from "@tanstack/react-router";
import type { ListedAppointment } from "@belleza-clara/shared";
import styles from "./Calendar.module.css";
import type { AgendaFromSearch } from "../../utils/nav.js";

/** Chip compacto de cita para las celdas del calendario; enlaza a la ficha [detalle dedicado]. */
export function AppointmentChip({ appointment, from }: { appointment: ListedAppointment; from?: AgendaFromSearch }): JSX.Element {
  const hour = appointment.dateTime.slice(11, 16);
  const estadoLabel =
    appointment.status === "pending" ? "pendiente" : appointment.status === "completed" ? "completada" : "cancelada";
  return (
    <Link
      to="/agenda/cita/$id"
      params={{ id: appointment.id }}
      search={from ? { from } : undefined}

      className={`${styles.chip} ${styles[appointment.status]}`}
      aria-label={`Cita ${hour}, ${appointment.clientName}, ${appointment.serviceName}, ${estadoLabel}`}
    >
      <span className={styles.chipHour}>{hour}</span>{" "}
      <span className={styles.chipName}>{appointment.clientName}</span>{" "}
      <span className={styles.chipService}>· {appointment.serviceName}</span>
    </Link>
  );
}
