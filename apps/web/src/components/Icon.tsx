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
  // billete: efectivo / Caja
  efectivo: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 10v4M18 10v4" />
    </>
  ),
  // edificio con columnas: banco / Cuenta
  banco: (
    <>
      <path d="M3 10 12 4l9 6" />
      <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
    </>
  ),
  entrada: <path d="M12 19V5M6 11l6-6 6 6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  // libro abierto: manual
  manual: (
    <>
      <path d="M3 5.5C5.5 4.5 9 4.5 12 6.5c3-2 6.5-2 9-1V19c-2.5-1-6-1-9 1-3-2-6.5-2-9-1Z" />
      <path d="M12 6.5V20" />
    </>
  ),
  descargar: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  sol: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  luna: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  pantalla: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  salida: <path d="M12 5v14M6 13l6 6 6-6" />,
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
  cerrar: <path d="M6 6l12 12M18 6 6 18" />,
  anterior: <path d="m15 18-6-6 6-6" />,
  siguiente: <path d="m9 18 6-6-6-6" />,
  editar: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  eliminar: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  reintentar: (
    <>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v5h-5" />
    </>
  ),
  vacio: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 14h4l2 3h4l2-3h4" />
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
