import type { JSX } from "react";
import styles from "./Icon.module.css";

/** Set de íconos SVG inline (stroke currentColor). Sin emojis: [7] accesibilidad. */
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
      <path d="M8 2v4m8-4v4M4 8h16" />
      <rect x="4" y="4" width="16" height="16" rx="1" />
    </>
  ),
  caja: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4m0 4h.01" />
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
