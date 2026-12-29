import { useEffect, useId, useRef, useState, type JSX, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./Modal.module.css";
import { IconButton } from "./ui/Button.js";

interface ModalProps {
  title: string;
  children: ReactNode;
  /** Cerrar al pulsar Escape, la X o el fondo. */
  onClose: () => void;
  /**
   * "full": ocupa toda la pantalla (formularios largos como el alta de cita).
   * "drawer": panel de alto completo que se desliza desde la izquierda (menú en tablet y celular).
   */
  size?: "normal" | "full" | "drawer";
  /**
   * ¿Devolver el foco al elemento que lo abrió al cerrar? Por defecto sí. El menú
   * lo desactiva al navegar: el foco tiene que ir al título de la pantalla nueva.
   */
  restoreFocus?: () => boolean;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Pila de modales abiertos. Con diálogos anidados (alta de cita → "Confirmar
 * nueva cita") SOLO el de arriba responde a Escape y atrapa el foco: antes cada
 * uno escuchaba por su cuenta y un Escape cerraba los dos, perdiendo el formulario.
 */
const stack: string[] = [];
const isTop = (id: string) => stack[stack.length - 1] === id;

/** El contenido de la app (todo `#root`) queda inerte mientras haya un modal. */
function syncBackgroundInert() {
  const root = document.getElementById("root");
  if (!root) return;
  if (stack.length > 0) root.setAttribute("inert", "");
  else root.removeAttribute("inert");
}

/**
 * Diálogo modal accesible [7]: se monta en `body` (portal) con el resto de la app
 * inerte, atrapa Tab/Shift+Tab dentro del panel, cierra con Escape (solo el de
 * arriba de la pila) y devuelve el foco al elemento que lo abrió.
 */
export function Modal({ title, children, onClose, size = "normal", restoreFocus }: ModalProps): JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  // Profundidad en la pila al montarse: un modal anidado se dibuja (con su
  // fondo) por encima del anterior, que queda oscurecido.
  const [depth] = useState(() => stack.length);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const restoreFocusRef = useRef(restoreFocus);
  restoreFocusRef.current = restoreFocus;

  // Registro en la pila + foco inicial + devolución de foco al cerrar.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    stack.push(id);
    syncBackgroundInert();
    // Primer control del CONTENIDO (no la X del encabezado); si no hay, la X.
    const first = contentRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => {
      const index = stack.lastIndexOf(id);
      if (index !== -1) stack.splice(index, 1);
      syncBackgroundInert();
      // El activador puede haber desaparecido (p. ej. la fila cambió de estado).
      if (previous?.isConnected && (restoreFocusRef.current?.() ?? true)) previous.focus();
    };
  }, [id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!isTop(id)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      const outside = !(active instanceof Node) || !panelRef.current.contains(active);
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [id]);

  return createPortal(
    <>
      {/* Fondo: cerrar con clic fuera del panel (fuera del orden de Tab). */}
      <button type="button" className={styles.backdrop} style={{ zIndex: `calc(var(--z-modal-backdrop) + ${depth * 2})` }} aria-label="Cerrar" onClick={onClose} tabIndex={-1} />
      <div
        ref={panelRef}
        className={`${styles.panel} ${size === "full" ? styles.full : ""} ${size === "drawer" ? styles.drawer : ""}`}
        style={{ zIndex: `calc(var(--z-modal) + ${depth * 2})` }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.headRow}>
          <h2 id={titleId} className={styles.title}>{title}</h2>
          <IconButton icon="cerrar" label="Cerrar" ghost onClick={onClose} />
        </div>
        <div ref={contentRef} className={styles.content}>
          {children}
        </div>
      </div>
    </>,
    document.body,
  );
}
