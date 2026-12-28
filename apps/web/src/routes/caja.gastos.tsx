import { useMemo, useState, type JSX } from "react";
import {
  EXPENSE_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
  fixedExpensesToCopy,
  previousMonth,
  type Expense,
} from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCaja } from "../hooks/useCaja.js";
import { useFetch } from "../hooks/useFetch.js";
import { ExpenseForm, rubroLabel } from "../components/ExpenseForm.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { Badge } from "../components/ui/Badge.js";
import { Hint, StatCards, Toolbar } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import { formatDay, monthLabel } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { monthOf, rangeQuery } from "../utils/period.js";
import styles from "./Caja.module.css";

const PAGE_SIZE = 10;

/** Pestaña Gastos: los del período, con edición, baja lógica y "repetir fijos del mes anterior". */
export function CajaGastosPage(): JSX.Element {
  const { period, reloadKey, refresh } = useCaja();
  const { notify } = useToast();
  const list = useFetch<Expense[]>(`/api/expenses?${rangeQuery(period)}`, reloadKey);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  // Repetir fijos: solo en vista Mes. La vista previa usa la MISMA regla que la API.
  const month = period.periodo === "mes" ? monthOf(period.from) : null;
  const around = useFetch<Expense[]>(month ? `/api/expenses?desde=${previousMonth(month)}-01&hasta=${period.to}` : null, reloadKey);
  const candidates = useMemo(() => (month && around.data ? fixedExpensesToCopy(around.data, month) : []), [month, around.data]);
  const [copyOpen, setCopyOpen] = useState(false);

  const expenses = list.data ?? [];
  const totalPages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = expenses.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const active = expenses.filter((e) => e.active);
  const total = (kind?: Expense["kind"]) => active.filter((e) => !kind || e.kind === kind).reduce((t, e) => t + e.amount, 0);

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

  return (
    <div className={styles.tab} data-loading={list.status === "loading" ? "" : undefined}>
      <StatCards
        label="Gastos del período"
        items={[
          { label: "Total del período", value: total(), icon: "caja", hint: `${active.length} ${active.length === 1 ? "gasto" : "gastos"}` },
          { label: "Fijos", value: total("fixed"), hint: "Alquiler, luz, servicios" },
          { label: "Variables", value: total("variable"), hint: "Insumos y compras" },
          { label: "Pagado en efectivo", value: active.filter((e) => e.paymentMethod === "cash").reduce((t, e) => t + e.amount, 0), icon: "efectivo", hint: "Salió de Caja" },
          { label: "Por transferencia", value: active.filter((e) => e.paymentMethod === "transfer").reduce((t, e) => t + e.amount, 0), icon: "banco", hint: "Salió de Cuenta" },
        ]}
      />
      <Toolbar>
        {month && candidates.length > 0 && (
          <Button variant="secondary" icon="crear" onClick={() => setCopyOpen(true)}>
            Repetir gastos fijos de {prevMonthName} ({candidates.length})
          </Button>
        )}
      </Toolbar>
      {month && around.data && candidates.length === 0 && around.data.some((e) => e.kind === "fixed" && e.date.startsWith(previousMonth(month))) && (
        <Hint>Los gastos fijos de {prevMonthName} ya están cargados en este mes.</Hint>
      )}

      <section className={tableStyles.section} aria-label="Listado de gastos">
        {expenses.length === 0 ? (
          <EmptyState title="No hay gastos registrados en este período." />
        ) : (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Gastos del período</caption>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Categoría</th><th scope="col">Tipo</th><th scope="col">Pagado con</th><th scope="col">Rubro</th><th scope="col">Empleada</th><th scope="col" className={tableStyles.num}>Monto</th><th scope="col"><span className={tableStyles.caption}>Acciones</span></th></tr></thead>
                <tbody>
                  {pageItems.map((e) => (
                    <tr key={e.id} className={e.active ? undefined : tableStyles.deleted}>
                      <td data-label="Fecha">{formatDay(e.date)}</td>
                      <td data-label="Concepto"><strong>{e.concept}</strong>{!e.active && <> <Badge outline>Eliminado</Badge></>}</td>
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
            <Pagination page={safePage} pageCount={totalPages} onChange={setPage} label="Paginación de gastos" />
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
          lines={candidates.map(({ source, date }) => [source.concept, `${formatMoney(source.amount)} · ${formatDay(date)} · ${PAYMENT_METHOD_LABELS[source.paymentMethod]}`])}
          confirmLabel={`Cargar ${candidates.length}`}
          busy={busy}
          onCancel={() => setCopyOpen(false)}
          onConfirm={() => void copyFixed()}
        />
      )}
    </div>
  );
}
