import { useEffect, useRef } from "react";
import { Link, Outlet, useRouter, useRouterState, type ErrorComponentProps } from "@tanstack/react-router";
import { EmptyState, ErrorState } from "../components/states.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { useDocumentTitle } from "../components/ui/Layout.js";
import { setSimulateError, useSimulateError } from "../hooks/useSimulateError.js";
import styles from "./RootLayout.module.css";
import { Icon, type IconName } from "../components/Icon.js";

/** Layout con sidebar de navegación accesible (link activo vía aria-current). */
export function RootLayout() {
  usePageFocus();
  return (
    <div className={styles.app}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <Icon name="agenda" size={20} />
          <span>Belleza Clara</span>
        </div>
        <nav aria-label="Principal">
          <ul className={styles.nav}>
            <li><NavItem to="/agenda" icon="agenda">Agenda</NavItem></li>
            <li><NavItem to="/servicios" icon="servicios">Servicios</NavItem></li>
            <li><NavItem to="/empleadas" icon="empleadas">Empleadas</NavItem></li>
            <li><NavItem to="/clientas" icon="clientas">Clientas</NavItem></li>
            <li><NavItem to="/caja" icon="caja">Caja</NavItem></li>
          </ul>
        </nav>
      </aside>
      <main className={styles.main}>
        <SimulationBanner />
        <Outlet />
      </main>
    </div>
  );
}

function NavItem({ to, icon, children }: { to: "/agenda" | "/servicios" | "/empleadas" | "/clientas" | "/caja"; icon: IconName; children: React.ReactNode }) {
  return (
    <Link to={to} className={styles.navLink} activeProps={{ "aria-current": "page", className: `${styles.navLink} ${styles.active}` }}>
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </Link>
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
