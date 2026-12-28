import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createEmployeeSchema, type CreateEmployeeInput, type Employee } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Icon } from "../components/Icon.js";
import { useToast } from "../components/Toast.js";
import styles from "./Empleadas.module.css";

type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; employee: Employee };
const PAGE_SIZE = 8;

export function EmpleadasPage() {
  const { items, status, retry, upsert } = useCatalog<Employee>("/api/employees");
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Empleadas</h1>
        <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>
          <Icon name="crear" /> Nueva empleada
        </button>
      </div>

      <section className={styles.tableSection} aria-label="Listado de empleadas">
        {status === "loading" && <Skeleton rows={5} />}
        {status === "error" && <ErrorState message="No pudimos cargar las empleadas." onRetry={retry} />}
        {status === "ok" && items.length === 0 && (
          <EmptyState title="Todavía no hay empleadas cargadas.">
            <button type="button" className={styles.submit} onClick={() => setEditing({ mode: "create" })}>Crear la primera empleada</button>
          </EmptyState>
        )}
        {status === "ok" && items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>Empleadas del estudio</caption>
                <thead>
                  <tr><th scope="col">Nombre</th><th scope="col">Especialidad</th><th scope="col">Estado</th><th scope="col"><span className={styles.srOnly}>Acciones</span></th></tr>
                </thead>
                <tbody>
                  {pageItems.map((e) => (
                    <tr key={e.id}>
                      <td>{e.name}</td>
                      <td>{e.specialty ?? "—"}</td>
                      <td>{e.active ? "Activa" : "Inactiva"}</td>
                      <td>
                        <button type="button" className={styles.edit} onClick={() => setEditing({ mode: "edit", employee: e })}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className={styles.pagination} aria-label="Paginación de empleadas">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>Anterior</button>
              <span className={styles.pageInfo}>Página {safePage} de {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Siguiente</button>
            </nav>
          </>
        )}
      </section>

      {editing.mode !== "closed" && (
        <EmployeeForm
          initial={editing.mode === "edit" ? editing.employee : undefined}
          onClose={(saved) => {
            if (saved) upsert(saved);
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
    defaultValues: initial ? { name: initial.name, specialty: initial.specialty ?? "", active: initial.active } : { name: "", specialty: "", active: true },
  });

  async function onSubmit(input: CreateEmployeeInput) {
    try {
      const saved = initial
        ? await apiFetch<Employee>(`/api/employees/${initial.id}`, { method: "PUT", body: input })
        : await apiFetch<Employee>("/api/employees", { method: "POST", body: input });
      notify("success", initial ? "Empleada actualizada." : "Empleada agregada.");
      onClose(saved);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateEmployeeInput, { message: issue.message });
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar la empleada.");
      }
    }
  }

  return (
    <Modal title={initial ? "Editar empleada" : "Nueva empleada"} onClose={() => onClose(null)}>
      <form className={styles.form} onSubmit={form.handleSubmit(onSubmit)} noValidate>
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
        <label className={styles.checkRow}>
          <input type="checkbox" {...form.register("active")} /> Empleada activa
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={() => onClose(null)}>Cancelar</button>
          <button type="submit" className={styles.submit}>{initial ? "Guardar cambios" : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
