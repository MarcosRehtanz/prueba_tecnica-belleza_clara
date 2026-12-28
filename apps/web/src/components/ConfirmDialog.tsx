import type { JSX, ReactNode } from "react";
import { Modal } from "./Modal.js";
import { Button } from "./ui/Button.js";
import { Actions } from "./ui/Layout.js";
import styles from "./ConfirmDialog.module.css";

interface ConfirmDialogProps {
  title: string;
  /** Pregunta o explicación principal. */
  message?: ReactNode;
  /** Resumen de lo que se va a guardar: `[etiqueta, valor]`. */
  lines?: Array<[string, ReactNode]>;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  /** Escritura en curso: deshabilita Confirmar (evita doble envío). */
  busy?: boolean;
  /** Dato que se elige en la misma confirmación (p. ej. el medio de pago al completar). */
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Paso de confirmación ANTES de escribir (regla de interacción 3): toda alta,
 * edición o baja muestra qué se va a guardar y espera "Confirmar". Mientras la
 * escritura está en curso, Confirmar queda deshabilitado (sin doble envío).
 */
export function ConfirmDialog({ title, message, lines, confirmLabel = "Confirmar", tone = "primary", busy = false, children, onConfirm, onCancel }: ConfirmDialogProps): JSX.Element {
  return (
    <Modal title={title} onClose={() => { if (!busy) onCancel(); }}>
      {message && <p>{message}</p>}
      {lines && lines.length > 0 && (
        <ul className={styles.lines}>
          {lines.map(([label, value]) => (
            <li key={label}><strong>{label}:</strong> {value}</li>
          ))}
        </ul>
      )}
      {children}
      <Actions>
        <Button variant="neutral" onClick={onCancel} disabled={busy}>Volver</Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} loading={busy} onClick={() => { if (!busy) onConfirm(); }}>
          {busy ? "Guardando…" : confirmLabel}
        </Button>
      </Actions>
    </Modal>
  );
}
