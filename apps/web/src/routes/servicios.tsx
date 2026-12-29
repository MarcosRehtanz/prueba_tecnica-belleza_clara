import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PAGE_SIZES, createServiceSchema, SERVICE_CATEGORY_LABELS, type CashSummary, type CreateServiceInput, type Paged, type Service } from "@belleza-clara/shared";
import { getRouteApi } from "@tanstack/react-router";
import { SearchField } from "../components/ui/SearchField.js";
import { useFetch } from "../hooks/useFetch.js";
import { InlineBar } from "../components/charts/Charts.js";
import { rangeQuery, resolvePeriod } from "../utils/period.js";
import { ApiError, apiFetch } from "../api/client.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { formatMoney } from "../utils/money.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { ActiveBadge, Badge } from "../components/ui/Badge.js";
import { Actions, PageHeader, StatCards, Toolbar, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";

type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; service: Service };
const routeApi = getRouteApi("/servicios");

/** Servicios paginados en el servidor: búsqueda y página en la URL [4]. */
export function ServiciosPage() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [reload, setReload] = useState(0);
  const query = new URLSearchParams({ limit: String(PAGE_SIZES.services), ...(search.q ? { q: search.q } : {}), ...(search.page ? { page: String(search.page) } : {}) });
  const list = useFetch<Paged<Service>>(`/api/services?${query.toString()}`, reload);
  // activos (pocos, sin paginar): para las tarjetas de resumen
  const options = useFetch<Service[]>("/api/services/options", reload);
  const data = list.data;
  // ventas del mes en curso por servicio (mismo cálculo que Caja)
  const month = useMemo(() => resolvePeriod({}), []);
  const monthName = month.label.split(" ")[0];
  const summary = useFetch<CashSummary>(`/api/cash/summary?${rangeQuery(month)}`);
  const sold = new Map((summary.data?.byService ?? []).map((x) => [x.serviceId, x]));
  const maxSold = Math.max(0, ...(summary.data?.byService ?? []).map((x) => x.income));
  const active = options.data ?? [];
  const top = summary.data?.byService[0];

  return (
    <div className={layoutStyles.page}>
      <PageHeader title="Servicios" manual="catalogo" actions={<Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Nuevo servicio</Button>} />

      {options.data && active.length > 0 && (
        <StatCards
          label="Resumen de servicios"
          items={[
            { label: "Servicios activos", value: active.length, format: "count", icon: "servicios", hint: `en ${new Set(active.map((x) => x.category)).size} rubros` },
            { label: "Precio promedio", value: active.length ? active.reduce((t, x) => t + x.price, 0) / active.length : 0, hint: "de los activos" },
            { label: `Vendido en ${monthName}`, value: summary.data?.income ?? 0, icon: "caja", hint: summary.data ? `${summary.data.completedCount} citas cobradas` : undefined },
            { label: "El más vendido", value: top?.income ?? 0, icon: "completar", hint: top ? top.serviceName : "Sin ventas este mes" },
          ]}
        />
      )}

      <Toolbar>
        <SearchField label="Buscar servicio" placeholder="Nombre del servicio" value={search.q} onSearch={(q) => void navigate({ search: { q, page: undefined } })} />
      </Toolbar>

      <section className={tableStyles.section} aria-label="Listado de servicios" data-loading={list.status === "loading" ? "" : undefined}>
        {list.status === "error" && <ErrorState message="No pudimos cargar los servicios." onRetry={list.retry} />}
        {list.status !== "error" && !data && <Skeleton rows={5} />}
        {data && data.total === 0 && (search.q ? (
          <EmptyState icon="buscar" title={`Ningún servicio coincide con “${search.q}”.`}>
            <Button variant="secondary" onClick={() => void navigate({ search: {} })}>Limpiar búsqueda</Button>
          </EmptyState>
        ) : (
          <EmptyState title="Todavía no hay servicios cargados.">
            <Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Crear el primer servicio</Button>
          </EmptyState>
        ))}
        {data && data.total > 0 && (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Servicios del estudio</caption>
                <thead>
                  <tr>
                    <th scope="col">Servicio</th>
                    <th scope="col">Categoría</th>
                    <th scope="col" className={tableStyles.num}>Precio</th>
                    <th scope="col" className={tableStyles.num}>Citas en {monthName}</th>
                    <th scope="col" className={tableStyles.num}>Vendido en {monthName}</th>
                    <th scope="col">Estado</th>
                    <th scope="col"><span className={tableStyles.caption}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((s) => (
                    <tr key={s.id} className={s.active ? undefined : tableStyles.deleted}>
                      <td data-label="Servicio"><strong>{s.name}</strong></td>
                      <td data-label="Categoría"><Badge>{SERVICE_CATEGORY_LABELS[s.category]}</Badge></td>
                      <td data-label="Precio" className={tableStyles.num}>{formatMoney(s.price)}</td>
                      <td data-label={`Citas en ${monthName}`} className={tableStyles.num}>{sold.get(s.id)?.completedCount ?? 0}</td>
                      <td data-label={`Vendido en ${monthName}`} className={tableStyles.num}>
                        <InlineBar value={sold.get(s.id)?.income ?? 0} max={maxSold}>{formatMoney(sold.get(s.id)?.income ?? 0)}</InlineBar>
                      </td>
                      <td data-label="Estado"><ActiveBadge active={s.active} /></td>
                      <td data-label="Acciones" className={tableStyles.actionsCell}>
                        <Button variant="secondary" size="sm" icon="editar" onClick={() => setEditing({ mode: "edit", service: s })}>Editar</Button>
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
              noun={data.total === 1 ? "servicio" : "servicios"}
              onChange={(page) => void navigate({ search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }) })}
              label="Paginación de servicios"
            />
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <ServiceForm
          initial={editing.mode === "edit" ? editing.service : undefined}
          onClose={(saved) => {
            if (saved) setReload((k) => k + 1);
            setEditing({ mode: "closed" });
          }}
        />
      )}
    </div>
  );
}

function ServiceForm({ initial, onClose }: { initial?: Service; onClose: (saved: Service | null) => void }) {
  const { notify } = useToast();
  const form = useForm<CreateServiceInput>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: initial
      ? { name: initial.name, price: initial.price, category: initial.category, active: initial.active }
      : { name: "", price: Number.NaN, category: "UNAS", active: true },
  });

  // Regla de interacción 3: el formulario NO escribe; abre la confirmación.
  const [pending, setPending] = useState<CreateServiceInput | null>(null);
  const [saving, setSaving] = useState(false);
  function onSubmit(input: CreateServiceInput) {
    setPending(input);
  }

  async function persist(input: CreateServiceInput) {
    setSaving(true);
    try {
      const saved = initial
        ? await apiFetch<Service>(`/api/services/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Service>("/api/services", { method: "POST", body: input });
      notify("success", initial ? "Servicio actualizado." : "Servicio agregado.");
      onClose(saved);
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateServiceInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar el servicio.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? "Editar servicio" : "Nuevo servicio"} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <RequiredNote />
        <Field label="Nombre" required error={form.formState.errors.name?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />
          )}
        </Field>
        <Field label="Precio" required error={form.formState.errors.price?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller
              control={form.control}
              name="price"
              render={({ field }) => (
                <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
              )}
            />
          )}
        </Field>
        <Field label="Categoría" required error={form.formState.errors.category?.message}>
          {({ id, describedBy, invalid }) => (
            <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("category")}>
              {Object.entries(SERVICE_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          )}
        </Field>
        <label className={formStyles.checkRow}>
          <input type="checkbox" {...form.register("active")} /> Servicio activo
        </label>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">{initial ? "Guardar cambios" : "Agregar"}</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title={initial ? "Confirmar cambios del servicio" : "Confirmar nuevo servicio"}
          lines={[["Nombre", pending.name], ["Categoría", SERVICE_CATEGORY_LABELS[pending.category]], ["Precio", formatMoney(pending.price)], ["Estado", pending.active ? "Activo" : "Inactivo"]]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
