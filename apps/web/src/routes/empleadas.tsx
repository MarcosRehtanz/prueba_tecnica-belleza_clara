import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PAGE_SIZES, createEmployeeSchema, type CashSummary, type CreateEmployeeInput, type Employee, type Paged } from "@belleza-clara/shared";
import { getRouteApi } from "@tanstack/react-router";
import { Pagination } from "../components/ui/Pagination.js";
import { useFetch } from "../hooks/useFetch.js";
import { Avatar } from "../components/ui/Avatar.js";
import { formatMoney } from "../utils/money.js";
import { rangeQuery, resolvePeriod } from "../utils/period.js";
import styles from "./Empleadas.module.css";
import { ApiError, apiFetch } from "../api/client.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { ActiveBadge } from "../components/ui/Badge.js";
import { Actions, PageHeader, StatCards, layoutStyles } from "../components/ui/Layout.js";
import formStyles from "../components/ui/Form.module.css";

type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; employee: Employee };

const routeApi = getRouteApi("/empleadas");

/** Equipo paginado en el servidor (página en la URL [4]); activas primero. */
export function EmpleadasPage() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [reload, setReload] = useState(0);
  const list = useFetch<Paged<Employee>>(`/api/employees?limit=${PAGE_SIZES.employees}${search.page ? `&page=${search.page}` : ""}`, reload);
  // activas (pocas, sin paginar): para el resumen del equipo
  const options = useFetch<Employee[]>("/api/employees/options", reload);
  const data = list.data;
  // lo que hizo cada una este mes (mismo cálculo que Caja)
  const month = useMemo(() => resolvePeriod({}), []);
  const summary = useFetch<CashSummary>(`/api/cash/summary?${rangeQuery(month)}`, reload);
  const byEmployee = new Map((summary.data?.byEmployee ?? []).map((e) => [e.employeeId, e]));
  const active = options.data ?? [];
  const avgPct = active.length ? Math.round(active.reduce((t, e) => t + e.commissionPct, 0) / active.length) : 0;

  return (
    <div className={layoutStyles.page}>
      <PageHeader title="Empleadas" manual="catalogo" actions={<Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Nueva empleada</Button>} />

      {data && options.data && data.total > 0 && (
        <StatCards
          label="Resumen del equipo"
          items={[
            { label: "Activas", value: active.length, format: "count", icon: "empleadas", hint: data.total > active.length ? `${data.total - active.length} dadas de baja` : "Todo el equipo" },
            { label: "Comisión promedio", value: avgPct, format: "percent", hint: "sobre lo cobrado" },
            { label: `Facturado en ${month.label.split(" ")[0]}`, value: summary.data?.income ?? 0, icon: "caja", hint: summary.data ? `${summary.data.completedCount} citas cobradas` : undefined },
            { label: `Comisiones de ${month.label.split(" ")[0]}`, value: summary.data?.commissions ?? 0, icon: "completar" },
          ]}
        />
      )}

      <section className={styles.section} aria-label="Equipo" data-loading={list.status === "loading" ? "" : undefined}>
        {list.status === "error" && <ErrorState message="No pudimos cargar las empleadas." onRetry={list.retry} />}
        {list.status !== "error" && !data && <Skeleton rows={5} />}
        {data && data.total === 0 && (
          <EmptyState title="Todavía no hay empleadas cargadas.">
            <Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Crear la primera empleada</Button>
          </EmptyState>
        )}
        {data && data.total > 0 && (
          <>
          <ul className={styles.grid}>
            {data.items.map((e) => {
              const stats = byEmployee.get(e.id);
              return (
                <li key={e.id} className={`${styles.card} ${e.active ? "" : styles.inactive}`}>
                  <div className={styles.head}>
                    <Avatar name={e.name} size="lg" muted={!e.active} />
                    <div className={styles.titles}>
                      <h2 className={styles.name}>{e.name}</h2>
                      <span className={styles.specialty}>{e.specialty ?? "Sin especialidad"}</span>
                    </div>
                    <ActiveBadge active={e.active} feminine />
                  </div>
                  <dl className={styles.facts}>
                    <div><dt>Comisión</dt><dd>{e.commissionPct} %</dd></div>
                    <div><dt>Citas del mes</dt><dd>{stats?.completedCount ?? 0}</dd></div>
                    <div><dt>Facturó en el mes</dt><dd>{formatMoney(stats?.income ?? 0)}</dd></div>
                  </dl>
                  <div className={styles.foot}>
                    <span className={styles.earned}>{stats ? <>Comisión del mes <strong>{formatMoney(stats.commission)}</strong></> : "Sin citas cobradas este mes"}</span>
                    <Button variant="secondary" size="sm" icon="editar" onClick={() => setEditing({ mode: "edit", employee: e })}>
                      Editar<span className={layoutStyles.srOnly}> a {e.name}</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            page={data.page}
            pageCount={data.totalPages}
            total={data.total}
            noun={data.total === 1 ? "empleada" : "empleadas"}
            onChange={(page) => void navigate({ search: { page: page > 1 ? page : undefined } })}
            label="Paginación de empleadas"
          />
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <EmployeeForm
          initial={editing.mode === "edit" ? editing.employee : undefined}
          onClose={(saved) => {
            if (saved) setReload((k) => k + 1);
            setEditing({ mode: "closed" });
          }}
        />
      )}
    </div>
  );
}

function EmployeeForm({ initial, onClose }: { initial?: Employee; onClose: (saved: Employee | null) => void }) {
  const { notify } = useToast();
  const form = useForm<CreateEmployeeInput>({
    resolver: zodResolver(createEmployeeSchema),
    defaultValues: initial
      ? { name: initial.name, specialty: initial.specialty ?? "", commissionPct: initial.commissionPct, active: initial.active }
      : { name: "", specialty: "", commissionPct: Number.NaN, active: true },
  });

  // Regla de interacción 3: el formulario NO escribe; abre la confirmación.
  const [pending, setPending] = useState<CreateEmployeeInput | null>(null);
  const [saving, setSaving] = useState(false);
  function onSubmit(input: CreateEmployeeInput) {
    setPending(input);
  }

  async function persist(input: CreateEmployeeInput) {
    setSaving(true);
    try {
      const saved = initial
        ? await apiFetch<Employee>(`/api/employees/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Employee>("/api/employees", { method: "POST", body: input });
      notify("success", initial ? "Empleada actualizada." : "Empleada agregada.");
      onClose(saved);
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateEmployeeInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar la empleada.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? "Editar empleada" : "Nueva empleada"} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <RequiredNote />
        <Field label="Nombre" required error={form.formState.errors.name?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />
          )}
        </Field>
        <Field label="Especialidad (opcional)" error={form.formState.errors.specialty?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("specialty")} />
          )}
        </Field>
        <Field label="Comisión (%)" required error={form.formState.errors.commissionPct?.message}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              {...form.register("commissionPct", { valueAsNumber: true })}
            />
          )}
        </Field>
        <p className={formStyles.hint}>Parte de lo cobrado en cada cita que le corresponde. Cambiarla no modifica las citas ya completadas.</p>
        <label className={formStyles.checkRow}>
          <input type="checkbox" {...form.register("active")} /> Empleada activa
        </label>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">{initial ? "Guardar cambios" : "Agregar"}</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title={initial ? "Confirmar cambios de la empleada" : "Confirmar nueva empleada"}
          lines={[["Nombre", pending.name], ["Especialidad", pending.specialty || "—"], ["Comisión", `${pending.commissionPct ?? 0} %`], ["Estado", pending.active ? "Activa" : "Inactiva"]]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
