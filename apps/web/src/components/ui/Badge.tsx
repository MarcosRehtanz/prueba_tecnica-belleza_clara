import type { JSX, ReactNode } from "react";
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@belleza-clara/shared";
import { Icon, type IconName } from "../Icon.js";
import styles from "./Badge.module.css";

export type BadgeTone = "brand" | "success" | "warning" | "danger" | "neutral";

/** Etiqueta chica de estado o categoría. */
export function Badge({ tone = "brand", icon, outline = false, children }: { tone?: BadgeTone; icon?: IconName; outline?: boolean; children: ReactNode }): JSX.Element {
  return (
    <span className={[styles.badge, outline ? styles.outline : styles[tone]].join(" ")}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

/**
 * ÚNICA fuente del aspecto de un estado de cita (lista, calendario y ficha):
 * pendiente = ciruela + reloj · completada = verde + tilde · cancelada = neutro + cruz + tachado.
 * El rojo queda reservado para errores y acciones destructivas.
 */
export const STATUS_LOOK: Record<AppointmentStatus, { tone: BadgeTone; icon: IconName }> = {
  pending: { tone: "brand", icon: "pendiente" },
  completed: { tone: "success", icon: "completar" },
  cancelled: { tone: "neutral", icon: "cancelar" },
};

export function StatusBadge({ status, compact = false }: { status: AppointmentStatus; compact?: boolean }): JSX.Element {
  const look = STATUS_LOOK[status];
  if (compact) {
    // decorativo: el estado se anuncia en el nombre accesible del enlace que lo contiene
    return (
      <span className={[styles.compact, styles[look.tone]].join(" ")} title={APPOINTMENT_STATUS_LABELS[status]} aria-hidden="true">
        <Icon name={look.icon} size={10} />
      </span>
    );
  }
  return (
    <span className={[styles.badge, styles[look.tone], status === "cancelled" ? styles.struck : ""].join(" ")}>
      <Icon name={look.icon} size={12} />
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}

/** Activo/inactivo de catálogos como Badge (antes era texto plano). */
export function ActiveBadge({ active, feminine = false }: { active: boolean; feminine?: boolean }): JSX.Element {
  return active
    ? <Badge tone="success">{feminine ? "Activa" : "Activo"}</Badge>
    : <Badge tone="neutral">{feminine ? "Inactiva" : "Inactivo"}</Badge>;
}
