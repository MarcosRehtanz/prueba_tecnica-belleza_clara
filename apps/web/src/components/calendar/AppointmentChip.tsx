import type { JSX } from "react";
import { Link } from "@tanstack/react-router";
import { APPOINTMENT_STATUS_LABELS, type ListedAppointment } from "@belleza-clara/shared";
import { StatusBadge } from "../ui/Badge.js";
import styles from "./Calendar.module.css";
import type { AgendaFromSearch } from "../../utils/nav.js";

/** Chip compacto de cita para las celdas del calendario; enlaza a la ficha [detalle dedicado]. */
export function AppointmentChip({ appointment, from, tabIndex }: { appointment: ListedAppointment; from?: AgendaFromSearch; tabIndex?: number }): JSX.Element {
  const hour = appointment.dateTime.slice(11, 16);
  return (
    <Link
      to="/agenda/cita/$id"
      params={{ id: appointment.id }}
      search={from ? { from } : undefined}
      tabIndex={tabIndex}
      className={`${styles.chip} ${styles[appointment.status]}`}
      aria-label={`Cita ${hour}, ${appointment.clientName}, ${appointment.serviceName}, ${APPOINTMENT_STATUS_LABELS[appointment.status].toLowerCase()}`}
    >
      <StatusBadge status={appointment.status} compact />
      <span className={styles.chipHour}>{hour}</span>{" "}
      <span className={styles.chipName}>{appointment.clientName}</span>{" "}
      <span className={styles.chipService}>· {appointment.serviceName}</span>
    </Link>
  );
}
