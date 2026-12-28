import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClientSchema, type CreateClientInput } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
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
import { Actions, PageHeader, StatCards, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";

interface ClientRow { id: string; name: string; phone: string; appointmentsCount: number; lastVisit?: string; totalCompleted: number }
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; client: ClientRow };
const PAGE_SIZE = 8;


export function ClientasPage() {
  const { items, status, retry } = useCatalog<ClientRow>("/api/clients");
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  // resumen de toda la cartera (no solo la página)
  const withVisits = items.filter((c) => c.appointmentsCount > 0).length;
  const avgVisits = withVisits ? Math.round(items.reduce((t, c) => t + c.appointmentsCount, 0) / withVisits) : 0;
  const billed = items.reduce((t, c) => t + c.totalCompleted, 0);
  const maxBilled = Math.max(0, ...items.map((c) => c.totalCompleted));

  return (
    <div className={layoutStyles.page}>
      <PageHeader title="Clientas" actions={<Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Nueva clienta</Button>} />

      {status === "ok" && items.length > 0 && (
        <StatCards
          label="Resumen de clientas"
          items={[
            { label: "Clientas", value: items.length, format: "count", icon: "clientas", hint: `${withVisits} con citas` },
            { label: "Citas por clienta", value: avgVisits, format: "count", icon: "agenda", hint: "promedio, de las que vinieron" },
            { label: "Sin citas todavía", value: items.length - withVisits, format: "count", icon: "pendiente" },
            { label: "Total cobrado", value: billed, icon: "caja", hint: withVisits ? `${formatMoney(billed / withVisits)} por clienta` : undefined },
          ]}
        />
      )}

      <section className={tableStyles.section} aria-label="Listado de clientas">
        {status === "loading" && <Skeleton rows={5} />}
        {status === "error" && <ErrorState message="No pudimos cargar las clientas." onRetry={retry} />}
        {status === "ok" && items.length === 0 && (
          <EmptyState title="Todavía no hay clientas cargadas.">
            <Button icon="crear" onClick={() => setEditing({ mode: "create" })}>Crear la primera clienta</Button>
          </EmptyState>
        )}
        {status === "ok" && items.length > 0 && (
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
                  {pageItems.map((c) => (
                    <tr key={c.id}>
                      <td data-label="Clienta" className={tableStyles.lead}>
                        <PersonCell
                          name={c.name}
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
            <Pagination page={safePage} pageCount={totalPages} onChange={setPage} label="Paginación de clientas" />
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <ClientForm
          initial={editing.mode === "edit" ? editing.client : undefined}
          onClose={(saved) => {
            // refrescamos el listado completo porque el server calcula historial
            if (saved) { void saved; retry(); }
            setEditing({ mode: "closed" });
          }}
        />
      )}
    </div>
  );
}

function ClientForm({ initial, onClose }: { initial?: ClientRow; onClose: (saved: unknown | null) => void }) {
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
