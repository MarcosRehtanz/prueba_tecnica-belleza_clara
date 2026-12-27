import styles from "./states.module.css";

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

/** Estado vacío: sin datos o por filtro. Recibe children para acciones (p.ej. Limpiar filtros) [6]. */
export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className={styles.center}>
      <p>{title}</p>
      {children}
    </div>
  );
}
