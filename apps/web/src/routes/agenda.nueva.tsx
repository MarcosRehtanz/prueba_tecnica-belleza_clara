import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import {
  SERVICE_CATEGORY_LABELS,
  createAppointmentSchema,
  type CreateAppointmentInput,
  type Employee,
  type Service,
} from "@belleza-clara/shared";
import { z } from "zod";
import { ClientSearch } from "../components/ClientSearch.js";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { formatMoney } from "../utils/money.js";
import { AgendaBackLink } from "../components/calendar/AgendaBackLink.js";
import styles from "./Agenda.module.css";

const routeApi = getRouteApi("/agenda/nueva");

/**
 * El formulario divide `dateTime` en dos controles (`fecha`+`hora`) [F6], así que
 * los issues de la API no siempre coinciden 1:1 con los nombres de campo de RHF.
 * Este mapa traduce cada path posible a sus controles reales; cualquier path
 * desconocido cae en `clientName` para que el error NUNCA quede invisible.
 */
const ISSUE_FIELD_MAP: Record<string, Array<keyof FormValues>> = {
  dateTime: ["fecha", "hora"],
  clientName: ["clientName"],
  clientPhone: ["clientPhone"],
  serviceId: ["serviceId"],
  employeeId: ["employeeId"],
  precioCobrado: ["precioCobrado"],
  notes: ["notes"],
};

function mapIssueToFields(path: string): Array<keyof FormValues> {
  return ISSUE_FIELD_MAP[path] ?? ["clientName"];
}

interface ClientOption { id: string; name: string; phone: string }

interface FormValues {
  /** "" = clienta nueva (se elige en la UI); cualquier otro valor es un id existente. */
  clientId: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  employeeId: string;
  fecha: string;
  hora: string;
  precioCobrado: number;
  notes: string;
}

/** `2027-03-10T09:30` local → valores separados para inputs date/time.
 *  Si la URL trae `fecha`/`hora` (click en un hueco del calendario), precarga esos. */
function defaults(precarga?: { fecha?: string; hora?: string }): Pick<FormValues, "fecha" | "hora"> {
  if (precarga?.fecha && precarga?.hora) return { fecha: precarga.fecha, hora: precarga.hora };
  const now = new Date();
  now.setDate(now.getDate() + 1); // mañana, para que el default no sea pasado
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    fecha: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    hora: "10:00",
  };
}

/**
 * Formulario de alta, usable como página (/agenda/nueva) y como modal desde la
 * agenda. `onCreated` avisa al llamador para cerrar/refrescar sin navegar.
 */
export function NewAppointmentForm({ precarga, onCreated, onCancel, returnFocus }: { precarga?: { fecha?: string; hora?: string }; onCreated?: () => void; onCancel?: () => void; returnFocus?: HTMLElement | null }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const pendingInput = useRef<CreateAppointmentInput | null>(null);
  const services = useCatalog<Service>("/api/services");
  const employees = useCatalog<Employee>("/api/employees");
  const clients = useCatalog<ClientOption>("/api/clients");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // "" sin selección; id = clienta existente elegida del buscador.
  const [selectedClientId, setSelectedClientId] = useState("");

  // Con el buscador: si no hay clienta elegida y la usuaria escribió nombre/teléfono, es alta nueva.
  const isNewClient = !selectedClientId;

  // El formulario divide fecha+hora en dos controles; se compone a `dateTime`
  // y se valida contra EL MISMO schema compartido [2] (mismos mensajes que la API).
  const composedSchema = useMemo(
    () =>
      z
        .object({
          clientId: z.string().optional(),
          clientName: createAppointmentSchema.shape.clientName,
          clientPhone: createAppointmentSchema.shape.clientPhone,
          serviceId: createAppointmentSchema.shape.serviceId,
          employeeId: createAppointmentSchema.shape.employeeId,
          fecha: z.string(),
          hora: z.string(),
          precioCobrado: createAppointmentSchema.shape.precioCobrado,
          notes: createAppointmentSchema.shape.notes,
        })
        .superRefine((values, ctx) => {
          const dateTime = `${values.fecha}T${values.hora}`;
          // clienta existente: manda el id; sin id, se validan nombre+teléfono (alta nueva).
          const payload = values.clientId
            ? { ...values, dateTime, clientName: undefined, clientPhone: undefined }
            : { ...values, dateTime, clientId: undefined };
          const parsed = createAppointmentSchema.safeParse(payload);
          if (!parsed.success) {
            for (const issue of parsed.error.issues) {
              if (issue.path[0] === "dateTime") {
                ctx.addIssue({ code: "custom", path: ["fecha"], message: issue.message });
                ctx.addIssue({ code: "custom", path: ["hora"], message: issue.message });
              } else {
                ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
              }
            }
          }
        }),
    [],
  );

  // Los valores por defecto se congelan en el primer render (useState/useForm):
  // los incluyo explícitamente para precargar desde la URL del calendario.
  const form = useForm<FormValues>({
    // biome-ignore lint: resolver tipado por el esquema compuesto
    resolver: zodResolver(composedSchema) as never,
    defaultValues: { clientId: "", clientName: "", clientPhone: "", serviceId: "", employeeId: "", ...defaults(precarga), precioCobrado: 0, notes: "" },
  });

  // Solo activos (regla de negocio): los inactivos no se pueden elegir para citas nuevas.
  const activeServices = useMemo(() => services.items.filter((s) => s.active), [services.items]);
  const activeEmployees = useMemo(() => employees.items.filter((e) => e.active), [employees.items]);

  const selectedServiceId = form.watch("serviceId");
  // Precio precargado desde el catálogo; editable y congelado como snapshot en la cita.
  useEffect(() => {
    const svc = activeServices.find((s) => s.id === selectedServiceId);
    if (svc) form.setValue("precioCobrado", svc.price, { shouldValidate: false });
  }, [selectedServiceId, activeServices, form]);

  async function persist(input: CreateAppointmentInput) {
    setSubmitting(true);
    try {
      await apiFetch("/api/appointments", { method: "POST", body: input });
      notify("success", "Cita creada.");
      if (onCreated) onCreated(); // modal: cierra y refresca la agenda subyacente
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) {
          for (const field of mapIssueToFields(issue.path)) {
            form.setError(field, { message: issue.message });
          }
        }
        // Si algún issue no mapeó a ningún control, mostrar su mensaje en el aviso.
        const firstMessage = error.issues[0]?.message ?? error.message;
        notify("error", error.issues.length ? firstMessage : error.message);
      } else {
        notify("error", "No se pudo crear la cita.");
      }
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  /** Regla de interacción: submit hábil solo por botón → modal confirmar → escribe. */
  function onValid(values: FormValues) {
    const existing = values.clientId || undefined;
    const input: CreateAppointmentInput = {
      ...(existing ? { clientId: existing } : {}),
      clientName: values.clientName || undefined,
      // nota: para clienta nueva van nombre+teléfono escritos por la usuaria
      clientPhone: values.clientPhone,
      serviceId: values.serviceId,
      employeeId: values.employeeId,
      dateTime: `${values.fecha}T${values.hora}`,
      precioCobrado: values.precioCobrado,
      notes: values.notes || undefined,
    };
    pendingInput.current = input;
    setConfirmOpen(true);
  }

  const loading = services.status === "loading" || employees.status === "loading";
  const failed = services.status === "error" || employees.status === "error";

  return (
    <>
      {loading && <Skeleton rows={5} />}
      {failed && <ErrorState message="No pudimos cargar servicios o empleadas." onRetry={() => { services.retry(); employees.retry(); }} />}

      {!loading && !failed && (
        <div className={styles.formScroll}>
        <form className={styles.form} onSubmit={form.handleSubmit(onValid)} noValidate>
          <RequiredNote />
          <fieldset className={styles.fieldset}>
            <legend>Clienta</legend>
            {/* Buscador con sugerencias mientras tipea + opción de alta a demanda [7] */}
            <label htmlFor="client-search" className={styles.filterLabel}>Buscar clienta</label>
            <ClientSearch
              clients={clients.items}
              loading={clients.status === "loading"}
              value={selectedClientId}
              onChange={(client) => {
                setSelectedClientId(client?.id ?? "");
                form.setValue("clientId", client?.id ?? "");
                if (client) {
                  form.setValue("clientName", client.name);
                  form.setValue("clientPhone", client.phone);
                }
              }}
            />
            {isNewClient && (
              <>
                <Field label="Nombre" required error={form.formState.errors.clientName?.message}>
                  {({ id, describedBy, invalid }) => (
                    <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("clientName")} />
                  )}
                </Field>
                <Field label="Teléfono" required error={form.formState.errors.clientPhone?.message}>
                  {({ id, describedBy, invalid }) => (
                    <input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder="+54 11 5555-1234" {...form.register("clientPhone")} />
                  )}
                </Field>
              </>
            )}
            {isNewClient && <p className={styles.hint}>Sin coincidencias: elegí “+ Nueva clienta” en la lista y se crea al guardar.</p>}
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend>Servicio y empleada</legend>
            <Field label="Servicio (solo activos)" required error={form.formState.errors.serviceId?.message}>
              {({ id, describedBy, invalid }) => (
                <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("serviceId")}>
                  <option value="">Seleccioná un servicio</option>
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} · {SERVICE_CATEGORY_LABELS[s.category]}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Empleada (solo activas)" required error={form.formState.errors.employeeId?.message}>
              {({ id, describedBy, invalid }) => (
                <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("employeeId")}>
                  <option value="">Seleccioná una empleada</option>
                  {activeEmployees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              )}
            </Field>
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend>Fecha, hora y precio</legend>
            <div className={styles.inlineRow}>
              <Field label="Fecha" required error={form.formState.errors.fecha?.message}>
                {({ id, describedBy, invalid }) => (
                  <Controller
                  control={form.control}
                  name="fecha"
                  render={({ field }) => (
                    <input id={id} type="date" aria-invalid={invalid} aria-describedby={describedBy} value={field.value} onChange={field.onChange} onBlur={field.onBlur} name={field.name} />
                  )}
                />
                )}
              </Field>
              <Field label="Hora de inicio" required error={form.formState.errors.hora?.message}>
                {({ id, describedBy, invalid }) => (
                  <Controller
                  control={form.control}
                  name="hora"
                  render={({ field }) => (
                    <input id={id} type="time" aria-invalid={invalid} aria-describedby={describedBy} value={field.value} onChange={field.onChange} onBlur={field.onBlur} name={field.name} />
                  )}
                />
                )}
              </Field>
            </div>
            <Field label="Precio cobrado" required error={form.formState.errors.precioCobrado?.message}>
              {({ id, describedBy, invalid }) => (
                <Controller
                  control={form.control}
                  name="precioCobrado"
                  render={({ field }) => (
                    <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
                  )}
                />
              )}
            </Field>
            <p className={styles.hint}>Se precarga el precio actual del servicio; podés ajustarlo para esta cita. El ajuste queda guardado en la cita (no cambia el catálogo).</p>
            <Field label="Notas (opcional)" error={form.formState.errors.notes?.message}>
              {({ id, describedBy, invalid }) => (
                <textarea id={id} rows={3} maxLength={500} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("notes")} />
              )}
            </Field>
          </fieldset>

          <div className={styles.actions}>
            <button
          type="button"
          className={styles.cancelBtn}
          onClick={() => {
            if (onCancel) {
              onCancel();
              requestAnimationFrame(() => returnFocus?.focus());
            } else {
              void navigate({ to: "/agenda", search: {} as never });
            }
          }}
        >
          Cancelar
        </button>
            <button type="submit" className={styles.submit} disabled={submitting}>Crear cita</button>
          </div>
        </form>
        </div>
      )}

      {confirmOpen && pendingInput.current && (
        <Modal title="Confirmar nueva cita" onClose={() => setConfirmOpen(false)}>
          <ul className={styles.confirmList}>
            <li><strong>Clienta:</strong> {pendingInput.current.clientName} ({pendingInput.current.clientPhone})</li>
            <li><strong>Fecha:</strong> {pendingInput.current.dateTime.replace("T", " ")}</li>
            <li><strong>Precio:</strong> {formatMoney(pendingInput.current.precioCobrado ?? 0)}</li>
          </ul>
          <div className={styles.actions}>
            <button type="button" className={styles.cancelBtn} onClick={() => setConfirmOpen(false)}>Volver</button>
            <button
              type="button"
              className={styles.submit}
              disabled={submitting}
              onClick={() => {
                const input = pendingInput.current;
                if (input) void persist(input);
              }}
            >
              {submitting ? "Guardando…" : "Confirmar"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Página /agenda/nueva (deep link/copy-paste): monta el mismo formulario con su header. */
export function AgendaNuevaPage() {
  const search = routeApi.useSearch();
  return (
    <div className={styles.nuevaPage}>
      <div className={styles.header}>
        <h1>Nueva cita</h1>
        <AgendaBackLink from={search.from}>Volver a la agenda</AgendaBackLink>
      </div>
      <NewAppointmentForm precarga={{ fecha: search.fecha, hora: search.hora }} />
    </div>
  );
}
