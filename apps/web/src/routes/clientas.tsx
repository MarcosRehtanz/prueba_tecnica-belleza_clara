import { useCatalog } from "../hooks/useCatalog.js";
import { EmptyState, ErrorState, Loading } from "../components/states.js";
import { formatMoney } from "../utils/money.js";
import styles from "./Servicios.module.css";

interface ClientRow { id: string; name: string; phone: string; appointmentsCount: number; lastVisit?: string; totalCompleted: number }

export function ClientasPage() {
  const { items, status, retry } = useCatalog<ClientRow>("/api/clients");
  return (
    <div className={styles.page}>
      <div className={styles.header}><h1>Clientas</h1></div>
      <section aria-label="Listado de clientas">
        {status === "loading" && <Loading message="Cargando clientas…" />}
        {status === "error" && <ErrorState message="No pudimos cargar las clientas." onRetry={retry} />}
        {status === "ok" && items.length === 0 && <EmptyState title="Todavía no hay clientas." />}
        {status === "ok" && items.length > 0 && (
          <table className={styles.table}>
            <caption className={styles.srOnly}>Clientas</caption>
            <thead><tr><th scope="col">Nombre</th><th scope="col">Teléfono</th><th scope="col">Citas</th><th scope="col">Última visita</th><th scope="col" className={styles.num}>Total completado</th></tr></thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.phone}</td>
                  <td>{c.appointmentsCount}</td>
                  <td>{c.lastVisit ? c.lastVisit.slice(0, 10) : "—"}</td>
                  <td className={styles.num}>{formatMoney(c.totalCompleted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
