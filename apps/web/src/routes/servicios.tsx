import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createServiceSchema, SERVICE_CATEGORY_LABELS, type CreateServiceInput, type Service } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { formatMoney } from "../utils/money.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import styles from "./Servicios.module.css";

type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; service: Service };
const PAGE_SIZE = 8;

export function ServiciosPage() {
  const { items: services, status, retry, upsert } = useCatalog<Service>("/api/services");
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(services.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = services.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Servicios</h1>
        <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>
          <Icon name="crear" /> Nuevo servicio
        </button>
      </div>

      <section className={styles.tableSection} aria-label="Listado de servicios">
        {status === "loading" && <Skeleton rows={5} />}
        {status === "error" && <ErrorState message="No pudimos cargar los servicios." onRetry={retry} />}
        {status === "ok" && services.length === 0 && (
          <EmptyState title="Todavía no hay servicios cargados.">
            <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>Crear el primer servicio</button>
          </EmptyState>
        )}
        {status === "ok" && services.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>Servicios del estudio</caption>
                <thead>
                  <tr>
                    <th scope="col">Servicio</th>
                    <th scope="col">Categoría</th>
                    <th scope="col" className={styles.num}>Precio</th>
                    <th scope="col">Estado</th>
                    <th scope="col"><span className={styles.srOnly}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td><span className={styles.badge}>{SERVICE_CATEGORY_LABELS[s.category]}</span></td>
                      <td className={styles.num}>{formatMoney(s.price)}</td>
                      <td>{s.active ? "Activo" : "Inactivo"}</td>
                      <td>
                        <button type="button" className={styles.edit} onClick={() => setEditing({ mode: "edit", service: s })}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className={styles.pagination} aria-label="Paginación de servicios">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>Anterior</button>
              <span className={styles.pageInfo}>Página {safePage} de {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Siguiente</button>
            </nav>
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <ServiceForm
          initial={editing.mode === "edit" ? editing.service : undefined}
          onClose={(saved) => {
            if (saved) upsert(saved);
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
      : { name: "", price: 0, category: "UNAS", active: true },
  });

  async function onSubmit(input: CreateServiceInput) {
    try {
      const saved = initial
        ? await apiFetch<Service>(`/api/services/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Service>("/api/services", { method: "POST", body: input });
      notify("success", initial ? "Servicio actualizado." : "Servicio agregado.");
      onClose(saved);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateServiceInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar el servicio.");
      }
    }
  }

  return (
    <Modal title={initial ? "Editar servicio" : "Nuevo servicio"} onClose={() => onClose(null)}>
      <form className={styles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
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
        <label className={styles.checkRow}>
          <input type="checkbox" {...form.register("active")} /> Servicio activo
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>{initial ? "Guardar cambios" : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
