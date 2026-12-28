import type { JSX } from "react";
import { Button } from "./Button.js";
import styles from "./Layout.module.css";

/** Paginación accesible: anterior / "Página X de Y" / siguiente. */
export function Pagination({ page, pageCount, total, noun, onChange, label }: { page: number; pageCount: number; total?: number; noun?: string; onChange: (page: number) => void; label: string }): JSX.Element {
  const pages = Math.max(1, pageCount);
  return (
    <nav className={styles.pagination} aria-label={label}>
      <Button variant="neutral" size="sm" icon="anterior" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</Button>
      <span className={styles.pageInfo}>
        Página {page} de {pages}{total !== undefined && noun ? ` · ${total} ${noun}` : ""}
      </span>
      <Button variant="neutral" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Siguiente
      </Button>
    </nav>
  );
}
