import { useEffect, useMemo, useState, type JSX } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { SERVICE_CATEGORY_LABELS, updateAppointmentSchemaFor, type Appointment, type Employee, type Service, type UpdateAppointmentInput } from "@belleza-clara/shared";
import { ApiError, apiFetch } from "../api/client.js";
import { useCatalog } from "../hooks/useCatalog.js";
import { formatDay } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { Field, RequiredNote } from "./Field.js";
import { Modal } from "./Modal.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { MoneyInput } from "./MoneyInput.js";
import { OverlapWarning, useOverlaps } from "./OverlapWarning.js";
import { useToast } from "./Toast.js";
import { Button } from "./ui/Button.js";
import { Actions } from "./ui/Layout.js";
import formStyles from "./ui/Form.module.css";

/** Lo que la ficha conoce de la cita a editar. */
export interface EditableAppointment {
  id: string;
  clientName: string;
  serviceId: string;
  serviceName: string;
  employeeId: string;
  employeeName: string;
  dateTime: string;
  precioCobrado: number;
  notes?: string;
}

/**
 * Fecha y hora van en dos controles y se componen a `dateTime` para validar con
 * EL MISMO schema que la API [2]. Base permisiva: así se ven todos los errores a la vez.
 */
function formSchemaFor(currentDateTime: string) {
  const schema = updateAppointmentSchemaFor(currentDateTime);
  return z
  .object({ serviceId: z.string(), employeeId: z.string(), fecha: z.string(), hora: z.string(), precioCobrado: z.number().or(z.nan()), notes: z.string() })
  .superRefine((v, ctx) => {
    const parsed = schema.safeParse({ ...v, dateTime: `${v.fecha}T${v.hora}` });
    if (parsed.success) return;
    for (const issue of parsed.error.issues) {
      const paths = issue.path[0] === "dateTime" ? [["fecha"], ["hora"]] : [issue.path];
      for (const path of paths) ctx.addIssue({ code: "custom", path, message: issue.message });
    }
  });
}
type FormValues = z.input<ReturnType<typeof formSchemaFor>>;

/** Reprogramar o corregir una cita PENDIENTE (con aviso de superposición y confirmación). */
export function EditAppointmentForm({ appointment: a, onClose }: { appointment: EditableAppointment; onClose: (saved: Appointment | null) => void }): JSX.Element {
  const { notify } = useToast();
  const services = useCatalog<Service>("/api/services/options");
  const employees = useCatalog<Employee>("/api/employees/options");
  // se puede conservar el servicio o la empleada actuales aunque se hayan dado de baja
  const serviceOptions = useMemo(() => {
    const list: Array<Pick<Service, "id" | "name" | "price"> & { category?: Service["category"] }> = [...services.items];
    if (!list.some((s) => s.id === a.serviceId)) list.push({ id: a.serviceId, name: `${a.serviceName} (inactivo)`, price: a.precioCobrado });
    return list;
  }, [services.items, a]);
  const employeeOptions = useMemo(() => {
    const list: Array<Pick<Employee, "id" | "name">> = [...employees.items];
    if (!list.some((e) => e.id === a.employeeId)) list.push({ id: a.employeeId, name: `${a.employeeName} (inactiva)` });
    return list;
  }, [employees.items, a]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchemaFor(a.dateTime)),
    defaultValues: {
      serviceId: a.serviceId, employeeId: a.employeeId, fecha: a.dateTime.slice(0, 10), hora: a.dateTime.slice(11, 16),
      precioCobrado: a.precioCobrado, notes: a.notes ?? "",
    },
  });
  const [serviceId, employeeId, fecha, hora] = form.watch(["serviceId", "employeeId", "fecha", "hora"]);
  // cambiar de servicio propone su precio de lista (se puede ajustar)
  useEffect(() => {
    if (serviceId === a.serviceId) return;
    const svc = services.items.find((s) => s.id === serviceId);
    if (svc) form.setValue("precioCobrado", svc.price);
  }, [serviceId, services.items, a.serviceId, form]);
  const overlaps = useOverlaps(employeeId, `${fecha}T${hora}`, a.id);
  const employeeName = employeeOptions.find((e) => e.id === employeeId)?.name ?? "La empleada";

  const [pending, setPending] = useState<UpdateAppointmentInput | null>(null);
  const [saving, setSaving] = useState(false);

  async function persist(input: UpdateAppointmentInput) {
    setSaving(true);
    try {
      onClose(await apiFetch<Appointment>(`/api/appointments/${a.id}`, { method: "PUT", body: input }));
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) {
          const fields: Array<keyof FormValues> = issue.path === "dateTime" ? ["fecha", "hora"] : [issue.path as keyof FormValues];
          for (const f of fields) form.setError(f, { message: issue.message });
        }
        notify("error", error.message);
      } else notify("error", "No se pudo guardar la cita.");
    } finally {
      setSaving(false);
    }
  }

  const loading = services.status === "loading" || employees.status === "loading";

  return (
    <Modal title={`Editar cita · ${a.clientName}`} onClose={() => onClose(null)}>
      <form
        className={formStyles.form}
        noValidate
        onSubmit={form.handleSubmit((v) => setPending({ serviceId: v.serviceId, employeeId: v.employeeId, dateTime: `${v.fecha}T${v.hora}`, precioCobrado: v.precioCobrado, notes: v.notes || undefined }))}
      >
        <RequiredNote />
        <Field label="Servicio" required error={form.formState.errors.serviceId?.message}>
          {({ id, describedBy, invalid }) => (
            <select id={id} aria-invalid={invalid} aria-describedby={describedBy} disabled={loading} {...form.register("serviceId")}>
              {serviceOptions.map((s) => <option key={s.id} value={s.id}>{s.name}{s.category ? ` · ${SERVICE_CATEGORY_LABELS[s.category]}` : ""}</option>)}
            </select>
          )}
        </Field>
        <Field label="Empleada" required error={form.formState.errors.employeeId?.message}>
          {({ id, describedBy, invalid }) => (
            <select id={id} aria-invalid={invalid} aria-describedby={describedBy} disabled={loading} {...form.register("employeeId")}>
              {employeeOptions.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
        </Field>
        <div className={formStyles.inlineRow}>
          <Field label="Fecha" required error={form.formState.errors.fecha?.message}>
            {({ id, describedBy, invalid }) => <input id={id} type="date" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("fecha")} />}
          </Field>
          <Field label="Hora" required error={form.formState.errors.hora?.message}>
            {({ id, describedBy, invalid }) => <input id={id} type="time" step={900} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("hora")} />}
          </Field>
        </div>
        <OverlapWarning overlaps={overlaps} employeeName={employeeName.replace(/ \(inactiva\)$/, "")} />
        <Field label="Precio cobrado" required error={form.formState.errors.precioCobrado?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller control={form.control} name="precioCobrado" render={({ field }) => (
              <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
            )} />
          )}
        </Field>
        <Field label="Notas (opcional)" error={form.formState.errors.notes?.message}>
          {({ id, describedBy, invalid }) => <textarea id={id} rows={3} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("notes")} />}
        </Field>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">Guardar cambios</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title="Confirmar cambios de la cita"
          lines={[
            ["Servicio", serviceOptions.find((s) => s.id === pending.serviceId)?.name ?? "—"],
            ["Empleada", employeeName],
            ["Fecha y hora", `${formatDay(pending.dateTime)} ${pending.dateTime.slice(11, 16)}`],
            ["Precio cobrado", formatMoney(pending.precioCobrado)],
            ...(overlaps.length ? [["Aviso", `${overlaps.length === 1 ? "Hay otra cita" : `Hay ${overlaps.length} citas`} de ${employeeName} a menos de 30 minutos`] as [string, string]] : []),
          ]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
