import { Link, Outlet } from "@tanstack/react-router";
import styles from "./RootLayout.module.css";
import { Icon, type IconName } from "../components/Icon.js";

/** Layout con sidebar de navegación accesible (link activo vía aria-current). */
export function RootLayout() {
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
