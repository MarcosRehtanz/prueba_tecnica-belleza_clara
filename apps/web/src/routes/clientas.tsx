import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PAGE_SIZES, createClientSchema, type ClientWithStats, type ClientsSummary, type CreateClientInput, type Paged } from "@belleza-clara/shared";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useFetch } from "../hooks/useFetch.js";
import { SearchField } from "../components/ui/SearchField.js";
import { ApiError, apiFetch } from "../api/client.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { formatMoney } from "../utils/money.js";
import { formatDay, relativeDay } from "../utils/calendar.js";
import { InlineBar } from "../components/charts/Charts.js";
import { PersonCell } from "../components/ui/Avatar.js";
import { Badge } from "../components/ui/Badge.js";
import { Button } from "../components/ui/Button.js";
import { Actions, PageHeader, StatCards, Toolbar, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";

type ClientRow = ClientWithStats;
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; client: ClientRow };

const routeApi = getRouteApi("/clientas");

/** Clientas paginadas en el servidor: búsqueda y página en la URL [4]. */
export function ClientasPage() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [reload, setReload] = useState(0);
  const query = new URLSearchParams({ limit: String(PAGE_SIZES.clients), ...(search.q ? { q: search.q } : {}), ...(search.page ? { page: String(search.page) } : {}) });
  const list = useFetch<Paged<ClientRow>>(`/api/clients?${query.toString()}`, reload);
  // resumen de TODA la cartera (lo calcula la API, no depende de la página)
  const summary = useFetch<ClientsSummary>("/api/clients/summary", reload);
  const data = list.data;
  const s = summary.data;
  const maxBilled = Math.max(0, ...(data?.items ?? []).map((c) => c.totalCompleted));

  return (
    <div className={layoutStyles.page}>
      <PageHeader title="Clientas" manual="clientas" actions={<Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Nueva clienta</Button>} />

      {s && s.total > 0 && (
        <StatCards
          label="Resumen de clientas"
          items={[
            { label: "Clientas", value: s.total, format: "count", icon: "clientas", hint: `${s.withVisits} con citas` },
            { label: "Citas por clienta", value: s.withVisits ? Math.round(s.appointments / s.withVisits) : 0, format: "count", icon: "agenda", hint: "promedio, de las que vinieron" },
            { label: "Sin citas todavía", value: s.total - s.withVisits, format: "count", icon: "pendiente" },
            { label: "Total cobrado", value: s.billed, icon: "caja", hint: s.withVisits ? `${formatMoney(s.billed / s.withVisits)} por clienta` : undefined },
          ]}
        />
      )}

      <Toolbar>
        <SearchField
          label="Buscar clienta"
          placeholder="Nombre o teléfono"
          value={search.q}
          onSearch={(q) => void navigate({ search: { q, page: undefined } })}
        />
      </Toolbar>

      <section className={tableStyles.section} aria-label="Listado de clientas" data-loading={list.status === "loading" ? "" : undefined}>
        {list.status === "error" && <ErrorState message="No pudimos cargar las clientas." onRetry={list.retry} />}
        {list.status !== "error" && !data && <Skeleton rows={5} />}
        {data && data.total === 0 && (search.q ? (
          <EmptyState icon="buscar" title={`Ninguna clienta coincide con “${search.q}”.`}>
            <Button variant="secondary" onClick={() => void navigate({ search: {} })}>Limpiar búsqueda</Button>
          </EmptyState>
        ) : (
          <EmptyState title="Todavía no hay clientas cargadas.">
            <Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Crear la primera clienta</Button>
          </EmptyState>
        ))}
        {data && data.total > 0 && (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Clientas</caption>
                <thead>
                  <tr>
                    <th scope="col">Clienta</th>
                    <th scope="col" className={tableStyles.num}>Citas</th>
                    <th scope="col">Cita más reciente</th>
                    <th scope="col" className={tableStyles.num}>Total cobrado</th>
                    <th scope="col"><span className={tableStyles.caption}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id}>
                      <td data-label="Clienta" className={tableStyles.lead}>
                        <PersonCell
                          name={c.name}
                          label={<Link to="/clientas/$id" params={{ id: c.id }} className={tableStyles.rowLink}>{c.name}</Link>}
                          sub={c.phone}
                          muted={c.appointmentsCount === 0}
                          extra={c.appointmentsCount === 1 ? <Badge tone="success">Nueva</Badge> : c.appointmentsCount === 0 ? <Badge tone="neutral">Sin citas</Badge> : undefined}
                        />
                      </td>
                      <td data-label="Citas" className={tableStyles.num}>{c.appointmentsCount}</td>
                      <td data-label="Cita más reciente">
                        {c.lastVisit ? <>{formatDay(c.lastVisit)}<span className={tableStyles.secondaryLine}>{relativeDay(c.lastVisit)}</span></> : <span className={tableStyles.muted}>—</span>}
                      </td>
                      <td data-label="Total cobrado" className={tableStyles.num}>
                        <InlineBar value={c.totalCompleted} max={maxBilled}>{formatMoney(c.totalCompleted)}</InlineBar>
                      </td>
                      <td data-label="Acciones" className={tableStyles.actionsCell}>
                        <Button variant="secondary" size="sm" icon="editar" onClick={() => setEditing({ mode: "edit", client: c })}>Editar</Button>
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
              noun={data.total === 1 ? "clienta" : "clientas"}
              onChange={(page) => void navigate({ search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }) })}
              label="Paginación de clientas"
            />
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <ClientForm
          initial={editing.mode === "edit" ? editing.client : undefined}
          onClose={(saved) => {
            // el historial lo calcula el servidor: se recarga la página y el resumen
            if (saved) setReload((k) => k + 1);
            setEditing({ mode: "closed" });
          }}
        />
      )}
    </div>
  );
}

export function ClientForm({ initial, onClose }: { initial?: ClientRow; onClose: (saved: unknown | null) => void }) {
  const { notify } = useToast();
  const form = useForm<CreateClientInput>({
    resolver: zodResolver(createClientSchema),
    defaultValues: initial ? { name: initial.name, phone: initial.phone } : { name: "", phone: "" },
  });

  // Regla de interacción 3: el formulario NO escribe; abre la confirmación.
  const [pending, setPending] = useState<CreateClientInput | null>(null);
  const [saving, setSaving] = useState(false);
  function onSubmit(input: CreateClientInput) {
    setPending(input);
  }

  async function persist(input: CreateClientInput) {
    setSaving(true);
    try {
      const saved = initial
        ? await apiFetch(`/api/clients/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch("/api/clients", { method: "POST", body: input });
      notify("success", initial ? "Clienta actualizada." : "Clienta agregada.");
      onClose(saved);
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateClientInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar la clienta.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? "Editar clienta" : "Nueva clienta"} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <RequiredNote />
        <Field label="Nombre" required error={form.formState.errors.name?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />}
        </Field>
        <Field label="Teléfono" required error={form.formState.errors.phone?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder="+54 11 5555-1234" {...form.register("phone")} />}
        </Field>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">{initial ? "Guardar cambios" : "Agregar"}</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title={initial ? "Confirmar cambios de la clienta" : "Confirmar nueva clienta"}
          lines={[["Nombre", pending.name], ["Teléfono", pending.phone]]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
