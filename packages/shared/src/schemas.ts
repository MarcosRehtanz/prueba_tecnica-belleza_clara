import { z } from "zod";

/** Estados posibles de una cita. */
export const APPOINTMENT_STATUSES = ["pending", "completed", "cancelled"] as const;

/** Estados aceptados por `PATCH /api/appointments/:id/status` (solo se avisa desde `pending`). */
export const TARGET_STATUSES = ["completed", "cancelled"] as const;

/** Formato que emite `<input type="datetime-local">`: `AAAA-MM-DDTHH:mm`, sin segundos ni zona. */
export const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * `V8` desborda fechas inexistentes (`2027-02-30` lo toma como 2 de marzo),
 * así que se valida haciendo round-trip de los campos contra el calendario real.
 */
function existeEnElCalendario(valor: string): boolean {
  const anio = Number(valor.slice(0, 4));
  const mes = Number(valor.slice(5, 7));
  const dia = Number(valor.slice(8, 10));
  const hora = Number(valor.slice(11, 13));
  const minuto = Number(valor.slice(14, 16));
  if (hora > 23 || minuto > 59) return false;
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
}

/** `AAAA-MM-DDTHH:mm` y fecha real (rechaza, por ejemplo, 2027-02-30T10:00 o 25:00). */
const dateTimeLocalSchema = z
  .string()
  .regex(DATETIME_LOCAL_PATTERN, "La fecha y hora deben tener el formato AAAA-MM-DDTHH:mm")
  .refine(existeEnElCalendario, "La fecha y hora no existe en el calendario");

/** Teléfono: 6 a 20 caracteres; dígitos con espacios/guiones y un `+` inicial opcional. */
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{4,18}[0-9]$/;

// ------------------------------------------------------------------ servicios

/** Categorías de servicio del estudio (enum cerrado, filtrable en agenda). */
export const SERVICE_CATEGORIES = ["PELO", "UNAS", "FACIALES", "DEPILACION", "MAQUILLAJE", "CORPORAL"] as const;

/** Etiqueta legible en español para cada categoría. */
export const SERVICE_CATEGORY_LABELS: Record<(typeof SERVICE_CATEGORIES)[number], string> = {
  PELO: "Cabello",
  UNAS: "Uñas",
  FACIALES: "Faciales",
  DEPILACION: "Depilación",
  MAQUILLAJE: "Maquillaje",
  CORPORAL: "Corporal",
};

export const serviceCategorySchema = z.enum(SERVICE_CATEGORIES, {
  error: "La categoría debe ser Cabello, Uñas, Faciales, Depilación, Maquillaje o Corporal",
});

export const serviceSchema = z.object({
  id: z.string().min(1),
  category: serviceCategorySchema,
  name: z
    .string()
    .min(2, "El nombre del servicio debe tener al menos 2 caracteres")
    .max(60, "El nombre del servicio no puede superar los 60 caracteres"),
  durationMin: z
    .number({ error: "La duración debe expresarse en minutos" })
    .int("La duración debe ser una cantidad entera de minutos")
    .min(5, "La duración mínima es de 5 minutos")
    .max(480, "La duración máxima es de 480 minutos (8 horas)"),
  price: z
    .number({ error: "Ingresá un precio válido (ej. 1.000,50)" })
    .min(0, "El precio no puede ser negativo")
    .refine((n) => Number.isInteger(n * 100), "El precio admite hasta 2 decimales"),
});

export const createServiceSchema = serviceSchema.omit({ id: true });

/** Edición de servicio: los mismos campos sin `id` (viaja en la URL). */
export const updateServiceSchema = createServiceSchema;

// ------------------------------------------------------------------ empleadas

export const employeeSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .min(2, "El nombre de la empleada debe tener al menos 2 caracteres")
    .max(60, "El nombre de la empleada no puede superar los 60 caracteres"),
  specialty: z
    .string()
    .min(2, "La especialidad debe tener al menos 2 caracteres")
    .max(60, "La especialidad no puede superar los 60 caracteres"),
});

export const createEmployeeSchema = employeeSchema.omit({ id: true });

/** Edición de empleada: los mismos campos sin `id` (viaja en la URL). */
export const updateEmployeeSchema = createEmployeeSchema;

// -------------------------------------------------------------------- citas

export const appointmentStatusSchema = z.enum(APPOINTMENT_STATUSES, {
  error: "El estado de la cita debe ser pending, completed o cancelled",
});

export const updateStatusSchema = z.object({
  status: z.enum(TARGET_STATUSES, {
    error: "El nuevo estado debe ser completed o cancelled",
  }),
});

/** Cita tal como la devuelve la API (incluye citas pasadas). */
export const appointmentSchema = z.object({
  id: z.string().min(1),
  clientName: z
    .string()
    .min(2, "El nombre de la clienta debe tener al menos 2 caracteres")
    .max(80, "El nombre de la clienta no puede superar los 80 caracteres"),
  clientPhone: z
    .string()
    .regex(PHONE_PATTERN, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)"),
  serviceId: z.string().min(1, "Seleccioná un servicio"),
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: dateTimeLocalSchema,
  status: appointmentStatusSchema,
  priceSnapshot: z
    .number({ error: "El precio snapshot debe ser un número" })
    .min(0, "El precio snapshot no puede ser negativo"),
  notes: z.string().max(500, "Las notas no pueden superar los 500 caracteres").optional(),
});

/** Fecha/hora al crear: además de válida, no puede ser pasada (60 s de tolerancia). */
const newAppointmentDateTimeSchema = dateTimeLocalSchema.refine(
  (value) => Date.parse(value) >= Date.now() - 60_000,
  "La cita no puede ser en el pasado",
);

/** Cuerpo de `POST /api/appointments` = lo que envía el formulario. */
export const createAppointmentSchema = appointmentSchema
  .omit({ id: true, status: true, priceSnapshot: true, dateTime: true })
  .extend({ dateTime: newAppointmentDateTimeSchema });

// ------------------------------------------------- filtros y respuesta paginada

export const appointmentFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(100, "La búsqueda no puede superar los 100 caracteres")
    .optional()
    .transform((value) => (value ? value : undefined)),
  status: appointmentStatusSchema.optional(),
  employeeId: z.string().min(1, "Seleccioná una empleada").optional(),
  category: serviceCategorySchema.optional(),
  page: z
    .coerce.number({ error: "La página debe ser un número" })
    .int("La página debe ser un número entero")
    .min(1, "La página debe ser 1 o más")
    .default(1),
  limit: z
    .coerce.number({ error: "La cantidad por página debe ser un número" })
    .int("La cantidad por página debe ser un número entero")
    .min(1, "La cantidad por página debe ser 1 o más")
    .max(50, "La cantidad por página no puede superar 50")
    .default(10),
});

/** Resumen de caja calculado sobre el conjunto filtrado. */
export const appointmentSummarySchema = z.object({
  completedRevenue: z.number().min(0, "Los ingresos no pueden ser negativos"),
  countByStatus: z.record(appointmentStatusSchema, z.number().int().min(0)),
});

/** Respuesta de `GET /api/appointments`. */
export const pagedAppointmentsSchema = z.object({
  items: z.array(appointmentSchema),
  total: z.number().int().min(0, "El total no puede ser negativo"),
  page: z.number().int().min(1, "La página debe ser 1 o más"),
  totalPages: z.number().int().min(0, "La cantidad de páginas no puede ser negativa"),
  summary: appointmentSummarySchema,
});
