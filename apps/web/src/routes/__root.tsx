import { Link, Outlet } from "@tanstack/react-router";
import styles from "./RootLayout.module.css";
import { Icon } from "../components/Icon.js";

/** Layout con navegación principal accesible (link activo vía aria-current). */
export function RootLayout() {
  return (
    <div className={styles.app}>
      <header className={styles.topbar}>
        <span className={styles.brand}>
          <Icon name="agenda" /> Belleza Clara
        </span>
        <nav aria-label="Principal">
          <ul className={styles.nav}>
            <li><NavTab to="/agenda">Agenda</NavTab></li>
            <li><NavTab to="/servicios">Servicios</NavTab></li>
            <li><NavTab to="/empleadas">Empleadas</NavTab></li>
            <li><NavTab to="/clientas">Clientas</NavTab></li>
            <li><NavTab to="/caja">Caja</NavTab></li>
          </ul>
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}

/** Link de pestaña que marca el estado activo con aria-current [7]. */
function NavTab({ to, children }: { to: "/agenda" | "/servicios" | "/empleadas" | "/clientas" | "/caja"; children: React.ReactNode }) {
  return (
    <Link to={to} activeProps={{ "aria-current": "page", className: styles.active }}>
      {children}
    </Link>
  );
}
