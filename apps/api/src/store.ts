import { readFileSync } from "node:fs";
import {
  studioToday,
  type AccountBalances,
  type BalanceCheck,
  type CashMovement,
  type CommissionPayment,
  type CommissionReport,
  type CashTransfer,
  type CashTransferInput,
  type ClientsQuery,
  type ClientsSummary,
  type EmployeesQuery,
  type ExpensesPage,
  type ExpensesQuery,
  type MovementsPage,
  type MovementsQuery,
  type Paged,
  type PaymentsQuery,
  type ServicesQuery,
  type ExpenseKind,
  type PaymentMethod,
  type Appointment,
  type AppointmentStatus,
  type AppointmentSummary,
  type CashSummary,
  type Client,
  type Employee,
  type Expense,
  type ExpenseCategory,
  type ListedAppointment,
  type Service,
  type ServiceCategory,
} from "@belleza-clara/shared";

// ------------------------------------------------------------------ contrato

/** Filtros de la agenda ya validados (los arma la ruta desde `appointmentFiltersSchema`). */
export interface AppointmentQuery {
  q?: string;
  status?: AppointmentStatus;
  employeeId?: string;
  clientId?: string;
  category?: ServiceCategory;
  /** Día exacto `AAAA-MM-DD`. */
  fecha?: string;
  /** Rango inclusivo por día (vista calendario). */
  desde?: string;
  hasta?: string;
  page: number;
  limit: number;
}

/** Página de citas + resumen calculado sobre TODO el conjunto filtrado. */
export interface AppointmentPage {
  items: ListedAppointment[];
  total: number;
  page: number;
  totalPages: number;
  summary: AppointmentSummary;
}

/** Ficha de una cita con los nombres del servicio y la empleada. */
export type AppointmentDetail = ListedAppointment & { serviceCategory: ServiceCategory | null };

/** Clienta con su historial agregado (pantalla Clientas). */
export interface ClientWithStats extends Client {
  appointmentsCount: number;
  lastVisit?: string;
  totalCompleted: number;
}

/** Resultado de un cambio de estado atómico (solo desde `pending`). */
export type StatusTransition =
  | { ok: true; appointment: Appointment }
  | { ok: false; reason: "not_found" | "conflict" };

export type NewAppointment = Omit<Appointment, "id" | "status">;

/** Campos editables de una cita pendiente. */
export interface AppointmentEdit {
  serviceId: string;
  employeeId: string;
  dateTime: string;
  precioCobrado: number;
  listPrice: number;
  notes?: string;
}

/** Gasto a guardar: la categoría va por nombre (se busca o se crea en la tabla de categorías). */
export interface NewExpense {
  concept: string;
  category: string;
  serviceCategory?: ServiceCategory;
  employeeId?: string;
  amount: number;
  date: string;
  kind: ExpenseKind;
  paymentMethod: PaymentMethod;
  active: boolean;
}

/** Rango inclusivo por día (`AAAA-MM-DD`); sin límites = todo el historial. */
export interface DayRange {
  desde?: string;
  hasta?: string;
}

export interface NewCommissionPayment {
  employeeId: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  notes?: string;
}

/**
 * Acceso a datos de la API. Las rutas solo conocen esta interfaz: la
 * implementación (`SqliteStore`) puede cambiarse sin tocarlas.
 */
export interface Store {
  listServices(): Service[];
  /** Página de servicios (búsqueda por nombre), en el orden de carga. */
  queryServices(query: ServicesQuery): Paged<Service>;
  getService(id: string): Service | undefined;
  addService(input: Omit<Service, "id">): Service;
  updateService(id: string, input: Omit<Service, "id">): Service | undefined;

  listEmployees(): Employee[];
  queryEmployees(query: EmployeesQuery): Paged<Employee>;
  getEmployee(id: string): Employee | undefined;
  addEmployee(input: Omit<Employee, "id">): Employee;
  updateEmployee(id: string, input: Omit<Employee, "id">): Employee | undefined;

  listClientsWithStats(): ClientWithStats[];
  getClientWithStats(id: string): ClientWithStats | undefined;
  /** Página de clientas con su historial; búsqueda por nombre o teléfono. */
  queryClients(query: ClientsQuery): Paged<ClientWithStats>;
  /** Totales de toda la cartera (tarjetas de Clientas). */
  clientsSummary(): ClientsSummary;
  getClient(id: string): Client | undefined;
  /** Clienta cuyo teléfono normalizado coincide (sin espacios ni guiones). */
  findClientByPhone(phone: string): Client | undefined;
  /** Lanza `ConstraintError("unique", "phone")` si el teléfono ya existe. */
  addClient(input: Omit<Client, "id">): Client;
  updateClient(id: string, input: Omit<Client, "id">): Client | undefined;

  /** Gastos ordenados por fecha descendente (incluye los dados de baja), opcionalmente de un rango. */
  listExpenses(range?: DayRange): Expense[];
  getExpense(id: string): Expense | undefined;
  addExpense(input: NewExpense): Expense;
  updateExpense(id: string, input: NewExpense): Expense | undefined;
  /** Baja lógica: deja de contar en caja pero queda registrado. */
  deactivateExpense(id: string): Expense | undefined;
  /** Categorías de gasto existentes (para sugerir al cargar) con su uso. */
  listExpenseCategories(): ExpenseCategory[];
  /** Página de gastos del período (búsqueda por concepto o categoría) con los totales del filtro. */
  queryExpenses(query: ExpensesQuery): ExpensesPage;
  /** Repite en `month` (AAAA-MM) los gastos fijos del mes anterior que falten. Devuelve los creados. */
  copyFixedExpenses(month: string): Expense[];

  queryAppointments(query: AppointmentQuery): AppointmentPage;
  getAppointment(id: string): AppointmentDetail | undefined;
  addAppointment(input: NewAppointment): Appointment;
  /**
   * `pending` → `to` en una sola operación: dos pedidos simultáneos no pueden pisarse.
   * Al completar guarda el medio de pago y el % de comisión actual de la empleada.
   */
  transitionAppointmentStatus(id: string, to: Exclude<AppointmentStatus, "pending">, paymentMethod?: PaymentMethod): StatusTransition;
  /** Reprograma o corrige una cita PENDIENTE (condicionado al estado: sin pisar un cambio concurrente). */
  updateAppointment(id: string, input: AppointmentEdit): StatusTransition;
  /** Completada o cancelada → pendiente: borra medio de pago y comisión. */
  reopenAppointment(id: string): StatusTransition;
  /** Corrige el medio de pago de una cita COMPLETADA. */
  updatePaymentMethod(id: string, paymentMethod: PaymentMethod): StatusTransition;
  /** Citas no canceladas de la empleada a menos de `windowMin` minutos de `dateTime`. */
  findConflicts(employeeId: string, dateTime: string, windowMin: number, excludeId?: string): ListedAppointment[];

  /** Resultado del período: ingresos − comisiones − gastos, con sus desgloses. */
  cashSummary(range: { fecha?: string; desde?: string; hasta?: string }): CashSummary;

  /** Liquidación de comisiones del período por empleada, con el saldo acumulado a pagar. */
  commissionReport(range: DayRange): CommissionReport;
  listCommissionPayments(range?: DayRange): CommissionPayment[];
  queryCommissionPayments(query: PaymentsQuery): Paged<CommissionPayment>;
  getCommissionPayment(id: string): CommissionPayment | undefined;
  addCommissionPayment(input: NewCommissionPayment): CommissionPayment;
  /** Anula un pago (baja lógica). */
  deactivateCommissionPayment(id: string): CommissionPayment | undefined;

  /** Saldo de Caja (efectivo) y Cuenta (transferencias) al día `today`, con su último arqueo. */
  accountBalances(today: string): AccountBalances;
  /** Registra un arqueo: guarda lo esperado en este momento y lo contado (la diferencia ajusta el saldo). */
  addBalanceCheck(input: { account: PaymentMethod; counted: number; notes?: string; date: string }): BalanceCheck;
  addCashTransfer(input: CashTransferInput): CashTransfer;
  /** Anula un retiro o movimiento entre cuentas (baja lógica). */
  deactivateCashTransfer(id: string): CashTransfer | undefined;
  /** Entradas y salidas de Caja y Cuenta en el período (más recientes primero). */
  cashMovements(range: DayRange): CashMovement[];
  /** Página de movimientos (opcionalmente de una sola cuenta) + entradas/salidas por cuenta del período. */
  queryMovements(query: MovementsQuery): MovementsPage;

  /** Ejecuta `fn` en una transacción: todo o nada. */
  transaction<T>(fn: () => T): T;
  close(): void;
}

/**
 * Violación de una regla de integridad de la base (único, clave foránea, CHECK).
 * El manejador central la traduce a 409 con el formato estándar.
 */
export class ConstraintError extends Error {
  constructor(
    readonly kind: "unique" | "foreign_key" | "check",
    readonly field?: string,
  ) {
    super(kind === "unique" ? "Ya existe un registro con ese dato." : "Los datos violan una regla de integridad.");
    this.name = "ConstraintError";
  }
}

/** Teléfono sin espacios ni guiones: identifica a la clienta. */
export function normPhone(phone: string): string {
  return phone.replace(/[\s-]/g, "");
}

// --------------------------------------------------------------------- seed

/** Datos tal como los guarda `seed.json`: fechas en offsets de días contra "hoy". */
interface SeedService { id: string; name: string; price: number; category: Service["category"]; active: boolean }
interface SeedEmployee { id: string; name: string; specialty?: string; commissionPct?: number; active: boolean }
interface SeedClient { id: string; name: string; phone: string }
interface SeedExpense {
  id: string; concept: string; category: string; amount: number; dayOffset: number;
  serviceCategory?: ServiceCategory; employeeId?: string; kind?: ExpenseKind; paymentMethod?: PaymentMethod;
}
interface SeedCommissionPayment { id: string; employeeId: string; amount: number; dayOffset: number; paymentMethod: PaymentMethod; notes?: string }
/** Arqueo: `counted` fija el saldo (saldo inicial); `difference` = contado − esperado (lo calcula la importación). */
interface SeedBalanceCheck { id: string; account: PaymentMethod; counted?: number; difference?: number; dayOffset: number; notes?: string }
interface SeedCashTransfer { id: string; kind: "withdrawal" | "transfer"; from: PaymentMethod; to?: PaymentMethod; amount: number; dayOffset: number; notes?: string }
interface SeedAppointment {
  id: string; clientId: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; minute?: number; status: Appointment["status"]; precioCobrado: number; listPrice?: number;
  paymentMethod?: PaymentMethod; notes?: string;
}
interface SeedFile {
  services: SeedService[];
  employees: SeedEmployee[];
  clients: SeedClient[];
  appointments: SeedAppointment[];
  expenses: SeedExpense[];
  commissionPayments?: SeedCommissionPayment[];
  /** Arqueos: el inicial fija el saldo; los demás registran una diferencia. */
  balanceChecks?: SeedBalanceCheck[];
  /** Retiros de la dueña y pases entre Caja y Cuenta. */
  cashTransfers?: SeedCashTransfer[];
}

/** Datos listos para insertar (fechas reales). */
export interface DataSet {
  services: Service[];
  employees: Employee[];
  clients: Client[];
  expenses: Array<NewExpense & { id: string }>;
  appointments: Appointment[];
  commissionPayments?: Array<NewCommissionPayment & { id: string }>;
  balanceChecks?: Array<{ id: string; account: PaymentMethod; counted?: number; difference?: number; date: string; notes?: string }>;
  cashTransfers?: Array<{ id: string; kind: "withdrawal" | "transfer"; from: PaymentMethod; to?: PaymentMethod; amount: number; date: string; notes?: string }>;
}

/**
 * Las fechas del seed son offsets de días contra HOY EN LA ZONA DEL ESTUDIO
 * (no la del servidor): un proceso en UTC genera la misma demo que uno en Argentina.
 */
function shiftDayKey(dayKey: string, dayOffset: number): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dayOffset);
  return d.toISOString().slice(0, 10);
}

/** Lee `seed.json` y expande sus offsets contra hoy: la demo siempre está viva. */
export function loadSeed(seedPath: string, today: string = studioToday()): DataSet {
  const seed = JSON.parse(readFileSync(seedPath, "utf8")) as SeedFile;
  return {
    services: seed.services.map((s) => ({ ...s })),
    employees: seed.employees.map((e) => ({ id: e.id, name: e.name, specialty: e.specialty, commissionPct: e.commissionPct ?? 0, active: e.active })),
    clients: seed.clients.map((c) => ({ ...c })),
    expenses: seed.expenses.map((e) => ({
      id: e.id, concept: e.concept, category: e.category, serviceCategory: e.serviceCategory, employeeId: e.employeeId,
      amount: e.amount, date: shiftDayKey(today, e.dayOffset), kind: e.kind ?? "variable", paymentMethod: e.paymentMethod ?? "cash", active: true,
    })),
    appointments: seed.appointments.map((a) => ({
      id: a.id,
      clientId: a.clientId,
      clientName: a.clientName,
      clientPhone: a.clientPhone,
      serviceId: a.serviceId,
      employeeId: a.employeeId,
      dateTime: `${shiftDayKey(today, a.dayOffset)}T${String(a.hour).padStart(2, "0")}:${String(a.minute ?? 0).padStart(2, "0")}`,
      status: a.status,
      precioCobrado: a.precioCobrado,
      listPrice: a.listPrice,
      // la comisión la completa la importación con el % de la empleada
      paymentMethod: a.status === "completed" ? (a.paymentMethod ?? "cash") : undefined,
      notes: a.notes,
    })),
    commissionPayments: (seed.commissionPayments ?? []).map((p) => ({
      id: p.id, employeeId: p.employeeId, amount: p.amount, date: shiftDayKey(today, p.dayOffset), paymentMethod: p.paymentMethod, notes: p.notes,
    })),
    balanceChecks: (seed.balanceChecks ?? []).map((c) => ({ id: c.id, account: c.account, counted: c.counted, difference: c.difference, date: shiftDayKey(today, c.dayOffset), notes: c.notes })),
    cashTransfers: (seed.cashTransfers ?? []).map((t) => ({ id: t.id, kind: t.kind, from: t.from, to: t.to, amount: t.amount, date: shiftDayKey(today, t.dayOffset), notes: t.notes })),
  };
}

/**
 * Lee el `db.json` de la versión anterior (persistencia en archivo JSON) para
 * migrarlo una sola vez a la base. Devuelve `null` si no existe o está roto.
 */
export function loadLegacyJson(path: string): DataSet | null {
  try {
    const data = JSON.parse(readFileSync(path, "utf8")) as Partial<DataSet>;
    const { services, employees, clients, expenses, appointments } = data;
    if (!Array.isArray(services) || !Array.isArray(employees) || !Array.isArray(clients) || !Array.isArray(expenses) || !Array.isArray(appointments)) {
      return null;
    }
    // el db.json viejo no tenía rubro ni empleada en los gastos: quedan vacíos
    return {
      services,
      employees: employees.map((e) => ({ ...e, commissionPct: e.commissionPct ?? 0 })),
      clients,
      // el db.json viejo no sabía cómo se cobró: lo completado se toma como efectivo
      appointments: appointments.map((a) => ({ ...a, paymentMethod: a.status === "completed" ? (a.paymentMethod ?? "cash") : undefined })),
      expenses: expenses.map((e) => ({
        id: e.id, concept: e.concept, category: e.category, amount: e.amount, date: e.date,
        kind: "variable" as const, paymentMethod: "cash" as const, active: e.active !== false,
      })),
    };
  } catch {
    return null;
  }
}
