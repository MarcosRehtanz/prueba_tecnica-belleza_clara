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

/**
 * Teléfono: 6 a 20 caracteres EN TOTAL (el `+` cuenta); dígitos, espacios y
 * guiones, con un `+` inicial opcional. Solo espacios comunes (no tabs ni saltos).
 */
export const PHONE_PATTERN = /^(?=.{6,20}$)\+?[0-9][0-9 -]*[0-9]$/;
const PHONE_MESSAGE = "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)";
// vacío → "falta"; escrito pero inválido → explica el formato
const phoneSchema = z.string().trim().min(1, "Ingresá el teléfono de la clienta").regex(PHONE_PATTERN, PHONE_MESSAGE);

/**
 * ¿Tiene como máximo 2 decimales? No alcanza con `Number.isInteger(n * 100)`:
 * en coma flotante `19.99 * 100 === 1998.9999999999998`. Se compara contra el
 * redondeo con una tolerancia muy inferior a un centavo.
 */
export function hasAtMostTwoDecimals(n: number): boolean {
  const cents = n * 100;
  return Math.abs(Math.round(cents) - cents) < 1e-6;
}

/** Monto en pesos: número finito, ≥ 0, hasta 2 decimales. `noun` personaliza los mensajes. */
function moneyField(noun: "monto" | "precio") {
  const label = noun === "monto" ? "El monto" : "El precio";
  return z
    .number({ error: `Ingresá un ${noun} válido (ej. 1.000,50)` })
    .finite(`Ingresá un ${noun} válido (ej. 1.000,50)`)
    .min(0, `${label} no puede ser negativo`)
    .refine(hasAtMostTwoDecimals, `${label} admite hasta 2 decimales`);
}

const moneySchema = moneyField("monto");
const priceSchema = moneyField("precio");

/** Texto obligatorio: se recorta ANTES de medir (un nombre de solo espacios no pasa). */
function requiredText(min: number, max: number, minMsg: string, maxMsg: string) {
  return z.string().trim().min(min, minMsg).max(max, maxMsg);
}

// ------------------------------------------------------------ zona horaria

/**
 * Zona horaria del estudio. Cliente y API la usan para decidir "hoy" y "ahora",
 * así un servidor en UTC no rechaza citas válidas cargadas desde Argentina.
 */
export const STUDIO_TIME_ZONE = "America/Argentina/Buenos_Aires";

/** Fecha y hora actuales en la zona del estudio como `AAAA-MM-DDTHH:mm`. */
export function studioNow(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Día actual en la zona del estudio (`AAAA-MM-DD`). */
export function studioToday(at: Date = new Date()): string {
  return studioNow(at).slice(0, 10);
}

// ------------------------------------------------------------- medios de pago

/**
 * Cómo se cobró o pagó algo. Cada medio va a una "cuenta" del estudio:
 * efectivo → Caja (el cajón), transferencia → Cuenta (banco / billetera virtual).
 */
export const PAYMENT_METHODS = ["cash", "transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
};

/** Nombre de la cuenta a la que entra/sale cada medio. */
export const ACCOUNT_LABELS: Record<PaymentMethod, string> = {
  cash: "Caja",
  transfer: "Cuenta",
};

export const paymentMethodSchema = z.enum(PAYMENT_METHODS, {
  error: "El medio de pago debe ser efectivo o transferencia",
});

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
  name: requiredText(2, 60, "El nombre del servicio debe tener al menos 2 caracteres", "El nombre del servicio no puede superar los 60 caracteres"),
  price: priceSchema,
  active: z.boolean({ error: "Indicá si el servicio está activo" }).default(true),
});

export const createServiceSchema = serviceSchema.omit({ id: true });
/** Edición de servicio: los mismos campos sin `id` (viaja en la URL). */
export const updateServiceSchema = createServiceSchema;

// ------------------------------------------------------------------ empleadas

export const employeeSchema = z.object({
  id: z.string().min(1),
  name: requiredText(2, 60, "El nombre de la empleada debe tener al menos 2 caracteres", "El nombre de la empleada no puede superar los 60 caracteres"),
  /** Opcional; si se completa, 2–60 caracteres (vacío o solo espacios = sin especialidad). */
  specialty: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined))
    .pipe(
      z
        .string()
        .min(2, "La especialidad debe tener al menos 2 caracteres")
        .max(60, "La especialidad no puede superar los 60 caracteres")
        .optional(),
    ),
  /**
   * Porcentaje de lo cobrado en cada cita que le corresponde a la empleada (0–100,
   * entero). Se guarda una copia en la cita al completarla: cambiarlo después no
   * altera lo ya liquidado.
   */
  commissionPct: z
    .number({ error: "Ingresá el porcentaje de comisión (0 a 100)" })
    .int("La comisión debe ser un número entero")
    .min(0, "La comisión no puede ser negativa")
    .max(100, "La comisión no puede superar el 100 %")
    .default(0),
  active: z.boolean({ error: "Indicá si la empleada está activa" }).default(true),
});

export const createEmployeeSchema = employeeSchema.omit({ id: true });
/** Edición de empleada: los mismos campos sin `id` (viaja en la URL). */
export const updateEmployeeSchema = createEmployeeSchema;

// ------------------------------------------------------------------- clientas

export const clientSchema = z.object({
  id: z.string().min(1),
  name: requiredText(2, 80, "El nombre de la clienta debe tener al menos 2 caracteres", "El nombre de la clienta no puede superar los 80 caracteres"),
  phone: phoneSchema,
});

export const createClientSchema = clientSchema.omit({ id: true });
export const updateClientSchema = createClientSchema;

// --------------------------------------------------------------------- gastos

/**
 * Opcional en formularios: un `<select>` vacío manda `""`, que se toma como
 * "sin valor" (undefined) igual que un campo ausente.
 */
function optionalChoice<T extends z.ZodType<string>>(schema: T) {
  return schema.optional().or(z.literal("").transform(() => undefined));
}

/** Clave de una categoría de gasto: sin espacios de más y en minúsculas ("Insumos " ≡ "insumos"). */
export function expenseCategoryKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Gasto fijo (se repite cada mes: alquiler, luz, sueldos) o variable (insumos, compras). */
export const EXPENSE_KINDS = ["variable", "fixed"] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];
export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = { variable: "Variable", fixed: "Fijo" };
export const expenseKindSchema = z.enum(EXPENSE_KINDS, { error: "El tipo de gasto debe ser fijo o variable" });

/** Alta/edición de gasto. La categoría viaja por NOMBRE: la API la busca o la crea. */
export const createExpenseSchema = z.object({
  concept: requiredText(2, 120, "El concepto debe tener al menos 2 caracteres", "El concepto no puede superar los 120 caracteres"),
  category: requiredText(2, 60, "La categoría del gasto debe tener al menos 2 caracteres", "La categoría del gasto no puede superar los 60 caracteres")
    .transform((v) => v.replace(/\s+/g, " ")),
  /** Rubro del estudio al que corresponde (mismas categorías que los servicios). Opcional. */
  serviceCategory: optionalChoice(serviceCategorySchema),
  /** Empleada que hizo el gasto o a quien corresponde. Opcional. */
  employeeId: optionalChoice(z.string().min(1, "Seleccioná una empleada")),
  amount: moneySchema,
  date: dateSchema,
  kind: expenseKindSchema.default("variable"),
  /** De dónde salió la plata: efectivo (Caja) o transferencia (Cuenta). */
  paymentMethod: paymentMethodSchema.default("cash"),
  /** Borrado lógico: un gasto inactivo queda registrado pero NO cuenta en caja. */
  active: z.boolean({ error: "Indicá si el gasto está activo" }).default(true),
});
export const updateExpenseSchema = createExpenseSchema;

/** `POST /api/expenses/copy-fixed`: repite en `month` los gastos fijos del mes anterior. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
export const copyFixedExpensesSchema = z.object({
  month: z.string().regex(MONTH_PATTERN, "El mes debe tener el formato AAAA-MM"),
});

/** Mes anterior de `AAAA-MM`. */
export function previousMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

function daysInMonth(month: string): number {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
}

/** Lo mínimo de un gasto que hace falta para decidir qué fijos repetir. */
export interface FixedExpenseSource {
  id: string;
  concept: string;
  date: string;
  kind: ExpenseKind;
  active: boolean;
}

/**
 * Gastos fijos activos del mes anterior a `month` que todavía NO están cargados
 * en `month` (mismo concepto, sin importar mayúsculas). Cada uno se propone con
 * el mismo día del mes (el 31 pasa a ser el último día si el mes es más corto).
 * La usan la pantalla (vista previa) y la API (lo que efectivamente copia).
 */
export function fixedExpensesToCopy<T extends FixedExpenseSource>(expenses: readonly T[], month: string): Array<{ source: T; date: string }> {
  const prev = previousMonth(month);
  const already = new Set(
    expenses.filter((e) => e.active && e.kind === "fixed" && e.date.startsWith(month)).map((e) => expenseCategoryKey(e.concept)),
  );
  const last = daysInMonth(month);
  const seen = new Set<string>();
  const result: Array<{ source: T; date: string }> = [];
  for (const e of expenses) {
    if (!e.active || e.kind !== "fixed" || !e.date.startsWith(prev)) continue;
    const key = expenseCategoryKey(e.concept);
    if (already.has(key) || seen.has(key)) continue;
    seen.add(key);
    const day = Math.min(Number(e.date.slice(8, 10)), last);
    result.push({ source: e, date: `${month}-${String(day).padStart(2, "0")}` });
  }
  return result;
}

/** Gasto tal como lo devuelve la API: con la categoría (relación) y el nombre de la empleada. */
export const expenseSchema = z.object({
  id: z.string().min(1),
  concept: z.string(),
  categoryId: z.string().min(1),
  category: z.string(),
  serviceCategory: serviceCategorySchema.optional(),
  employeeId: z.string().optional(),
  employeeName: z.string().optional(),
  amount: z.number(),
  date: dateSchema,
  kind: expenseKindSchema,
  paymentMethod: paymentMethodSchema,
  active: z.boolean(),
});

/** Categoría de gasto (tabla propia) con cuántos gastos activos la usan. */
export const expenseCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  expensesCount: z.number().int().min(0),
});

// -------------------------------------------------------------------- citas

export const appointmentStatusSchema = z.enum(APPOINTMENT_STATUSES, {
  error: "El estado de la cita debe ser pending, completed o cancelled",
});

/**
 * Cambio de estado. Al COMPLETAR hay que decir cómo pagó la clienta (efectivo
 * → Caja, transferencia → Cuenta); al cancelar no se cobra nada.
 */
export const updateStatusSchema = z
  .object({
    status: z.enum(TARGET_STATUSES, {
      error: "El nuevo estado debe ser completed o cancelled",
    }),
    paymentMethod: paymentMethodSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "completed" && !data.paymentMethod) {
      ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "Elegí cómo pagó la clienta: efectivo o transferencia" });
    }
    if (data.status === "cancelled" && data.paymentMethod) {
      ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "Una cita cancelada no lleva medio de pago" });
    }
  });

/** Cita tal como la devuelve la API. */
export const appointmentSchema = z.object({
  id: z.string().min(1),
  clientId: z.string().min(1),
  clientName: requiredText(2, 80, "El nombre de la clienta debe tener al menos 2 caracteres", "El nombre de la clienta no puede superar los 80 caracteres"),
  clientPhone: phoneSchema,
  serviceId: z.string().min(1, "Seleccioná un servicio"),
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: dateTimeLocalSchema,
  status: appointmentStatusSchema,
  /** Precio cobrado en ESTA cita (snapshot ajustable). No cambia si el catálogo cambia. */
  precioCobrado: priceSchema,
  /** Precio de lista del servicio al reservar: la diferencia con lo cobrado es el descuento. */
  listPrice: priceSchema.optional(),
  /** Solo en citas completadas: cómo pagó la clienta. */
  paymentMethod: paymentMethodSchema.optional(),
  /** Solo en citas completadas: % de comisión de la empleada al momento de completarla. */
  commissionPct: z.number().int().min(0).max(100).optional(),
  notes: z
    .string()
    .max(500, "Las notas no pueden superar los 500 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

/**
 * Fecha/hora al crear: además de válida, no puede ser pasada. Se compara como
 * texto contra "ahora" en la zona del estudio (`AAAA-MM-DDTHH:mm` ordena igual
 * que el tiempo), así no depende de la zona del navegador ni del servidor.
 * El minuto en curso se acepta.
 */
const newAppointmentDateTimeSchema = dateTimeLocalSchema.refine(
  (value) => value >= studioNow(),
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
    clientName: requiredText(2, 80, "El nombre de la clienta debe tener al menos 2 caracteres", "El nombre de la clienta no puede superar los 80 caracteres")
      .optional(),
    clientPhone: phoneSchema
      .optional(),
    serviceId: z.string().min(1, "Seleccioná un servicio"),
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: newAppointmentDateTimeSchema,
  precioCobrado: priceSchema
    .optional(),
  notes: z
    .string()
    .max(500, "Las notas no pueden superar los 500 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.clientId) return; // clienta existente: nombre/teléfono se resuelven en la API
    // Sin clienta: el error va al campo que falta (antes caía siempre en "nombre").
    if (!data.clientName && !data.clientPhone) {
      ctx.addIssue({ code: "custom", path: ["clientName"], message: "Elegí una clienta existente o escribí nombre y teléfono para crearla" });
    } else if (data.clientPhone === undefined) {
      ctx.addIssue({ code: "custom", path: ["clientPhone"], message: "Ingresá el teléfono de la clienta" });
    } else if (data.clientName === undefined) {
      ctx.addIssue({ code: "custom", path: ["clientName"], message: "El nombre de la clienta debe tener al menos 2 caracteres" });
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
  /** Historial de una clienta (ficha de clienta). */
  clientId: z.string().min(1).optional(),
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
  // Cada campo descarta un valor inválido (`catch`) en vez de romper la
  // pantalla: `/agenda?estado=foo&view=xx` abre la agenda sin esos filtros [4].
  q: z.string().trim().max(100, "La búsqueda no puede superar los 100 caracteres").optional().catch(undefined),
  estado: appointmentStatusSchema.optional().catch(undefined),
  categoria: serviceCategorySchema.optional().catch(undefined),
  /** En vista lista: filtro de día exacto. En calendario: día ANCLA del período (no filtra). */
  fecha: dateSchema.optional().catch(undefined),
  view: agendaViewSchema.optional().catch(undefined),
  // Opcional en la URL (su ausencia significa página 1).
  page: z.coerce.number({ error: "La página debe ser un número" }).int("La página debe ser un número entero").min(1, "La página debe ser 1 o más").optional().catch(undefined),
});

/** Filtros/vista que la página de retorno debe restaurar en /agenda [4]. */
export const agendaFromSearchSchema = agendaSearchSchema.optional().catch(undefined);

/** Búsqueda de `/agenda/nueva`: fecha y hora precargadas cuando se entra desde un hueco del calendario; `from` = filtros de origen para volver. */
export const agendaNuevaSearchSchema = z.object({
  fecha: dateSchema.optional().catch(undefined),
  hora: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "La hora debe tener el formato HH:mm")
    .optional()
    .catch(undefined),
  from: agendaFromSearchSchema,
});

/** Búsqueda de `/agenda/cita/$id`: lleva los filtros de origen para "Volver". */
export const agendaCitaSearchSchema = z.object({
  from: agendaFromSearchSchema,
});

/** Tamaño de página que usa el calendario al traer un período completo (lo pagina el cliente). */
export const RANGE_PAGE_SIZE = 50;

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

/**
 * Mismos filtros pero SIN `fecha` fija, con rango [desde, hasta] inclusive.
 * Trae páginas de `RANGE_PAGE_SIZE`: el cliente recorre TODAS las páginas del
 * período, así un mes con más de 50 citas no se corta en silencio.
 */
export function buildRangeQuery(
  search: Pick<AgendaSearch, "q" | "estado" | "categoria">,
  desde: string,
  hasta: string,
): string {
  const parts: string[] = [`desde=${desde}`, `hasta=${hasta}`, `limit=${RANGE_PAGE_SIZE}`];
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

/** Ganancia de un rubro: ingresos de sus servicios completados − comisiones − gastos asignados a él. */
export const rubroSummarySchema = z.object({
  /** `null` = gastos sin rubro asignado (los ingresos siempre tienen rubro). */
  serviceCategory: serviceCategorySchema.nullable(),
  income: z.number(),
  commissions: z.number(),
  expenses: z.number(),
  balance: z.number(),
});

export const employeeSummarySchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  completedCount: z.number().int().min(0),
  income: z.number(),
  commission: z.number(),
});

export const serviceSummarySchema = z.object({
  serviceId: z.string(),
  serviceName: z.string(),
  serviceCategory: serviceCategorySchema,
  completedCount: z.number().int().min(0),
  income: z.number(),
});

const byMethodSchema = z.object({ cash: z.number(), transfer: z.number() });

/**
 * Resultado del período (`GET /api/cash/summary?desde&hasta`). "Devengado":
 * cuenta la cita por su fecha, la comisión cuando se completa (aunque todavía
 * no se le haya pagado a la empleada) y los gastos por su fecha.
 */
export const cashSummarySchema = z.object({
  /** Cobrado en citas completadas. */
  income: z.number().min(0),
  /** Comisiones de las empleadas sobre esas citas. */
  commissions: z.number().min(0),
  /** Gastos activos (fijos + variables). */
  expenses: z.number().min(0),
  /** Ganancia = ingresos − comisiones − gastos. */
  balance: z.number(),
  completedCount: z.number().int().min(0),
  /** Ingreso promedio por cita completada (0 si no hubo). */
  averageTicket: z.number().min(0),
  /** Suma de (precio de lista − cobrado) en las citas cobradas por debajo de lista. */
  discounts: z.number().min(0),
  discountedCount: z.number().int().min(0),
  cancelledCount: z.number().int().min(0),
  /** Lo que habrían cobrado las citas canceladas. */
  cancelledValue: z.number().min(0),
  /** Citas del período todavía pendientes (en el futuro: ingreso previsto; en el pasado: sin cerrar). */
  pendingCount: z.number().int().min(0),
  pendingValue: z.number().min(0),
  incomeByMethod: byMethodSchema,
  expensesByKind: z.object({ fixed: z.number(), variable: z.number() }),
  /**
   * Facturación necesaria para cubrir los gastos fijos con el margen del período
   * (fijos ÷ (1 − (comisiones + variables) ÷ ingresos)). `null` si no hubo
   * ingresos o el margen no es positivo.
   */
  breakEven: z.number().nullable(),
  byRubro: z.array(rubroSummarySchema),
  byEmployee: z.array(employeeSummarySchema),
  byService: z.array(serviceSummarySchema),
  /** Cobrado por día (solo días con citas completadas; los demás valen 0). */
  byDay: z.array(z.object({ date: dateSchema, income: z.number(), completedCount: z.number().int().min(0) })),
});

/** Rango de fechas (inclusive) de los reportes de caja: ambos opcionales. */
export const dayRangeSchema = z.object({
  desde: dateSchema.optional(),
  hasta: dateSchema.optional(),
});

// --------------------------------------------------------------- comisiones

/** Pago de comisión a una empleada: sale de Caja (efectivo) o de Cuenta (transferencia). */
export const createCommissionPaymentSchema = z.object({
  employeeId: z.string({ error: "Seleccioná una empleada" }).min(1, "Seleccioná una empleada"),
  amount: moneySchema.refine((v) => v > 0, "El monto debe ser mayor a cero"),
  date: dateSchema,
  paymentMethod: paymentMethodSchema,
  notes: z
    .string()
    .max(200, "La nota no puede superar los 200 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

export const commissionPaymentSchema = z.object({
  id: z.string().min(1),
  employeeId: z.string().min(1),
  employeeName: z.string(),
  amount: z.number(),
  date: dateSchema,
  paymentMethod: paymentMethodSchema,
  notes: z.string().optional(),
  /** Anulado = no cuenta (baja lógica, como los gastos). */
  active: z.boolean(),
});

/** Liquidación de una empleada en el período, más su saldo acumulado. */
export const commissionLineSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  active: z.boolean(),
  /** % actual (las citas ya completadas conservan el suyo). */
  commissionPct: z.number(),
  completedCount: z.number().int().min(0),
  income: z.number(),
  /** Comisión generada en el período. */
  commission: z.number(),
  /** Pagado en el período. */
  paid: z.number(),
  /** Lo que se le debe HOY: toda la comisión generada − todo lo pagado (negativo = adelanto). */
  owed: z.number(),
});

export const commissionReportSchema = z.object({
  lines: z.array(commissionLineSchema),
  totals: z.object({ income: z.number(), commission: z.number(), paid: z.number(), owed: z.number() }),
});

// ------------------------------------------------------------ caja y cuenta

/**
 * Arqueo (Caja) o conciliación (Cuenta): se cuenta lo que hay y se registra.
 * La diferencia con lo esperado queda como ajuste, así el saldo pasa a ser lo
 * contado. El primer arqueo funciona como saldo inicial.
 */
export const createBalanceCheckSchema = z.object({
  account: paymentMethodSchema,
  counted: moneySchema,
  notes: z
    .string()
    .max(200, "La nota no puede superar los 200 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

export const balanceCheckSchema = z.object({
  id: z.string().min(1),
  account: paymentMethodSchema,
  date: dateSchema,
  /** Momento exacto (ISO): ordena varios arqueos del mismo día. */
  createdAt: z.string(),
  expected: z.number(),
  counted: z.number(),
  /** contado − esperado (positivo = sobraba, negativo = faltaba). */
  difference: z.number(),
  notes: z.string().optional(),
});

export const accountBalanceSchema = z.object({
  account: paymentMethodSchema,
  balance: z.number(),
  lastCheck: balanceCheckSchema.optional(),
});

export const accountBalancesSchema = z.object({
  cash: accountBalanceSchema,
  transfer: accountBalanceSchema,
});

export const MOVEMENT_KINDS = ["income", "expense", "commission", "adjustment", "withdrawal", "transfer"] as const;
export const MOVEMENT_KIND_LABELS: Record<(typeof MOVEMENT_KINDS)[number], string> = {
  income: "Cobro",
  expense: "Gasto",
  commission: "Pago de comisión",
  adjustment: "Ajuste por arqueo",
  withdrawal: "Retiro de la dueña",
  transfer: "Entre Caja y Cuenta",
};

/** Entrada o salida de plata de Caja o Cuenta (monto con signo). */
export const cashMovementSchema = z.object({
  id: z.string(),
  kind: z.enum(MOVEMENT_KINDS),
  date: dateSchema,
  /** `HH:mm` si se conoce (cobros: hora de la cita). */
  time: z.string().optional(),
  description: z.string(),
  account: paymentMethodSchema,
  /** Positivo = entra, negativo = sale. */
  amount: z.number(),
  /** Retiros y transferencias: id del registro, para poder anularlo. */
  transferId: z.string().optional(),
});

// ------------------------------------------- retiros y transferencias

/**
 * Plata que se mueve sin ser ingreso ni gasto del negocio: la dueña retira
 * (sale de Caja o Cuenta) o se pasa entre cuentas (depositar el efectivo en el
 * banco, o sacar del banco para el cajón). No cambia la ganancia, sí los saldos.
 */
export const CASH_TRANSFER_KINDS = ["withdrawal", "transfer"] as const;
export type CashTransferKind = (typeof CASH_TRANSFER_KINDS)[number];
export const CASH_TRANSFER_KIND_LABELS: Record<CashTransferKind, string> = {
  withdrawal: "Retiro de la dueña",
  transfer: "Mover entre Caja y Cuenta",
};

export const createCashTransferSchema = z
  .object({
    kind: z.enum(CASH_TRANSFER_KINDS, { error: "El tipo debe ser retiro o movimiento entre cuentas" }),
    /** De dónde sale la plata. */
    from: paymentMethodSchema,
    /** Solo en movimientos entre cuentas: a dónde entra. */
    to: paymentMethodSchema.optional(),
    amount: moneySchema.refine((v) => v > 0, "El monto debe ser mayor a cero"),
    date: dateSchema,
    notes: z
      .string()
      .max(200, "La nota no puede superar los 200 caracteres")
      .optional()
      .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "transfer" && !data.to) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "Elegí a qué cuenta entra la plata" });
    }
    if (data.kind === "transfer" && data.to && data.to === data.from) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "La cuenta de destino tiene que ser distinta de la de origen" });
    }
  });

export const cashTransferSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(CASH_TRANSFER_KINDS),
  from: paymentMethodSchema,
  to: paymentMethodSchema.optional(),
  amount: z.number(),
  date: dateSchema,
  notes: z.string().optional(),
  active: z.boolean(),
});

// --------------------------------------------------------- pantalla de Caja

export const CASH_PERIODS = ["dia", "semana", "mes", "rango"] as const;
export type CashPeriod = (typeof CASH_PERIODS)[number];
export const CASH_PERIOD_LABELS: Record<CashPeriod, string> = { dia: "Día", semana: "Semana", mes: "Mes", rango: "Rango" };

/**
 * Búsqueda de `/caja/*`: período y día ancla viven en la URL (compartible,
 * atrás/adelante). Valores inválidos se descartan como en la agenda.
 */
export const cajaSearchSchema = z.object({
  periodo: z.enum(CASH_PERIODS).optional().catch(undefined),
  /** Día ancla (día / semana / mes que lo contiene). */
  fecha: dateSchema.optional().catch(undefined),
  /** Solo con periodo=rango. */
  desde: dateSchema.optional().catch(undefined),
  hasta: dateSchema.optional().catch(undefined),
  /** Página de la lista de la pestaña (gastos, movimientos, pagos). */
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  /** Búsqueda de gastos por concepto o categoría. */
  q: z.string().trim().max(100).optional().catch(undefined),
  /** Movimientos: solo Caja o solo Cuenta. */
  cuenta: paymentMethodSchema.optional().catch(undefined),
});
export type CajaSearch = z.output<typeof cajaSearchSchema>;

// ----------------------------------------------------------- paginado (API)

/**
 * Página y tamaño de página de cualquier listado: llegan como texto en la
 * querystring (se coaccionan) y se validan con los mismos mensajes que la agenda.
 */
function pageParams(defaultLimit: number) {
  return {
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
      .default(defaultLimit),
  };
}

/** Texto de búsqueda opcional (vacío = sin filtro). */
const searchText = z
  .string()
  .trim()
  .max(100, "La búsqueda no puede superar los 100 caracteres")
  .optional()
  .transform((v) => (v ? v : undefined));

/** Tamaños de página de cada listado (la web y la API usan los mismos). */
export const PAGE_SIZES = { clients: 10, services: 10, employees: 9, expenses: 10, movements: 15, payments: 10, clientSearch: 8 } as const;

export const clientsQuerySchema = z.object({ q: searchText, ...pageParams(PAGE_SIZES.clients) });
export const servicesQuerySchema = z.object({ q: searchText, ...pageParams(PAGE_SIZES.services) });
export const employeesQuerySchema = z.object({ ...pageParams(PAGE_SIZES.employees) });
export const expensesQuerySchema = z.object({ q: searchText, desde: dateSchema.optional(), hasta: dateSchema.optional(), ...pageParams(PAGE_SIZES.expenses) });
export const movementsQuerySchema = z.object({
  desde: dateSchema.optional(),
  hasta: dateSchema.optional(),
  /** Solo Caja (efectivo) o solo Cuenta (transferencias). */
  account: paymentMethodSchema.optional(),
  ...pageParams(PAGE_SIZES.movements),
});
export const paymentsQuerySchema = z.object({ desde: dateSchema.optional(), hasta: dateSchema.optional(), ...pageParams(PAGE_SIZES.payments) });

/** Respuesta paginada genérica: `items` de la página + totales del conjunto filtrado. */
export function pagedSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    totalPages: z.number().int().min(1),
  });
}

/** Clienta con su historial (pantalla Clientas). */
export const clientWithStatsSchema = clientSchema.extend({
  appointmentsCount: z.number().int().min(0),
  lastVisit: z.string().optional(),
  totalCompleted: z.number(),
});

/** Resumen de TODA la cartera (no de la página). */
export const clientsSummarySchema = z.object({
  total: z.number().int().min(0),
  withVisits: z.number().int().min(0),
  appointments: z.number().int().min(0),
  billed: z.number(),
});

/** Totales de los gastos del filtro (no de la página). */
export const expensesSummarySchema = z.object({
  count: z.number().int().min(0),
  total: z.number(),
  fixed: z.number(),
  variable: z.number(),
  cash: z.number(),
  transfer: z.number(),
});

/** Entradas y salidas por cuenta del período (no de la página). */
export const movementsSummarySchema = z.object({
  cash: z.object({ in: z.number(), out: z.number() }),
  transfer: z.object({ in: z.number(), out: z.number() }),
});

// ------------------------------------------------ búsquedas en la URL (web)

const urlPage = z.coerce.number().int().min(1).optional().catch(undefined);
const urlQ = z.string().trim().max(100).optional().catch(undefined);

/** `/clientas?q=&page=` */
export const clientasSearchSchema = z.object({ q: urlQ, page: urlPage });
/** `/servicios?q=&page=` */
export const serviciosSearchSchema = z.object({ q: urlQ, page: urlPage });
/** `/empleadas?page=` */
export const empleadasSearchSchema = z.object({ page: urlPage });

// ------------------------------------------------- edición de citas (F17)

/**
 * Reprogramar o corregir una cita PENDIENTE: servicio, empleada, fecha y hora,
 * precio y notas. La clienta no se cambia (se cancela y se crea otra). La
 * nueva fecha y hora no puede ser pasada, igual que al crear.
 */
export const updateAppointmentSchema = z.object({
  serviceId: z.string().min(1, "Seleccioná un servicio"),
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: dateTimeLocalSchema,
  precioCobrado: priceSchema,
  notes: z
    .string()
    .max(500, "Las notas no pueden superar los 500 caracteres")
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

/**
 * Edición de UNA cita concreta: la fecha nueva no puede ser pasada, salvo que
 * sea la que ya tenía. Así una cita pendiente cuya hora ya pasó se puede
 * corregir (servicio, precio, notas) sin obligar a moverla al futuro.
 * La usan el formulario y la API (que conoce la fecha guardada) [2].
 */
export function updateAppointmentSchemaFor(currentDateTime: string) {
  return updateAppointmentSchema.extend({
    dateTime: dateTimeLocalSchema.refine(
      (value) => value === currentDateTime || value >= studioNow(),
      "La cita no puede ser en el pasado",
    ),
  });
}

/** Corregir el medio de pago de una cita completada. */
export const updatePaymentSchema = z.object({ paymentMethod: paymentMethodSchema });

/**
 * Una cita se puede completar si es de hoy o de un día anterior (en la zona
 * del estudio): una futura todavía no ocurrió y su comisión no debe contar.
 */
export function canComplete(dateTime: string, today: string = studioToday()): boolean {
  return dateTime.slice(0, 10) <= today;
}
export const FUTURE_COMPLETION_MESSAGE = "Solo se puede completar una cita de hoy o de días anteriores.";

/** Dos citas de la misma empleada a menos de estos minutos se avisan como superpuestas. */
export const OVERLAP_WINDOW_MIN = 30;

export const conflictsQuerySchema = z.object({
  employeeId: z.string().min(1, "Seleccioná una empleada"),
  dateTime: dateTimeLocalSchema,
  /** Al editar: la propia cita no cuenta. */
  excludeId: z.string().min(1).optional(),
});
