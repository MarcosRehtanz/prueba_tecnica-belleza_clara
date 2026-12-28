import type { JSX, ReactNode } from "react";
import styles from "./Avatar.module.css";

/** "Lucía Paredes" → "LP" (dos iniciales como máximo). */
export function initials(name: string): string {
  return name.trim().split(/\s+/).map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();
}

/**
 * Iniciales en un círculo: ayudan a ubicar a una persona de un vistazo. Es
 * decorativo (el nombre siempre va al lado), por eso `aria-hidden`.
 */
export function Avatar({ name, size = "md", muted = false }: { name: string; size?: "sm" | "md" | "lg"; muted?: boolean }): JSX.Element {
  return <span className={[styles.avatar, styles[size], muted ? styles.muted : ""].join(" ")} aria-hidden="true">{initials(name)}</span>;
}

/** Celda de persona: avatar + nombre + dato secundario (teléfono, especialidad…). */
export function PersonCell({ name, label, sub, muted = false, extra }: {
  name: string;
  /** Lo que se muestra como nombre (p. ej. un enlace); por defecto, `name`. */
  label?: ReactNode;
  sub?: ReactNode;
  muted?: boolean;
  extra?: ReactNode;
}): JSX.Element {
  return (
    <span className={styles.person}>
      <Avatar name={name} size="sm" muted={muted} />
      <span className={styles.text}>
        <span className={styles.name}>{label ?? name}{extra && <> {extra}</>}</span>
        {sub && <span className={styles.sub}>{sub}</span>}
      </span>
    </span>
  );
}
