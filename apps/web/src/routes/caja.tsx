import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createExpenseSchema, type CreateExpenseInput, type Expense } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { formatMoney } from "../utils/money.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import { Controller } from "react-hook-form";
import styles from "./Servicios.module.css";

interface CashSummary { income: number; expenses: number; balance: number }
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; expense: Expense };
type Deleting = Expense | null;

const PAGE_SIZE = 8;

export function CajaPage() {
  const { notify } = useToast();
  const [summary, setSummary] = useState<CashSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [deleting, setDeleting] = useState<Deleting>(null);
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = expenses.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    const c = new AbortController();
    setStatus("loading");
    Promise.all([
      apiFetch<CashSummary>("/api/cash/summary", { signal: c.signal }),
      apiFetch<Expense[]>("/api/expenses", { signal: c.signal }),
    ])
      .then(([s, e]) => { setSummary(s); setExpenses(e); setStatus("ok"); })
      .catch((err) => { if ((err as Error).name !== "AbortError") setStatus("error"); });
    return () => c.abort();
  }, [reload]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Caja</h1>
        <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}><Icon name="crear" /> Registrar gasto</button>
      </div>

      {status === "loading" && <Skeleton rows={4} />}
      {status === "error" && <ErrorState message="No pudimos cargar la caja." onRetry={() => setReload((k) => k + 1)} />}
      {status === "ok" && summary && (
        <>
          <section aria-label="Resumen de caja" style={{ display: "flex", gap: 16, marginBottom: 8, flexWrap: "wrap", flexShrink: 0 }}>
            <div><strong>Ingresos (completadas, por fecha de cita):</strong> {formatMoney(summary.income)}</div>
            <div><strong>Gastos:</strong> {formatMoney(summary.expenses)}</div>
            <div><strong>Balance neto:</strong> {formatMoney(summary.balance)}</div>
          </section>

          <section className={styles.tableSection} aria-label="Listado de gastos">
            {expenses.length === 0 ? <EmptyState title="Todavía no hay gastos registrados.">
                  <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>Registrar el primer gasto</button>
                </EmptyState> : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <caption className={styles.srOnly}>Gastos</caption>
                    <thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Categoría</th><th scope="col" className={styles.num}>Monto</th><th scope="col"><span className={styles.srOnly}>Acciones</span></th></tr></thead>
                    <tbody>
                      {pageItems.map((e) => (
                        <tr key={e.id} style={e.active === false ? { opacity: 0.45 } : undefined}>
                          <td>{e.date}</td>
                          <td>{e.concept}{e.active === false ? " · eliminado" : ""}</td>
                          <td>{e.category}</td>
                          <td className={styles.num}>{formatMoney(e.amount)}</td>
                          <td>
                            {e.active !== false && (
                              <div className={styles.rowActions ?? ""} style={{ display: "flex", gap: 8 }}>
                                <button type="button" className={styles.edit} onClick={() => setEditing({ mode: "edit", expense: e })}>Editar</button>
                                <button type="button" className={styles.edit} onClick={() => setDeleting(e)}>Eliminar</button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <nav className={styles.pagination} aria-label="Paginación de gastos">
                  <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>Anterior</button>
                  <span className={styles.pageInfo}>Página {safePage} de {totalPages}</span>
                  <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Siguiente</button>
                </nav>
              </>
            )}
          </section>
        </>
      )}

      {editing.mode !== "closed" && (
        <ExpenseForm
          initial={editing.mode === "edit" ? editing.expense : undefined}
          onClose={(saved) => {
            setEditing({ mode: "closed" });
            if (saved) { notify("success", editing.mode === "edit" ? "Gasto actualizado." : "Gasto registrado."); setReload((k) => k + 1); }
          }}
        />
      )}

      {/* Confirmación ANTES de escribir: baja lógica (deja de contar en caja) */}
      {deleting && (
        <Modal title="Eliminar gasto" onClose={() => setDeleting(null)}>
          <p>¿Eliminar “{deleting.concept}” de {formatMoney(deleting.amount)}? Deja de contar en la caja pero queda registrado.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.cancelBtn} onClick={() => setDeleting(null)}>Volver</button>
            <button
              type="button"
              className={styles.submit}
              onClick={async () => {
                try {
                  await apiFetch(`/api/expenses/${deleting.id}`, { method: "DELETE" });
                  notify("success", "Gasto eliminado de la caja.");
                  setDeleting(null);
                  setReload((k) => k + 1);
                } catch (error) {
                  notify("error", error instanceof ApiError ? error.message : "No se pudo eliminar el gasto.");
                }
              }}
            >
              Confirmar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ExpenseForm({ initial, onClose }: { initial?: Expense; onClose: (saved: Expense | null) => void }) {
  const { notify } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<CreateExpenseInput>({
    resolver: zodResolver(createExpenseSchema),
    defaultValues: initial
      ? { concept: initial.concept, category: initial.category, amount: initial.amount, date: initial.date }
      : { concept: "", category: "Insumos", amount: 0, date: today },
  });

  async function onSubmit(input: CreateExpenseInput) {
    try {
      const saved = initial
        ? await apiFetch<Expense>(`/api/expenses/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Expense>("/api/expenses", { method: "POST", body: input });
      onClose(saved);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateExpenseInput, { message: issue.message });
        notify("error", error.message);
      } else notify("error", "No se pudo guardar el gasto.");
    }
  }

  return (
    <Modal title={initial ? "Editar gasto" : "Registrar gasto"} onClose={() => onClose(null)}>
      <form className={styles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <RequiredNote />
        <Field label="Concepto" required error={form.formState.errors.concept?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("concept")} />}
        </Field>
        <Field label="Categoría" required error={form.formState.errors.category?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("category")} />}
        </Field>
        <Field label="Monto" required error={form.formState.errors.amount?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller control={form.control} name="amount" render={({ field }) => (
              <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
            )} />
          )}
        </Field>
        <Field label="Fecha" required error={form.formState.errors.date?.message}>
          {({ id, describedBy, invalid }) => <input id={id} type="date" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("date")} />}
        </Field>
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
