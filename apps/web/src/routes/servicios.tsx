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
import { EmptyState, ErrorState, Loading } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import styles from "./Servicios.module.css";

/** Qué edita el modal abierto: cerrado, uno nuevo, o un servicio existente. */
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; service: Service };

export function ServiciosPage() {
  const { items: services, status, retry, upsert } = useCatalog<Service>("/api/services");
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Servicios</h1>
        {/* Regla 2: agregar empieza con un botón que habilita el formulario. */}
        <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>
          <Icon name="crear" /> Nuevo servicio
        </button>
      </div>

      <section aria-label="Listado de servicios">
        {status === "loading" && <Loading message="Cargando servicios…" />}
        {status === "error" && (
          <ErrorState message="No pudimos cargar los servicios." onRetry={retry} />
        )}
        {status === "ok" && services.length === 0 && <EmptyState title="Todavía no hay servicios cargados." />}
        {status === "ok" && services.length > 0 && (
          <table className={styles.table}>
            <caption className={styles.srOnly}>Servicios del estudio</caption>
            <thead>
              <tr><th scope="col">Servicio</th><th scope="col">Categoría</th><th scope="col">Duración</th><th scope="col" className={styles.num}>Precio</th><th scope="col"><span className={styles.srOnly}>Acciones</span></th></tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td><span className={styles.badge}>{SERVICE_CATEGORY_LABELS[s.category]}</span></td>
                  <td>{s.durationMin} min</td>
                  <td className={styles.num}>{formatMoney(s.price)}</td>
                  <td>
                    <button type="button" className={styles.edit} onClick={() => setEditing({ mode: "edit", service: s })}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

/**
 * Formulario en modal (regla 3: confirmar antes de escribir). Devuelve la fila
 * guardada al cerrar con éxito, o null si se cancela. El reset ocurre al desmontar.
 */
function ServiceForm({ initial, onClose }: { initial?: Service; onClose: (saved: Service | null) => void }) {
  const { notify } = useToast();
  const form = useForm<CreateServiceInput>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: initial
      ? { name: initial.name, durationMin: initial.durationMin, price: initial.price, category: initial.category }
      : { name: "", durationMin: 30, price: 0, category: "UNAS" },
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
        for (const issue of error.issues) {
          form.setError(issue.path as keyof CreateServiceInput, { message: issue.message });
        }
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
        <Field label="Duración (minutos)" required error={form.formState.errors.durationMin?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="number" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("durationMin", { valueAsNumber: true })} />
          )}
        </Field>
        <Field label="Precio" required error={form.formState.errors.price?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller
              control={form.control}
              name="price"
              render={({ field }) => (
                <MoneyInput
                  id={id}
                  value={field.value}
                  invalid={invalid}
                  describedBy={describedBy}
                  onValueChange={(v) => field.onChange(v)}
                />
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
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>{initial ? "Guardar cambios" : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
