import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createServiceSchema, type CreateServiceInput, type Service } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { Field } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { formatMoney } from "../utils/money.js";
import { EmptyState, ErrorState, Loading } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import styles from "./Servicios.module.css";

type Status = "loading" | "ok" | "error";
/** Qué edita el modal abierto: cerrado, uno nuevo, o un servicio existente. */
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; service: Service };

export function ServiciosPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });

  // Consulta al montar y ante cada reintento; cancela la request anterior [5].
  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    apiFetch<Service[]>("/api/services", { signal: controller.signal })
      .then((data) => {
        setServices(data);
        setStatus("ok");
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setStatus("error");
      });
    return () => controller.abort();
  }, [reloadKey]);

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
          <ErrorState message="No pudimos cargar los servicios." onRetry={() => setReloadKey((k) => k + 1)} />
        )}
        {status === "ok" && services.length === 0 && <EmptyState title="Todavía no hay servicios cargados." />}
        {status === "ok" && services.length > 0 && (
          <table className={styles.table}>
            <caption className={styles.srOnly}>Servicios del estudio</caption>
            <thead>
              <tr><th scope="col">Servicio</th><th scope="col">Duración</th><th scope="col" className={styles.num}>Precio</th><th scope="col"><span className={styles.srOnly}>Acciones</span></th></tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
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
          onClose={(result) => {
            if (result) {
              setServices(result);
              setEditing({ mode: "closed" });
            } else {
              setEditing({ mode: "closed" });
            }
          }}
        />
      )}
    </div>
  );
}

/**
 * Formulario en modal (regla 3: confirmar antes de escribir). Devuelve la lista
 * actualizada al cerrar con éxito, o null si se cancela. El reset ocurre al cerrar.
 */
function ServiceForm({ initial, onClose }: { initial?: Service; onClose: (list: Service[] | null) => void }) {
  const { notify } = useToast();
  const form = useForm<CreateServiceInput>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: initial
      ? { name: initial.name, durationMin: initial.durationMin, price: initial.price }
      : { name: "", durationMin: 30, price: 0 },
  });

  async function onSubmit(input: CreateServiceInput) {
    try {
      if (initial) {
        const updated = await apiFetch<Service>(`/api/services/${initial.id}`, { method: "PUT", body: input });
        const list = (await apiFetch<Service[]>("/api/services")).map((s) => (s.id === updated.id ? updated : s));
        notify("success", "Servicio actualizado.");
        onClose(list);
      } else {
        const created = await apiFetch<Service>("/api/services", { method: "POST", body: input });
        // Refresca desde la fuente para reflejar el estado real del servidor.
        const list = [...(await apiFetch<Service[]>("/api/services")), created];
        notify("success", "Servicio agregado.");
        onClose(list);
      }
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
        <Field label="Nombre" error={form.formState.errors.name?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />
          )}
        </Field>
        <Field label="Duración (minutos)" error={form.formState.errors.durationMin?.message}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="number" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("durationMin", { valueAsNumber: true })} />
          )}
        </Field>
        <Field label="Precio" error={form.formState.errors.price?.message}>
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
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>{initial ? "Guardar cambios" : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
