import styles from "./states.module.css";

/** Skeleton de carga (filas fantasma) para tablas y tarjetas [6]. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando">
      <div className={styles.skeletonStack} aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={styles.skeletonRow} />
        ))}
      </div>
      <span className={styles.srOnly}>Cargando…</span>
    </div>
  );
}

/** Estado de carga: aria-busy para lectores de pantalla [6][7]. */
export function Loading({ message = "Cargando…" }: { message?: string }) {
  return (
    <div className={styles.center} role="status" aria-busy="true">
      <span className={styles.spinner} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/** Estado de error con acción de reintento [6]. */
export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.center} role="alert">
      <p>{message}</p>
      <button type="button" className={styles.button} onClick={onRetry}>
        Reintentar
      </button>
    </div>
  );
}

/** Estado vacío: sin datos o por filtro. Recibe children para acciones (p.ej. crear el primer registro) [6]. */
export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className={styles.center}>
      <p>{title}</p>
      {children}
    </div>
  );
}
