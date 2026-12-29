import { useState, type JSX } from "react";
import {
  EXPENSE_KIND_LABELS,
  PAGE_SIZES,
  PAYMENT_METHOD_LABELS,
  previousMonth,
  type Expense,
  type ExpensesPage,
} from "@belleza-clara/shared";
import { getRouteApi } from "@tanstack/react-router";
import { SearchField } from "../components/ui/SearchField.js";
import { ApiError, apiFetch } from "../api/client.js";
import { useCaja } from "../hooks/useCaja.js";
import { useFetch } from "../hooks/useFetch.js";
import { ExpenseForm, rubroLabel } from "../components/ExpenseForm.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { Badge } from "../components/ui/Badge.js";
import { StatCards, Toolbar } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import { formatDay, monthLabel } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { monthOf, rangeQuery } from "../utils/period.js";
import styles from "./Caja.module.css";

const routeApi = getRouteApi("/caja");

/** Pestaña Gastos: los del período, con edición, baja lógica y "repetir fijos del mes anterior". */
export function CajaGastosPage(): JSX.Element {
  const { period, reloadKey, refresh } = useCaja();
  const { notify } = useToast();
  const search = routeApi.useSearch();
  // el navegador de "/caja" iría al Resumen: cada acción indica su pestaña
  const navigate = routeApi.useNavigate();
  // paginado y búsqueda en el servidor; los totales son de TODO el filtro
  const qs = `${rangeQuery(period)}&limit=${PAGE_SIZES.expenses}${search.q ? `&q=${encodeURIComponent(search.q)}` : ""}${search.page ? `&page=${search.page}` : ""}`;
  const list = useFetch<ExpensesPage>(`/api/expenses?${qs}`, reloadKey);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);

  // Repetir fijos: solo en vista Mes. La vista previa la calcula la API con la
  // MISMA regla que aplica al copiar.
  const month = period.periodo === "mes" ? monthOf(period.from) : null;
  const preview = useFetch<Expense[]>(month ? `/api/expenses/copy-fixed?month=${month}` : null, reloadKey);
  const candidates = month ? preview.data ?? [] : [];
  const [copyOpen, setCopyOpen] = useState(false);


  async function copyFixed() {
    if (!month) return;
    setBusy(true);
    try {
      const created = await apiFetch<Expense[]>("/api/expenses/copy-fixed", { method: "POST", body: { month } });
      notify("success", created.length === 1 ? "Se cargó 1 gasto fijo." : `Se cargaron ${created.length} gastos fijos.`);
      setCopyOpen(false);
      refresh();
    } catch (error) {
      notify("error", error instanceof ApiError ? error.message : "No se pudieron copiar los gastos fijos.");
    } finally {
      setBusy(false);
    }
  }

  if (list.status === "error") return <ErrorState message="No pudimos cargar los gastos." onRetry={list.retry} />;
  if (!list.data) return <Skeleton rows={5} />;

  const prevMonthName = month ? monthLabel(`${previousMonth(month)}-01`).split(" ")[0] : "";
  const data = list.data;
  const sum = data.summary;

  return (
    <div className={styles.tab} data-loading={list.status === "loading" ? "" : undefined}>
      <StatCards
        label="Gastos del período"
        items={[
          { label: search.q ? "Total de la búsqueda" : "Total del período", value: sum.total, icon: "caja", hint: `${sum.count} ${sum.count === 1 ? "gasto" : "gastos"}` },
          { label: "Fijos", value: sum.fixed, hint: "Alquiler, luz, servicios" },
          { label: "Variables", value: sum.variable, hint: "Insumos y compras" },
          { label: "Pagado en efectivo", value: sum.cash, icon: "efectivo", hint: "Salió de Caja" },
          { label: "Por transferencia", value: sum.transfer, icon: "banco", hint: "Salió de Cuenta" },
        ]}
      />
      <Toolbar>
        <SearchField
          label="Buscar gasto"
          placeholder="Concepto o categoría"
          value={search.q}
          onSearch={(q) => void navigate({ to: "/caja/gastos", search: (prev) => ({ ...prev, q, page: undefined }) })}
        />
        {month && candidates.length > 0 && (
          <Button variant="secondary" icon="crear" onClick={() => setCopyOpen(true)}>
            Repetir gastos fijos de {prevMonthName} ({candidates.length})
          </Button>
        )}
      </Toolbar>

      <section className={tableStyles.section} aria-label="Listado de gastos">
        {data.total === 0 ? (search.q ? (
          <EmptyState icon="buscar" title={`Ningún gasto del período coincide con “${search.q}”.`}>
            <Button variant="secondary" onClick={() => void navigate({ to: "/caja/gastos", search: (prev) => ({ ...prev, q: undefined, page: undefined }) })}>Limpiar búsqueda</Button>
          </EmptyState>
        ) : (
          <EmptyState title="No hay gastos registrados en este período." />
        )) : (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Gastos del período</caption>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Categoría</th><th scope="col">Tipo</th><th scope="col">Pagado con</th><th scope="col">Rubro</th><th scope="col">Empleada</th><th scope="col" className={tableStyles.num}>Monto</th><th scope="col"><span className={tableStyles.caption}>Acciones</span></th></tr></thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id} className={e.active ? undefined : tableStyles.deleted}>
                      <td data-label="Fecha">{formatDay(e.date)}</td>
                      <td data-label="Concepto" className={tableStyles.lead}><strong>{e.concept}</strong>{!e.active && <> <Badge outline>Eliminado</Badge></>}</td>
                      <td data-label="Categoría">{e.category}</td>
                      <td data-label="Tipo"><Badge tone={e.kind === "fixed" ? "brand" : "neutral"}>{EXPENSE_KIND_LABELS[e.kind]}</Badge></td>
                      <td data-label="Pagado con">{PAYMENT_METHOD_LABELS[e.paymentMethod]}</td>
                      <td data-label="Rubro">{e.serviceCategory ? rubroLabel(e.serviceCategory) : <span className={tableStyles.muted}>—</span>}</td>
                      <td data-label="Empleada">{e.employeeName ?? <span className={tableStyles.muted}>—</span>}</td>
                      <td data-label="Monto" className={tableStyles.num}>{formatMoney(e.amount)}</td>
                      <td data-label="Acciones" className={tableStyles.actionsCell}>
                        {e.active && (
                          <div className={tableStyles.rowActions}>
                            <Button variant="secondary" size="sm" icon="editar" onClick={() => setEditing(e)}>Editar</Button>
                            <Button variant="dangerOutline" size="sm" icon="eliminar" onClick={() => setDeleting(e)}>Eliminar</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              pageCount={data.totalPages}
              total={data.total}
              noun={data.total === 1 ? "gasto" : "gastos"}
              onChange={(page) => void navigate({ to: "/caja/gastos", search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }) })}
              label="Paginación de gastos"
            />
          </>
        )}
      </section>

      {editing && (
        <ExpenseForm
          initial={editing}
          onClose={(saved) => {
            setEditing(null);
            if (saved) { notify("success", "Gasto actualizado."); refresh(); }
          }}
        />
      )}

      {/* Confirmación ANTES de escribir: baja lógica (deja de contar en caja). */}
      {deleting && (
        <ConfirmDialog
          title="Eliminar gasto"
          tone="danger"
          message={`¿Eliminar “${deleting.concept}” de ${formatMoney(deleting.amount)}? Deja de contar en la caja pero queda registrado.`}
          confirmLabel="Eliminar"
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await apiFetch(`/api/expenses/${deleting.id}`, { method: "DELETE" });
              notify("success", "Gasto eliminado de la caja.");
              setDeleting(null);
              refresh();
            } catch (error) {
              notify("error", error instanceof ApiError ? error.message : "No se pudo eliminar el gasto.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {copyOpen && (
        <ConfirmDialog
          title={`Repetir gastos fijos de ${prevMonthName}`}
          message={`Se van a cargar en ${period.label} con el mismo monto y día. Después podés editar los que cambiaron.`}
          lines={candidates.map((c) => [c.concept, `${formatMoney(c.amount)} · ${formatDay(c.date)} · ${PAYMENT_METHOD_LABELS[c.paymentMethod]}`])}
          confirmLabel={`Cargar ${candidates.length}`}
          busy={busy}
          onCancel={() => setCopyOpen(false)}
          onConfirm={() => void copyFixed()}
        />
      )}
    </div>
  );
}
