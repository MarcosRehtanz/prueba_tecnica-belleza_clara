import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createServiceSchema, type CreateServiceInput, type Service } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { Field } from "../components/Field.js";
import { EmptyState, ErrorState, Loading } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import styles from "./Servicios.module.css";

type Status = "loading" | "ok" | "error";

export function ServiciosPage() {
  const { notify } = useToast();
  const [services, setServices] = useState<Service[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [reloadKey, setReloadKey] = useState(0);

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

  const form = useForm<CreateServiceInput>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: { name: "", durationMin: 30, price: 0 },
  });

  async function onCreate(input: CreateServiceInput) {
    try {
      const created = await apiFetch<Service>("/api/services", { method: "POST", body: input });
      setServices((list) => [...list, created]);
      notify("success", "Servicio agregado.");
      return true;
    } catch (error) {
      if (error instanceof ApiError) {
        // Errores del servidor van al campo correspondiente (mismo formato que el cliente).
        for (const issue of error.issues) {
          form.setError(issue.path as keyof CreateServiceInput, { message: issue.message });
        }
        notify("error", error.message);
      } else {
        notify("error", "No se pudo guardar el servicio.");
      }
      return false;
    }
  }

  return (
    <div className={styles.page}>
      <h1>Servicios</h1>

      <section aria-labelledby="alta">
        <h2 id="alta">Alta de servicio</h2>
        <form className={styles.form} onSubmit={form.handleSubmit(onCreate)} noValidate>
          <Field label="Nombre" error={form.formState.errors.name?.message}>
            {({ id, describedBy, invalid }) => (
              <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("name")} />
            )}
          </Field>
          <Field label="Duración (minutos)" error={form.formState.errors.durationMin?.message}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="number"
                aria-invalid={invalid}
                aria-describedby={describedBy}
                {...form.register("durationMin", { valueAsNumber: true })}
              />
            )}
          </Field>
          <Field label="Precio" error={form.formState.errors.price?.message}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="number"
                aria-invalid={invalid}
                aria-describedby={describedBy}
                {...form.register("price", { valueAsNumber: true })}
              />
            )}
          </Field>
          <button type="submit" className={styles.submit}>Agregar</button>
        </form>
      </section>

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
              <tr><th scope="col">Servicio</th><th scope="col">Duración</th><th scope="col" className={styles.num}>Precio</th></tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.durationMin} min</td>
                  <td className={styles.num}>$ {s.price.toLocaleString("es-AR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
