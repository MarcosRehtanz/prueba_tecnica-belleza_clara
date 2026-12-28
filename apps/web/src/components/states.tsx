import type { JSX, ReactNode } from "react";
import { Icon, type IconName } from "./Icon.js";
import { Button } from "./ui/Button.js";
import styles from "./states.module.css";

/** Forma del esqueleto de carga: imita la pantalla real para que no salte el layout. */
export type SkeletonShape = "table" | "cards-table" | "calendar" | "detail";

/** Skeleton de carga [6]: anuncia "Cargando…" y muestra la forma de lo que viene. */
export function Skeleton({ rows = 5, shape = "table" }: { rows?: number; shape?: SkeletonShape }): JSX.Element {
  return (
    // Región viva SIN aria-busy (con aria-busy los lectores ignoran su contenido);
    // el aria-busy va en la sección que se está cargando. data-loading: para tests.
    <div role="status" data-loading className={styles.skeleton}>
      <div aria-hidden="true" className={styles.skeletonStack}>
        {(shape === "cards-table" || shape === "calendar") && (
          <div className={styles.skeletonCards}>
            {Array.from({ length: 4 }, (_, i) => <div key={i} className={`${styles.block} ${styles.card}`} />)}
          </div>
        )}
        {shape === "calendar" ? (
          <div className={`${styles.block} ${styles.calendar}`} />
        ) : shape === "detail" ? (
          <div className={`${styles.block} ${styles.detail}`} />
        ) : (
          <div className={styles.skeletonRows}>
            <div className={`${styles.block} ${styles.head}`} />
            {Array.from({ length: rows }, (_, i) => <div key={i} className={`${styles.block} ${styles.row}`} />)}
          </div>
        )}
      </div>
      <span className={styles.srOnly}>Cargando…</span>
    </div>
  );
}

/** Vista de estado (vacío, sin resultados, error, no encontrado): ícono + título + acción. */
function StateView({ icon, title, description, tone = "neutral", role, heading = false, children }: { icon: IconName; title: string; description?: string; tone?: "neutral" | "danger"; role?: "alert" | "status"; heading?: boolean; children?: ReactNode }): JSX.Element {
  return (
    <div className={`${styles.state} ${tone === "danger" ? styles.danger : ""}`} role={role}>
      <span className={styles.stateIcon} aria-hidden="true"><Icon name={icon} size={24} /></span>
      {heading ? <h1 className={styles.stateTitle} tabIndex={-1} data-page-title>{title}</h1> : <p className={styles.stateTitle}>{title}</p>}
      {description && <p className={styles.stateDescription}>{description}</p>}
      {children && <div className={styles.stateActions}>{children}</div>}
    </div>
  );
}

/** Error con reintento [6]: acento rojo e ícono, distinto de un vacío. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }): JSX.Element {
  return (
    <StateView icon="error" tone="danger" role="alert" title={message} description="Revisá la conexión y volvé a intentar.">
      <Button variant="secondary" icon="reintentar" onClick={onRetry}>Reintentar</Button>
    </StateView>
  );
}

/** Vacío (sin datos o sin resultados por filtro). `children` = acciones [6]. */
export function EmptyState({ title, description, icon = "vacio", heading = false, children }: { title: string; description?: string; icon?: IconName; heading?: boolean; children?: ReactNode }): JSX.Element {
  return <StateView icon={icon} title={title} description={description} heading={heading}>{children}</StateView>;
}
