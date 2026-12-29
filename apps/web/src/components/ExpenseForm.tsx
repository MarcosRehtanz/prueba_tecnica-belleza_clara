import { useId, useState, type JSX } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ACCOUNT_LABELS,
  EXPENSE_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
  createExpenseSchema,
  type CreateExpenseInput,
  type Employee,
  type Expense,
  type ExpenseCategory,
  type ExpenseInput,
} from "@belleza-clara/shared";
import { useCatalog } from "../hooks/useCatalog.js";
import { ApiError, apiFetch } from "../api/client.js";
import { formatDay, todayKey } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { Field, RequiredNote } from "./Field.js";
import { Modal } from "./Modal.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { MoneyInput } from "./MoneyInput.js";
import { ChoiceGroup } from "./ChoiceGroup.js";
import { PaymentMethodField } from "./PaymentMethodField.js";
import { useToast } from "./Toast.js";
import { Button } from "./ui/Button.js";
import { Actions } from "./ui/Layout.js";
import formStyles from "./ui/Form.module.css";

/** Etiqueta del rubro de un gasto (`undefined`/`null` = sin rubro). */
export const rubroLabel = (rubro: Expense["serviceCategory"] | null) => (rubro ? SERVICE_CATEGORY_LABELS[rubro] : "Sin rubro");

/** Alta / edición de gasto (modal) con confirmación antes de guardar (regla 3). */
export function ExpenseForm({ initial, onClose }: { initial?: Expense; onClose: (saved: Expense | null) => void }): JSX.Element {
  const { notify } = useToast();
  // Hoy en la zona del estudio (antes era UTC: después de las 21 h proponía mañana).
  const today = todayKey();
  const categoryListId = useId();
  // Categorías existentes como sugerencias (se puede escribir una nueva: la API la crea).
  const categories = useCatalog<ExpenseCategory>("/api/expense-categories");
  const employees = useCatalog<Employee>("/api/employees/options");
  // Empleadas elegibles: las activas, más la ya asignada aunque se haya dado de baja
  // (no viene en las opciones: se arma con el nombre que trae el gasto).
  const keepInactive = initial?.employeeId && !employees.items.some((e) => e.id === initial.employeeId)
    ? [{ id: initial.employeeId, name: initial.employeeName ?? "Empleada", active: false }]
    : [];
  const employeeOptions = [...employees.items, ...keepInactive];

  const form = useForm<CreateExpenseInput, unknown, ExpenseInput>({
    resolver: zodResolver(createExpenseSchema),
    defaultValues: initial
      ? {
          concept: initial.concept, category: initial.category, serviceCategory: initial.serviceCategory ?? "",
          employeeId: initial.employeeId ?? "", amount: initial.amount, date: initial.date, kind: initial.kind, paymentMethod: initial.paymentMethod,
        }
      : { concept: "", category: "Insumos", serviceCategory: "", employeeId: "", amount: Number.NaN, date: today, kind: "variable", paymentMethod: "cash" },
  });

  // Regla de interacción 3: el formulario NO escribe; abre la confirmación.
  const [pending, setPending] = useState<ExpenseInput | null>(null);
  const [saving, setSaving] = useState(false);

  async function persist(input: ExpenseInput) {
    setSaving(true);
    try {
      const saved = initial
        ? await apiFetch<Expense>(`/api/expenses/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Expense>("/api/expenses", { method: "POST", body: input });
      onClose(saved);
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateExpenseInput, { message: issue.message });
        notify("error", error.message);
      } else notify("error", "No se pudo guardar el gasto.");
    } finally {
      setSaving(false);
    }
  }

  const employeeName = (id?: string) => employeeOptions.find((e) => e.id === id)?.name ?? "—";

  return (
    <Modal title={initial ? "Editar gasto" : "Registrar gasto"} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(setPending)} noValidate>
        <RequiredNote />
        <Field label="Concepto" required error={form.formState.errors.concept?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("concept")} />}
        </Field>
        <Field label="Categoría" required error={form.formState.errors.category?.message}>
          {({ id, describedBy, invalid }) => (
            <>
              <input id={id} list={categoryListId} autoComplete="off" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("category")} />
              <datalist id={categoryListId}>
                {categories.items.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </>
          )}
        </Field>
        <p className={formStyles.hint}>Elegí una existente o escribí una nueva. Mayúsculas y espacios no cuentan: “insumos” y “Insumos” son la misma.</p>
        <Controller control={form.control} name="kind" render={({ field }) => (
          <ChoiceGroup
            legend="Tipo de gasto"
            value={field.value ?? "variable"}
            onChange={field.onChange}
            options={[
              { value: "variable", label: EXPENSE_KIND_LABELS.variable, hint: "Insumos, compras" },
              { value: "fixed", label: EXPENSE_KIND_LABELS.fixed, hint: "Se repite cada mes: alquiler, luz" },
            ]}
          />
        )} />
        <Controller control={form.control} name="paymentMethod" render={({ field }) => (
          <PaymentMethodField legend="¿Con qué se pagó?" direction="out" value={field.value ?? "cash"} onChange={field.onChange} error={form.formState.errors.paymentMethod?.message} />
        )} />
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
        <Field label="Rubro (opcional)" error={form.formState.errors.serviceCategory?.message}>
          {({ id, describedBy, invalid }) => (
            <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("serviceCategory")}>
              <option value="">Sin rubro</option>
              {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{SERVICE_CATEGORY_LABELS[c]}</option>)}
            </select>
          )}
        </Field>
        <Field label="Empleada (opcional)" error={form.formState.errors.employeeId?.message}>
          {({ id, describedBy, invalid }) => (
            <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("employeeId")}>
              <option value="">Sin empleada</option>
              {employeeOptions.map((e) => <option key={e.id} value={e.id}>{e.name}{e.active ? "" : " (inactiva)"}</option>)}
            </select>
          )}
        </Field>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">Guardar</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title={initial ? "Confirmar cambios del gasto" : "Confirmar nuevo gasto"}
          lines={[
            ["Concepto", pending.concept],
            ["Categoría", pending.category],
            ["Tipo", EXPENSE_KIND_LABELS[pending.kind]],
            ["Pagado con", `${PAYMENT_METHOD_LABELS[pending.paymentMethod]} (sale de ${ACCOUNT_LABELS[pending.paymentMethod]})`],
            ["Monto", formatMoney(pending.amount)],
            ["Fecha", formatDay(pending.date)],
            ["Rubro", rubroLabel(pending.serviceCategory)],
            ["Empleada", pending.employeeId ? employeeName(pending.employeeId) : "—"],
          ]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
