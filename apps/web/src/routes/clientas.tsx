import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClientSchema, type CreateClientInput } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import { formatMoney } from "../utils/money.js";
import styles from "./Servicios.module.css";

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

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Clientas</h1>
        <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>
          <Icon name="crear" /> Nueva clienta
        </button>
      </div>

      <section className={styles.tableSection} aria-label="Listado de clientas">
        {status === "loading" && <Skeleton rows={5} />}
        {status === "error" && <ErrorState message="No pudimos cargar las clientas." onRetry={retry} />}
        {status === "ok" && items.length === 0 && (
          <EmptyState title="Todavía no hay clientas cargadas.">
            <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>Crear la primera clienta</button>
          </EmptyState>
        )}
        {status === "ok" && items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>Clientas</caption>
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Teléfono</th>
                    <th scope="col">Citas</th>
                    <th scope="col">Última visita</th>
                    <th scope="col" className={styles.num}>Total completado</th>
                    <th scope="col"><span className={styles.srOnly}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.phone}</td>
                      <td>{c.appointmentsCount}</td>
                      <td>{c.lastVisit ? c.lastVisit.slice(0, 10) : "—"}</td>
                      <td className={styles.num}>{formatMoney(c.totalCompleted)}</td>
                      <td>
                        <button type="button" className={styles.edit} onClick={() => setEditing({ mode: "edit", client: c })}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className={styles.pagination} aria-label="Paginación de clientas">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>Anterior</button>
              <span className={styles.pageInfo}>Página {safePage} de {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Siguiente</button>
            </nav>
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

  async function onSubmit(input: CreateClientInput) {
    try {
      const saved = initial
        ? await apiFetch(`/api/clients/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch("/api/clients", { method: "POST", body: input });
      notify("success", initial ? "Clienta actualizada." : "Clienta agregada.");
      onClose(saved);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateClientInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar la clienta.");
      }
    }
  }

  return (
    <Modal title={initial ? "Editar clienta" : "Nueva clienta"} onClose={() => onClose(null)}>
      <form className={styles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <RequiredNote />
        <Field label="Nombre" required error={form.formState.errors.name?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />}
        </Field>
        <Field label="Teléfono" required error={form.formState.errors.phone?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder="+54 11 5555-1234" {...form.register("phone")} />}
        </Field>
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>{initial ? "Guardar cambios" : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
