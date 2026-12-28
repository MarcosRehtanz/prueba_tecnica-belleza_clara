import type { JSX } from "react";
import styles from "./Icon.module.css";

/** Set de íconos SVG inline (stroke currentColor). Sin emojis. */
const PATHS = {
  crear: <path d="M12 5v14M5 12h14" />,
  buscar: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  completar: <path d="m4 12 5 5L20 6" />,
  cancelar: <path d="M6 6l12 12M18 6 6 18" />,
  pendiente: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  agenda: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  servicios: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" />
    </>
  ),
  empleadas: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="3.5" />
      <path d="M20 8v6M17 11h6" />
    </>
  ),
  clientas: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  caja: (
    <>
      <path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="15" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  error: (
    <>
      <path d="M12 3 3 20h18L12 3Z" />
      <path d="M12 9v5m0 3h.01" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  /** Texto para lectores de pantalla. Si se omite, el ícono es decorativo (aria-hidden). */
  label?: string;
  size?: number;
}

export function Icon({ name, label, size = 16 }: IconProps): JSX.Element {
  const decorative = !label;
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={label}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
