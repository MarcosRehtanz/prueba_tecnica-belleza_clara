import { useEffect, useRef, useState } from "react";
import { Modal } from "../components/Modal.js";
import { Link, Outlet, useRouter, useRouterState, type ErrorComponentProps } from "@tanstack/react-router";
import { EmptyState, ErrorState } from "../components/states.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { useDocumentTitle } from "../components/ui/Layout.js";
import { setSimulateError, useSimulateError } from "../hooks/useSimulateError.js";
import styles from "./RootLayout.module.css";
import { ThemeToggle } from "../components/ThemeToggle.js";
import { ManualDownload } from "../components/ManualLink.js";
import { Icon, type IconName } from "../components/Icon.js";

const DESTINOS: Array<{ to: "/agenda" | "/servicios" | "/empleadas" | "/clientas" | "/caja"; icon: IconName; label: string }> = [
  { to: "/agenda", icon: "agenda", label: "Agenda" },
  { to: "/servicios", icon: "servicios", label: "Servicios" },
  { to: "/empleadas", icon: "empleadas", label: "Empleadas" },
  { to: "/clientas", icon: "clientas", label: "Clientas" },
  { to: "/caja", icon: "caja", label: "Caja" },
];

/**
 * Navegación según el ancho:
 * - escritorio (≥ 1100 px): menú lateral completo, con el selector de tema al pie;
 * - tablet (601–1099 px): columna angosta de íconos (el nombre aparece al pasar o
 *   enfocar) con un botón para expandir el menú completo, que se desliza desde la izquierda;
 * - celular (≤ 600 px): barra superior con el botón de menú (hamburguesa) que abre
 *   el mismo menú deslizable.
 * El menú deslizable es un diálogo (Modal "drawer"): foco atrapado, fondo inerte,
 * Escape para cerrar, y se cierra solo al elegir un destino.
 */
export function RootLayout() {
  usePageFocus();
  const [menuOpen, setMenuOpen] = useState(false);
  // al navegar desde el menú, el foco va al título de la pantalla nueva (no al botón del menú)
  const navigated = useRef(false);
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  useEffect(() => setMenuOpen(false), [pathname]);
  const openMenu = () => { navigated.current = false; setMenuOpen(true); };

  return (
    <div className={styles.app}>
      {/* celular: barra superior con el botón de menú */}
      <header className={styles.topbar}>
        <button type="button" className={styles.menuButton} aria-label="Abrir el menú" aria-expanded={menuOpen} aria-haspopup="dialog" onClick={openMenu}>
          <Icon name="menu" size={22} />
        </button>
        <span className={styles.topbarBrand}><img className={styles.logoSm} src="/favicon.svg" alt="" />Ciruela</span>
      </header>

      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <img className={styles.logo} src="/favicon.svg" alt="" />
          <span className={styles.brandText}>Ciruela</span>
        </div>
        {/* tablet: expandir la columna de íconos al menú completo */}
        <button type="button" className={styles.expandButton} aria-label="Expandir el menú" aria-expanded={menuOpen} aria-haspopup="dialog" onClick={openMenu} title="Expandir el menú">
          <Icon name="menu" size={20} />
        </button>
        <nav aria-label="Principal">
          <MainNav rail />
        </nav>
        <ManualDownload className={styles.manualSidebar} labelClassName={styles.railLabel} />
        <ThemeToggle className={styles.theme} />
      </aside>

      <main className={styles.main}>
        <SimulationBanner />
        <Outlet />
      </main>

      {menuOpen && (
        <Modal title="Menú" size="drawer" onClose={() => setMenuOpen(false)} restoreFocus={() => !navigated.current}>
          <nav aria-label="Principal" className={styles.drawerNav}>
            <MainNav onNavigate={() => { navigated.current = true; }} />
          </nav>
          <ManualDownload />
          <ThemeToggle />
        </Modal>
      )}
    </div>
  );
}

/** Lista de destinos. En la columna de íconos (`rail`) el nombre se oculta a la vista pero sigue siendo el nombre accesible. */
function MainNav({ rail = false, onNavigate }: { rail?: boolean; onNavigate?: () => void }) {
  return (
    <ul className={`${styles.nav} ${rail ? styles.railNav : ""}`}>
      {DESTINOS.map((d) => (
        <li key={d.to}>
          <Link
            to={d.to}
            className={styles.navLink}
            title={rail ? d.label : undefined}
            onClick={onNavigate}
            activeProps={{ "aria-current": "page", className: `${styles.navLink} ${styles.active}` }}
          >
            <Icon name={d.icon} size={18} />
            <span className={styles.navLabel}>{d.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Ruta inexistente: mensaje en español con salida a la agenda. */
export function NotFoundPage() {
  useDocumentTitle("Página no encontrada");
  return (
    <EmptyState heading icon="buscar" title="No encontramos esta página." description="Puede que el enlace esté mal escrito o que la página ya no exista.">
      <ButtonLink to="/agenda" icon="agenda">Ir a la agenda</ButtonLink>
    </EmptyState>
  );
}

/** Error inesperado al renderizar una ruta: aviso legible + reintentar, sin volcar el error crudo. */
export function RouteErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <ErrorState
      message="Algo salió mal al mostrar esta pantalla."
      onRetry={() => {
        reset();
        void router.invalidate();
      }}
    />
  );
}

/** Aviso permanente mientras la simulación de errores está activa (ver useSimulateError). */
function SimulationBanner() {
  const active = useSimulateError();
  if (!active) return null;
  return (
    <div className={styles.banner} role="status">
      <strong>Modo prueba:</strong> los cambios de estado de las citas van a fallar a propósito.
      <Button variant="secondary" size="sm" onClick={() => setSimulateError(false)}>Desactivar</Button>
    </div>
  );
}

/**
 * Al cambiar de PANTALLA (no de filtros) el foco va al h1 de la nueva: el
 * lector de pantalla anuncia dónde está la usuaria y el Tab sigue desde ahí.
 */
function usePageFocus() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Última ruta atendida (no una marca de "primera vez"): en desarrollo React
  // corre los efectos dos veces y la marca hacía mover el foco en la carga inicial.
  const last = useRef(pathname);
  useEffect(() => {
    if (pathname === last.current) return;
    last.current = pathname;
    // Las pantallas se cargan en diferido: el título puede aparecer unos cuadros
    // después. Se busca el título NUEVO por hasta ~2 s y se le da el foco apenas
    // aparece, salvo que la persona ya haya movido el foco a otra parte.
    const previous = document.querySelector<HTMLElement>("main [data-page-title]");
    const startActive = document.activeElement;
    let frame = 0;
    let tries = 0;
    const tryFocus = () => {
      const active = document.activeElement;
      if (active !== startActive && active !== document.body) return; // la persona ya eligió dónde estar
      const title = document.querySelector<HTMLElement>("main [data-page-title]");
      if (title && (title !== previous || tries > 3)) {
        title.focus({ preventScroll: true });
        return;
      }
      if (tries++ < 120) frame = requestAnimationFrame(tryFocus);
    };
    frame = requestAnimationFrame(tryFocus);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}
