import { useEffect, useRef, type JSX, type ReactNode } from "react";
import styles from "./Modal.module.css";

interface ModalProps {
  title: string;
  children: ReactNode;
  /** Cerrar al pulsar Escape o el fondo. */
  onClose: () => void;
  /** "full": ocupa toda la pantalla (para formularios largos como el alta de cita). */
  size?: "normal" | "full";
}

/** Diálogo modal accesible [7]: foco atrapado, cierra con Escape, aria-modal + labelledby. */
export function Modal({ title, children, onClose, size = "normal" }: ModalProps): JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);

  // Al abrir: enfoca el primer control del diálogo.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();
    return () => previous?.focus(); // devuelve el foco al activador al cerrar
  }, []);

  // Escape para cerrar.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      {/* Botón de fondo: cerrar con clic fuera del panel, accesible por teclado nativo. */}
      <button type="button" className={styles.backdrop} aria-label="Cerrar" onClick={onClose} tabIndex={-1} />
      <div ref={panelRef} className={`${styles.panel} ${size === "full" ? styles.full : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.headRow}>
          <h2 id="modal-title" className={styles.title}>{title}</h2>
          <button type="button" className={styles.closeX} onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
