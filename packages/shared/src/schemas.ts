import { z } from "zod";

/** Estados posibles de una cita. */
export const APPOINTMENT_STATUSES = ["pending", "completed", "cancelled"] as const;

/** Etiqueta legible en español para cada estado de cita. */
export const APPOINTMENT_STATUS_LABELS: Record<(typeof APPOINTMENT_STATUSES)[number], string> = {
  pending: "Pendiente",
  completed: "Completada",
  cancelled: "Cancelada",
};

/** Estados aceptados por `PATCH /api/appointments/:id/status` (solo se avisa desde `pending`). */
export const TARGET_STATUSES = ["completed", "cancelled"] as const;

/** Formato que emite `<input type="datetime-local">`: `AAAA-MM-DDTHH:mm`, sin segundos ni zona. */
export const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** Fecha calendario `AAAA-MM-DD` (filtro por día). */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

function existeFecha(valor: string): boolean {
  const anio = Number(valor.slice(0, 4));
  const mes = Number(valor.slice(5, 7));
  const dia = Number(valor.slice(8, 10));
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
}

/** `AAAA-MM-DDTHH:mm` y fecha real (rechaza, por ejemplo, 2027-02-30T10:00 o 25:00). */
const dateTimeLocalSchema = z
  .string()
  .regex(DATETIME_LOCAL_PATTERN, "La fecha y hora deben tener el formato AAAA-MM-DDTHH:mm")
  .refine(existeEnElCalendario, "La fecha y hora no existe en el calendario");

/** Fecha real `AAAA-MM-DD`. */
const dateSchema = z
  .string()
  .regex(DATE_PATTERN, "La fecha debe tener el formato AAAA-MM-DD")
  .refine(existeFecha, "La fecha no existe en el calendario");

/** Teléfono: 6 a 20 caracteres; dígitos con espacios/guiones y un `+` inicial opcional. */
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{4,18}[0-9]$/;

const moneySchema = z
  .number({ error: "Ingresá un monto válido (ej. 1.000,50)" })
  .min(0, "El monto no puede ser negativo")
  .refine((n) => Number.isInteger(n * 100), "El monto admite hasta 2 decimales");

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
  price: z
    .number({ error: "Ingresá un precio válido (ej. 1.000,50)" })
    .min(0, "El precio no puede ser negativo")
    .refine((n) => Number.isInteger(n * 100), "El precio admite hasta 2 decimales"),
  active: z.boolean({ error: "Indicá si el servicio está activo" }).default(true),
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
    .max(60, "La especialidad no puede superar los 60 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  active: z.boolean({ error: "Indicá si la empleada está activa" }).default(true),
});

export const createEmployeeSchema = employeeSchema.omit({ id: true });
/** Edición de empleada: los mismos campos sin `id` (viaja en la URL). */
export const updateEmployeeSchema = createEmployeeSchema;

// ------------------------------------------------------------------- clientas

export const clientSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .min(2, "El nombre de la clienta debe tener al menos 2 caracteres")
    .max(80, "El nombre de la clienta no puede superar los 80 caracteres"),
  phone: z
    .string()
    .regex(PHONE_PATTERN, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)"),
});

export const createClientSchema = clientSchema.omit({ id: true });
export const updateClientSchema = createClientSchema;

// --------------------------------------------------------------------- gastos

export const expenseSchema = z.object({
  id: z.string().min(1),
  concept: z
    .string()
    .min(2, "El concepto debe tener al menos 2 caracteres")
    .max(120, "El concepto no puede superar los 120 caracteres"),
  category: z
    .string()
    .min(2, "La categoría del gasto debe tener al menos 2 caracteres")
    .max(60, "La categoría del gasto no puede superar los 60 caracteres"),
  amount: moneySchema,
  date: dateSchema,
  /** Borrado lógico: un gasto inactivo queda registrado pero NO cuenta en caja. */
  active: z.boolean({ error: "Indicá si el gasto está activo" }).default(true),
});

export const createExpenseSchema = expenseSchema.omit({ id: true });
export const updateExpenseSchema = createExpenseSchema;

// -------------------------------------------------------------------- citas

export const appointmentStatusSchema = z.enum(APPOINTMENT_STATUSES, {
  error: "El estado de la cita debe ser pending, completed o cancelled",
});

export const updateStatusSchema = z.object({
  status: z.enum(TARGET_STATUSES, {
    error: "El nuevo estado debe ser completed o cancelled",
  }),
});

/** Cita tal como la devuelve la API. */
export const appointmentSchema = z.object({
  id: z.string().min(1),
  clientId: z.string().min(1),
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
  /** Precio cobrado en ESTA cita (snapshot ajustable). No cambia si el catálogo cambia. */
  precioCobrado: z
    .number({ error: "Ingresá un precio válido (ej. 1.000,50)" })
    .min(0, "El precio no puede ser negativo")
    .refine((n) => Number.isInteger(n * 100), "El precio admite hasta 2 decimales"),
  notes: z
    .string()
    .max(500, "Las notas no pueden superar los 500 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

/** Fecha/hora al crear: además de válida, no puede ser pasada (60 s de tolerancia). */
const newAppointmentDateTimeSchema = dateTimeLocalSchema.refine(
  (value) => Date.parse(value) >= Date.now() - 60_000,
  "La cita no puede ser en el pasado",
);

/**
 * Cuerpo de `POST /api/appointments`.
 * La clienta se crea/actualiza a demanda por nombre+teléfono.
 * `precioCobrado` es opcional: si no viene, la API usa el precio actual del servicio.
 */
export const createAppointmentSchema = z
  .object({
    /** Clienta existente: si viene, manda sobre nombre/teléfono del formulario. */
    clientId: z.string().min(1).optional(),
    clientName: z
      .string()
      .min(2, "El nombre de la clienta debe tener al menos 2 caracteres")
      .max(80, "El nombre de la clienta no puede superar los 80 caracteres")
      .optional(),
    clientPhone: z
      .string()
      .regex(PHONE_PATTERN, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)")
      .optional(),
    serviceId: z.string().min(1, "Seleccioná un servicio"),
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: newAppointmentDateTimeSchema,
  precioCobrado: z
    .number({ error: "Ingresá un precio válido (ej. 1.000,50)" })
    .min(0, "El precio no puede ser negativo")
    .refine((n) => Number.isInteger(n * 100), "El precio admite hasta 2 decimales")
    .optional(),
  notes: z
    .string()
    .max(500, "Las notas no pueden superar los 500 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.clientId) return; // clienta existente: nombre/teléfono se resuelven en la API
    if (!data.clientName || !data.clientPhone) {
      ctx.addIssue({
        code: "custom",
        path: ["clientName"],
        message: "Elegí una clienta existente o escribí nombre y teléfono para crearla",
      });
    }
  });

// ------------------------------------------------- filtros y respuesta paginada

export const appointmentFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(100, "La búsqueda no puede superar los 100 caracteres")
    .optional()
    .transform((value) => (value ? value : undefined)),
  status: appointmentStatusSchema.optional(),
  /** alias legible en URL */
  estado: appointmentStatusSchema.optional(),
  employeeId: z.string().min(1, "Seleccioná una empleada").optional(),
  category: serviceCategorySchema.optional(),
  /** alias legible en URL */
  categoria: serviceCategorySchema.optional(),
  /** día exacto AAAA-MM-DD */
  fecha: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined))
    .pipe(dateSchema.optional()),
  /** rango inclusivo por día para la vista calendario (Semana/Mes) */
  desde: dateSchema.optional(),
  hasta: dateSchema.optional(),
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

/** Vistas disponibles de la Agenda. `semana` es la predeterminada del producto. */
export const AGENDA_VIEWS = ["lista", "dia", "semana", "mes"] as const;

export const agendaViewSchema = z.enum(AGENDA_VIEWS, {
  error: "La vista debe ser lista, dia, semana o mes",
});

/** Etiqueta legible de cada vista. */
export const AGENDA_VIEW_LABELS: Record<(typeof AGENDA_VIEWS)[number], string> = {
  lista: "Lista",
  dia: "Día",
  semana: "Semana",
  mes: "Mes",
};

/**
 * Filtros tal como viven en la URL de `/agenda` [4]. Clave única por concepto
 * (sin aliases) y sin defaults: los valores vacíos se omiten de la querystring.
 * `validateSearch` (web) y `appointmentFiltersSchema` (API) validan contra los
 * mismos enums/mensajes compartidos.
 */
export const agendaSearchSchema = z.object({
  q: z.string().trim().max(100, "La búsqueda no puede superar los 100 caracteres").optional(),
  estado: appointmentStatusSchema.optional(),
  categoria: serviceCategorySchema.optional(),
  /** En vista lista: día exacto. En calendario: día ANCLA del período mostrado. */
  fecha: dateSchema.optional(),
  view: agendaViewSchema.optional(),
  // Opcional en la URL (su ausencia significa página 1); `catch` evita que un
  // valor inválido roto rompa la navegación.
  page: z.coerce.number({ error: "La página debe ser un número" }).int("La página debe ser un número entero").min(1, "La página debe ser 1 o más").optional().catch(undefined),
});

/** Filtros/vista que la página de retorno debe restaurar en /agenda [4]. */
export const agendaFromSearchSchema = z.object({
  q: z.string().max(200).optional(),
  estado: appointmentStatusSchema.optional(),
  categoria: serviceCategorySchema.optional(),
  fecha: dateSchema.optional(),
  view: agendaViewSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
}).optional();

/** Búsqueda de `/agenda/nueva`: fecha y hora precargadas cuando se entra desde un hueco del calendario; `from` = filtros de origen para volver. */
export const agendaNuevaSearchSchema = z.object({
  fecha: dateSchema.optional(),
  hora: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "La hora debe tener el formato HH:mm")
    .optional(),
  from: agendaFromSearchSchema,
});

/** Búsqueda de `/agenda/cita/$id`: lleva los filtros de origen para "Volver". */
export const agendaCitaSearchSchema = z.object({
  from: agendaFromSearchSchema,
});

/** Filtros ya validados/coaccionados desde la URL. */
export type AgendaSearch = z.output<typeof agendaSearchSchema>;

/** Convierte los filtros de la URL en la querystring que consume `GET /api/appointments`. */
export function buildAppointmentsQuery(search: AgendaSearch): string {
  const parts: string[] = [];
  if (search.q) parts.push(`q=${encodeURIComponent(search.q)}`);
  if (search.estado) parts.push(`estado=${search.estado}`);
  if (search.categoria) parts.push(`categoria=${search.categoria}`);
  if (search.fecha) parts.push(`fecha=${search.fecha}`);
  if (search.page && search.page > 1) parts.push(`page=${search.page}`);
  return parts.join("&");
}

/** Mismos filtros pero SIN `fecha` fija y SIN paginación, con rango [desde, hasta] inclusive. */
export function buildRangeQuery(
  search: Pick<AgendaSearch, "q" | "estado" | "categoria">,
  desde: string,
  hasta: string,
): string {
  const parts: string[] = [`desde=${desde}`, `hasta=${hasta}`, "limit=50"];
  if (search.q) parts.push(`q=${encodeURIComponent(search.q)}`);
  if (search.estado) parts.push(`estado=${search.estado}`);
  if (search.categoria) parts.push(`categoria=${search.categoria}`);
  return parts.join("&");
}

/** Resumen de caja calculado sobre el conjunto filtrado. */
export const appointmentSummarySchema = z.object({
  completedRevenue: z.number().min(0, "Los ingresos no pueden ser negativos"),
  countByStatus: z.record(appointmentStatusSchema, z.number().int().min(0)),
});

/** Fila de la lista anotada por la API con nombres (join de solo lectura para la tabla). */
export const listedAppointmentSchema = appointmentSchema.extend({
  serviceName: z.string(),
  employeeName: z.string(),
});

/** Respuesta de `GET /api/appointments`. */
export const pagedAppointmentsSchema = z.object({
  items: z.array(listedAppointmentSchema),
  total: z.number().int().min(0, "El total no puede ser negativo"),
  page: z.number().int().min(1, "La página debe ser 1 o más"),
  totalPages: z.number().int().min(0, "La cantidad de páginas no puede ser negativa"),
  summary: appointmentSummarySchema,
});

// ------------------------------------------------------------------- caja

export const cashSummarySchema = z.object({
  income: z.number().min(0),
  expenses: z.number().min(0),
  balance: z.number(),
});
