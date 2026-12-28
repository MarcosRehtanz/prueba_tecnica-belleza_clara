import { createPortal } from "react-dom";
import { IconButton } from "./ui/Button.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import styles from "./Toast.module.css";

export type ToastKind = "success" | "error";
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  notify: (kind: ToastKind, message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

let counter = 0;

/** Proveedor de avisos. Coloca el `<ToastViewport/>` dentro para que se rendericen. */
export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const notify = useCallback(
    (kind: ToastKind, message: string) => {
      const id = ++counter;
      // el cierre automático lo maneja cada aviso (se pausa con el mouse o el foco)
      setToasts((t) => [...t, { id, kind, message }]);
    },
    [],
  );

  const api = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast debe usarse dentro de <ToastProvider>");
  return ctx;
}

/** Tiempo de lectura de un aviso de éxito; se pausa mientras se lo señala o enfoca. */
const SUCCESS_MS = 6000;

/**
 * Avisos [3][7]. Viven en `body` (portal), FUERA de `#root`: mientras hay un
 * modal, `#root` queda inerte y una región viva adentro no se anunciaría.
 * Dos regiones: éxitos en `status` (polite) y errores en `alert` (assertive).
 * Los errores NO se cierran solos (WCAG 2.2.1): los cierra la usuaria.
 */
function ToastViewport({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return createPortal(
    <div className={styles.viewport}>
      <div role="alert" className={styles.region}>
        {toasts.filter((t) => t.kind === "error").map((t) => <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />)}
      </div>
      <div role="status" aria-live="polite" className={styles.region}>
        {toasts.filter((t) => t.kind === "success").map((t) => <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />)}
      </div>
    </div>,
    document.body,
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(SUCCESS_MS);
  useEffect(() => {
    if (toast.kind === "error" || paused) return;
    const started = Date.now();
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [toast, paused, onDismiss]);
  return (
    <div
      className={`${styles.toast} ${toast.kind === "error" ? styles.error : styles.success}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.message}>{toast.message}</span>
      <IconButton icon="cerrar" label="Cerrar aviso" size="sm" ghost onClick={() => onDismiss(toast.id)} />
    </div>
  );
}
