import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import {
  SERVICE_CATEGORY_LABELS,
  createAppointmentSchema,
  studioNow,
  type CreateAppointmentInput,
  type Employee,
  type Service,
} from "@belleza-clara/shared";
import { z } from "zod";
import { ClientSearch } from "../components/ClientSearch.js";
import { OverlapWarning, useOverlaps } from "../components/OverlapWarning.js";
import { usePhoneOwner } from "../hooks/usePhoneOwner.js";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Button, buttonClass } from "../components/ui/Button.js";
import { Actions, PageHeader, layoutStyles } from "../components/ui/Layout.js";
import formStyles from "../components/ui/Form.module.css";
import { MoneyInput } from "../components/MoneyInput.js";
import { ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { formatMoney } from "../utils/money.js";
import { AgendaBackLink } from "../components/calendar/AgendaBackLink.js";
import { addDays, formatDateTime } from "../utils/calendar.js";
import { agendaBackSearch, type AgendaFromSearch } from "../utils/nav.js";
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

/**
 * Esquema del formulario: divide fecha+hora en dos controles y se compone a
 * `dateTime` para validar contra EL MISMO schema compartido [2] (mismos
 * mensajes que la API). En la UI el precio cobrado es obligatorio (la API lo
 * acepta opcional para clientes que no lo mandan, p. ej. `curl`).
 */
const composedSchema = z
  // Base permisiva a propósito: Zod 4 no corre el superRefine si la base ya
  // tiene errores, y entonces "falta la clienta" aparecía recién cuando el
  // resto estaba bien. Toda la validación real va abajo, con el schema compartido.
  .object({
    clientId: z.string(),
    clientName: z.string(),
    clientPhone: z.string(),
    serviceId: z.string(),
    employeeId: z.string(),
    fecha: z.string(),
    hora: z.string(),
    precioCobrado: z.number().or(z.nan()),
    notes: z.string(),
  })
  .superRefine((values, ctx) => {
    const dateTime = `${values.fecha}T${values.hora}`;
    // clienta existente: manda el id; sin id, se validan nombre+teléfono (alta nueva).
    const payload = values.clientId
      ? { ...values, dateTime, clientName: undefined, clientPhone: undefined }
      : { ...values, dateTime, clientId: undefined, clientName: values.clientName || undefined, clientPhone: values.clientPhone || undefined };
    const parsed = createAppointmentSchema.safeParse(payload);
    const issues = parsed.success ? [] : parsed.error.issues;
    // El chequeo "falta la clienta" del schema compartido es un refine que Zod
    // saltea si otro campo ya falló: se repite acá para mostrar todo a la vez.
    const clientIssue = issues.some((i) => i.path[0] === "clientName" || i.path[0] === "clientPhone");
    if (!values.clientId && !clientIssue) {
      if (!values.clientName && !values.clientPhone) {
        ctx.addIssue({ code: "custom", path: ["clientName"], message: "Elegí una clienta existente o escribí nombre y teléfono para crearla" });
      } else if (!values.clientPhone) {
        ctx.addIssue({ code: "custom", path: ["clientPhone"], message: "Ingresá el teléfono de la clienta" });
      } else if (!values.clientName) {
        ctx.addIssue({ code: "custom", path: ["clientName"], message: "El nombre de la clienta debe tener al menos 2 caracteres" });
      }
    }
    if (issues.length) {
      for (const issue of issues) {
        if (issue.path[0] === "dateTime") {
          ctx.addIssue({ code: "custom", path: ["fecha"], message: issue.message });
          ctx.addIssue({ code: "custom", path: ["hora"], message: issue.message });
        } else {
          ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
        }
      }
    }
  });

type FormValues = z.input<typeof composedSchema>;

/** Fecha/hora por defecto: lo que trae la URL (hueco del calendario) o mañana 10:00 en la zona del estudio. */
function defaults(precarga?: { fecha?: string; hora?: string }): Pick<FormValues, "fecha" | "hora"> {
  if (precarga?.fecha && precarga?.hora) return { fecha: precarga.fecha, hora: precarga.hora };
  return { fecha: addDays(studioNow().slice(0, 10), 1), hora: "10:00" };
}


/**
 * Formulario de alta, usable como página (/agenda/nueva) y como modal desde la
 * agenda. `onCreated` avisa al llamador para cerrar/refrescar sin navegar.
 */
export function NewAppointmentForm({ precarga, onCreated, onCancel, returnFocus, fromSearch }: { precarga?: { fecha?: string; hora?: string }; onCreated?: () => void; onCancel?: () => void; returnFocus?: HTMLElement | null; fromSearch?: AgendaFromSearch }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const pendingInput = useRef<{ input: CreateAppointmentInput; summary: { client: string; service: string; employee: string } } | null>(null);
  // solo las activas (pocas, sin paginar); las clientas se buscan en el servidor
  const services = useCatalog<Service>("/api/services/options");
  const employees = useCatalog<Employee>("/api/employees/options");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Clienta existente elegida del buscador (null = sin elegir o clienta nueva).
  const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);
  const selectedClientId = selectedClient?.id ?? "";

  // Con el buscador: si no hay clienta elegida y la usuaria escribió nombre/teléfono, es alta nueva.
  // Nombre y teléfono se piden recién al elegir "+ Nueva clienta" (antes había
  // tres campos con * a la vez para una sola clienta).
  const [newClientMode, setNewClientMode] = useState(false);
  const isNewClient = !selectedClientId && newClientMode;

  // Los valores por defecto se congelan en el primer render: se incluyen
  // explícitamente para precargar desde la URL del calendario.
  const form = useForm<FormValues, unknown, z.output<typeof composedSchema>>({
    resolver: zodResolver(composedSchema),
    defaultValues: { clientId: "", clientName: "", clientPhone: "", serviceId: "", employeeId: "", ...defaults(precarga), precioCobrado: Number.NaN, notes: "" },
  });

  // Solo activos (regla de negocio): los inactivos no se pueden elegir para citas nuevas.
  const activeServices = useMemo(() => services.items.filter((s) => s.active), [services.items]);
  const activeEmployees = useMemo(() => employees.items.filter((e) => e.active), [employees.items]);

  const selectedServiceId = form.watch("serviceId");
  const [watchEmployee, watchFecha, watchHora, watchPhone] = form.watch(["employeeId", "fecha", "hora", "clientPhone"]);
  // Aviso (no bloquea): la empleada ya tiene otra cita a menos de 30 minutos.
  const overlaps = useOverlaps(watchEmployee, `${watchFecha}T${watchHora}`);
  const overlapName = activeEmployees.find((e) => e.id === watchEmployee)?.name ?? "La empleada";
  // Clienta nueva con un teléfono que ya existe: se avisa ANTES de confirmar.
  const phoneOwner = usePhoneOwner(isNewClient ? watchPhone : "");
  // id del buscador de clienta: si la clienta falta, el foco va ahí (primer error)
  const clientSearchId = useRef("");
  // Precio precargado desde el catálogo; editable y congelado como snapshot en la cita.
  useEffect(() => {
    const svc = activeServices.find((s) => s.id === selectedServiceId);
    if (svc) form.setValue("precioCobrado", svc.price, { shouldValidate: form.formState.isSubmitted });
  }, [selectedServiceId, activeServices, form]);

  async function persist(input: CreateAppointmentInput) {
    setSubmitting(true);
    try {
      await apiFetch("/api/appointments", { method: "POST", body: input });
      notify("success", "Cita creada.");
      setConfirmOpen(false);
      pendingInput.current = null;
      if (onCreated) onCreated(); // modal: cierra y refresca la agenda subyacente
      // Página por enlace directo: vuelve a la agenda (antes el modal de
      // confirmación quedaba abierto y un segundo clic duplicaba la cita).
      else void navigate({ to: "/agenda", search: agendaBackSearch(fromSearch) });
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

  /** Elige la clienta existente que ya tiene el teléfono escrito. */
  function pickExistingClient(client: ClientOption) {
    setSelectedClient(client);
    setNewClientMode(false);
    form.setValue("clientId", client.id);
    form.setValue("clientName", client.name);
    form.setValue("clientPhone", client.phone);
    form.clearErrors(["clientName", "clientPhone"]);
  }

  /** Errores al enviar: si falta la clienta, el foco va al buscador (no al campo oculto). */
  function onInvalid(errors: Partial<Record<keyof FormValues, unknown>>) {
    if (!isNewClient && !selectedClientId && errors.clientName && clientSearchId.current) {
      requestAnimationFrame(() => document.getElementById(clientSearchId.current)?.focus());
    }
  }

  /** Regla de interacción: submit hábil solo por botón → modal confirmar → escribe. */
  function onValid(values: z.output<typeof composedSchema>) {
    const existing = values.clientId || undefined;
    const input: CreateAppointmentInput = {
      ...(existing ? { clientId: existing } : {}),
      // para clienta nueva van nombre+teléfono escritos por la usuaria
      ...(existing ? {} : { clientName: values.clientName.trim(), clientPhone: values.clientPhone.trim() }),
      serviceId: values.serviceId,
      employeeId: values.employeeId,
      dateTime: `${values.fecha}T${values.hora}`,
      precioCobrado: values.precioCobrado,
      notes: values.notes || undefined,
    };
    const chosen = existing ? selectedClient : null;
    pendingInput.current = {
      input,
      summary: {
        client: chosen ? `${chosen.name} (${chosen.phone})` : `${values.clientName.trim()} (${values.clientPhone.trim()})`,
        service: activeServices.find((sv) => sv.id === values.serviceId)?.name ?? "—",
        employee: activeEmployees.find((em) => em.id === values.employeeId)?.name ?? "—",
      },
    };
    setConfirmOpen(true);
  }

  const loading = services.status === "loading" || employees.status === "loading";
  const failed = services.status === "error" || employees.status === "error";

  return (
    <>
      {loading && <Skeleton rows={5} />}
      {failed && <ErrorState message="No pudimos cargar servicios o empleadas." onRetry={() => { services.retry(); employees.retry(); }} />}

      {!loading && !failed && (
        <div>
        <form className={formStyles.form} onSubmit={form.handleSubmit(onValid, onInvalid)} noValidate>
          <RequiredNote />
          <fieldset className={formStyles.fieldset}>
            <legend>Clienta</legend>
            {/* Buscador con sugerencias mientras tipea + opción de alta a demanda [7].
                La clienta es obligatoria: se elige una existente o se crea con nombre y teléfono. */}
            <Field label="Clienta" required error={!isNewClient && !selectedClientId ? form.formState.errors.clientName?.message : undefined}>
              {({ id, describedBy, invalid }) => {
                clientSearchId.current = id;
                return (
                <ClientSearch
                  id={id}
                  selected={selectedClient}
                  invalid={invalid}
                  describedBy={describedBy}
                  onChange={(client) => {
                    const wasSelected = Boolean(selectedClientId);
                    setSelectedClient(client);
                    form.setValue("clientId", client?.id ?? "");
                    if (client) {
                      setNewClientMode(false);
                      form.setValue("clientName", client.name);
                      form.setValue("clientPhone", client.phone);
                      form.clearErrors(["clientName", "clientPhone"]);
                    } else if (wasSelected) {
                      // dejó de usar la clienta elegida: no arrastrar sus datos como "nueva"
                      form.setValue("clientName", "");
                      form.setValue("clientPhone", "");
                    }
                  }}
                  onNewClient={(typed) => {
                    setNewClientMode(true);
                    form.setValue("clientName", typed);
                    form.setValue("clientPhone", "");
                  }}
                />
                );
              }}
            </Field>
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
                {phoneOwner && (
                  <div className={formStyles.notice} role="status">
                    <span>Ese teléfono ya es de <strong>{phoneOwner.name}</strong>. Si es ella, usá su ficha en vez de crear otra.</span>
                    <Button variant="secondary" size="sm" onClick={() => pickExistingClient(phoneOwner)}>Usar a {phoneOwner.name}</Button>
                  </div>
                )}
              </>
            )}
            <p className={formStyles.hint}>
              {isNewClient
                ? "Clienta nueva: se agrega a tu lista al guardar la cita."
                : "Escribí parte del nombre o el teléfono. Si no está, elegí “+ Nueva clienta”."}
            </p>
          </fieldset>

          <fieldset className={formStyles.fieldset}>
            <legend>Servicio y empleada</legend>
            {activeServices.length === 0 && (
              <p className={formStyles.hint} role="alert">No hay servicios activos. <Link to="/servicios">Cargá o activá uno en Servicios</Link>.</p>
            )}
            {activeEmployees.length === 0 && (
              <p className={formStyles.hint} role="alert">No hay empleadas activas. <Link to="/empleadas">Cargá o activá una en Empleadas</Link>.</p>
            )}
            <Field label="Servicio" required error={form.formState.errors.serviceId?.message}>
              {({ id, describedBy, invalid }) => (
                <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("serviceId")}>
                  <option value="">Seleccioná un servicio</option>
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} · {SERVICE_CATEGORY_LABELS[s.category]}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Empleada" required error={form.formState.errors.employeeId?.message}>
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

          <fieldset className={formStyles.fieldset}>
            <legend>Fecha, hora y precio</legend>
            <div className={formStyles.inlineRow}>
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
            <p className={formStyles.hint}>Se precarga el precio actual del servicio; podés ajustarlo para esta cita. El ajuste queda guardado en la cita (no cambia el catálogo).</p>
            <Field label="Notas (opcional)" error={form.formState.errors.notes?.message}>
              {({ id, describedBy, invalid }) => (
                <textarea id={id} rows={3} maxLength={500} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("notes")} />
              )}
            </Field>
            <OverlapWarning overlaps={overlaps} employeeName={overlapName} />
          </fieldset>

          {/* Botonera fija al pie: "Crear cita" siempre a la vista, aunque el formulario sea largo. */}
          <div className={styles.stickyActions}>
            <Actions>
              <Button
                variant="neutral"
                onClick={() => {
                  if (onCancel) {
                    onCancel();
                    requestAnimationFrame(() => returnFocus?.focus());
                  } else {
                    void navigate({ to: "/agenda", search: agendaBackSearch(fromSearch) });
                  }
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>Crear cita</Button>
            </Actions>
          </div>
        </form>
        </div>
      )}

      {confirmOpen && pendingInput.current && (
        <ConfirmDialog
          title="Confirmar nueva cita"
          lines={[
            ["Clienta", pendingInput.current.summary.client],
            ["Servicio", pendingInput.current.summary.service],
            ["Empleada", pendingInput.current.summary.employee],
            ["Fecha", formatDateTime(pendingInput.current.input.dateTime)],
            ["Precio", formatMoney(pendingInput.current.input.precioCobrado ?? 0)],
            ...(overlaps.length ? [["Aviso", `${overlapName} ya tiene ${overlaps.length === 1 ? "otra cita" : `${overlaps.length} citas`} a menos de 30 minutos`] as [string, string]] : []),
          ]}
          busy={submitting}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            const pendingData = pendingInput.current;
            if (pendingData && !submitting) void persist(pendingData.input);
          }}
        />
      )}
    </>
  );
}

/** Página /agenda/nueva (deep link/copy-paste): monta el mismo formulario con su header. */
export function AgendaNuevaPage() {
  const search = routeApi.useSearch();
  return (
    <div className={`${layoutStyles.page} ${styles.nuevaPage}`}>
      <PageHeader
        title="Nueva cita"
        manual="agendar"
        actions={<AgendaBackLink from={search.from} className={buttonClass({ variant: "neutral" })}>Volver a la agenda</AgendaBackLink>}
      />
      <NewAppointmentForm precarga={{ fecha: search.fecha, hora: search.hora }} fromSearch={search.from} />
    </div>
  );
}
