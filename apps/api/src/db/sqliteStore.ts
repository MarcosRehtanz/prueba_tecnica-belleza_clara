import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue, type SQLOutputValue } from "node:sqlite";
import {
  APPOINTMENT_STATUSES,
  EXPENSE_KINDS,
  MOVEMENT_KINDS,
  PAYMENT_METHODS,
  SERVICE_CATEGORIES,
  fixedExpensesToCopy,
  studioNow,
  studioToday,
  type AccountBalance,
  type AccountBalances,
  type BalanceCheck,
  type CashMovement,
  type CommissionLine,
  type CommissionPayment,
  type CommissionReport,
  type EmployeeSummary,
  type ExpenseKind,
  type PaymentMethod,
  type ServiceSummary,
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
  type CashTransfer,
  type CashTransferInput,
  type Appointment,
  type AppointmentStatus,
  type CashSummary,
  type Client,
  type Employee,
  type Expense,
  type ExpenseCategory,
  type ListedAppointment,
  type RubroSummary,
  type Service,
  type ServiceCategory,
} from "@belleza-clara/shared";
import {
  ConstraintError,
  normPhone,
  type AppointmentDetail,
  type AppointmentPage,
  type AppointmentQuery,
  type ClientWithStats,
  type AppointmentEdit,
  type DataSet,
  type DayRange,
  type NewAppointment,
  type NewCommissionPayment,
  type NewExpense,
  type StatusTransition,
  type Store,
} from "../store.js";
import { migrate } from "./schema.js";
import { expenseCategoryKey } from "@belleza-clara/shared";

type Row = Record<string, SQLOutputValue>;

// ------------------------------------------------------- conversión de filas

/** Pesos con hasta 2 decimales ↔ centavos enteros (la base nunca guarda flotantes). */
const toCents = (pesos: number) => Math.round(pesos * 100);
const fromCents = (cents: number) => cents / 100;

function str(row: Row, key: string): string {
  const v = row[key];
  if (typeof v !== "string") throw new Error(`Columna ${key}: se esperaba texto`);
  return v;
}
function optStr(row: Row, key: string): string | undefined {
  const v = row[key];
  return typeof v === "string" ? v : undefined;
}
function num(row: Row, key: string): number {
  const v = row[key];
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (v === null) return 0;
  throw new Error(`Columna ${key}: se esperaba un número`);
}
const bool = (row: Row, key: string) => num(row, key) === 1;

function category(row: Row, key: string): ServiceCategory {
  const v = str(row, key);
  const found = SERVICE_CATEGORIES.find((c) => c === v);
  if (!found) throw new Error(`Categoría desconocida: ${v}`);
  return found;
}
function status(row: Row, key: string): AppointmentStatus {
  const v = str(row, key);
  const found = APPOINTMENT_STATUSES.find((s) => s === v);
  if (!found) throw new Error(`Estado desconocido: ${v}`);
  return found;
}

function method(row: Row, key: string): PaymentMethod {
  const v = str(row, key);
  const found = PAYMENT_METHODS.find((m) => m === v);
  if (!found) throw new Error(`Medio de pago desconocido: ${v}`);
  return found;
}
function optMethod(row: Row, key: string): PaymentMethod | undefined {
  return optStr(row, key) === undefined ? undefined : method(row, key);
}
function expenseKind(row: Row, key: string): ExpenseKind {
  const v = str(row, key);
  const found = EXPENSE_KINDS.find((k) => k === v);
  if (!found) throw new Error(`Tipo de gasto desconocido: ${v}`);
  return found;
}
function optNum(row: Row, key: string): number | undefined {
  const v = row[key];
  return v === null || v === undefined ? undefined : num(row, key);
}

const toService = (r: Row): Service => ({
  id: str(r, "id"), name: str(r, "name"), category: category(r, "category"), price: fromCents(num(r, "price_cents")), active: bool(r, "active"),
});
const toEmployee = (r: Row): Employee => ({
  id: str(r, "id"), name: str(r, "name"), specialty: optStr(r, "specialty"), commissionPct: num(r, "commission_pct"), active: bool(r, "active"),
});
const toClient = (r: Row): Client => ({ id: str(r, "id"), name: str(r, "name"), phone: str(r, "phone") });
function optCategory(row: Row, key: string): ServiceCategory | undefined {
  return optStr(row, key) === undefined ? undefined : category(row, key);
}

/** Fila de gasto con su categoría y su empleada (ver EXPENSE_SELECT). */
const toExpense = (r: Row): Expense => ({
  id: str(r, "id"),
  concept: str(r, "concept"),
  categoryId: str(r, "category_id"),
  category: str(r, "category_name"),
  serviceCategory: optCategory(r, "service_category"),
  employeeId: optStr(r, "employee_id"),
  employeeName: optStr(r, "employee_name"),
  amount: fromCents(num(r, "amount_cents")),
  date: str(r, "date"),
  kind: expenseKind(r, "kind"),
  paymentMethod: method(r, "payment_method"),
  active: bool(r, "active"),
});

/** Gasto + nombre de su categoría + nombre de la empleada (si tiene). */
const EXPENSE_SELECT = `
  SELECT x.*, c.name AS category_name, emp.name AS employee_name
  FROM expenses x
  JOIN expense_categories c ON c.id = x.category_id
  LEFT JOIN employees emp ON emp.id = x.employee_id`;
const toAppointment = (r: Row): Appointment => ({
  id: str(r, "id"),
  clientId: str(r, "client_id"),
  // la cita muestra los datos de la clienta AL RESERVAR (snapshot)
  clientName: str(r, "client_name_snapshot"),
  clientPhone: str(r, "client_phone_snapshot"),
  serviceId: str(r, "service_id"),
  employeeId: str(r, "employee_id"),
  dateTime: str(r, "date_time"),
  status: status(r, "status"),
  precioCobrado: fromCents(num(r, "precio_cobrado_cents")),
  listPrice: optNum(r, "list_price_cents") === undefined ? undefined : fromCents(num(r, "list_price_cents")),
  paymentMethod: optMethod(r, "payment_method"),
  commissionPct: optNum(r, "commission_pct"),
  notes: optStr(r, "notes"),
});
const toListed = (r: Row): ListedAppointment => ({
  ...toAppointment(r),
  serviceName: optStr(r, "service_name") ?? "—",
  employeeName: optStr(r, "employee_name") ?? "—",
});

/** Traduce los errores de restricción de SQLite (códigos extendidos) a `ConstraintError`. */
function asConstraintError(error: unknown, field?: string): unknown {
  if (!(error instanceof Error) || !("errcode" in error) || typeof error.errcode !== "number") return error;
  switch (error.errcode) {
    case 2067: // SQLITE_CONSTRAINT_UNIQUE
    case 1555: // SQLITE_CONSTRAINT_PRIMARYKEY
      return new ConstraintError("unique", field);
    case 787: // SQLITE_CONSTRAINT_FOREIGNKEY
      return new ConstraintError("foreign_key", field);
    case 275: // SQLITE_CONSTRAINT_CHECK
    case 1811: // SQLITE_CONSTRAINT_TRIGGER (reglas que un CHECK no puede expresar)
      return new ConstraintError("check", field);
    default:
      return error;
  }
}

/** Escapa `%`, `_` y `\` para usar texto del usuario dentro de un LIKE. */
const likeContains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const newId = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;

/** Comisión de una cita en centavos (redondeo por cita: lo que se le liquida es lo que se ve). */
const COMMISSION_CENTS = "CAST(round(a.precio_cobrado_cents * coalesce(a.commission_pct, 0) / 100.0) AS INTEGER)";

/**
 * Condiciones de rango inclusivo por día. `column` es la fecha (`AAAA-MM-DD`) o,
 * con `dateTime`, la fecha y hora de la cita (`AAAA-MM-DDTHH:mm`).
 */
function rangeWhere(range: { fecha?: string } & DayRange, column: string, dateTime = false): { where: string[]; params: SQLInputValue[] } {
  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (range.fecha) {
    where.push(dateTime ? `substr(${column}, 1, 10) = ?` : `${column} = ?`);
    params.push(range.fecha);
    return { where, params };
  }
  if (range.desde) { where.push(`${column} >= ?`); params.push(dateTime ? `${range.desde}T00:00` : range.desde); }
  if (range.hasta) { where.push(`${column} <= ?`); params.push(dateTime ? `${range.hasta}T23:59` : range.hasta); }
  return { where, params };
}
const and = (clauses: string[]) => (clauses.length ? clauses.join(" AND ") : "1 = 1");

/** Página pedida acotada a las que existen (pedir la 9 de 3 devuelve la 3, como la agenda). */
function pageWindow(total: number, page: number, limit: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(Math.max(1, page), totalPages);
  return { page: current, totalPages, offset: (current - 1) * limit };
}
const nowIso = () => new Date().toISOString();

// ------------------------------------------------------------------- store

/**
 * Persistencia en SQLite (`node:sqlite`, incluido en Node: sin dependencias
 * nativas). Claves foráneas, únicos y CHECK los hace cumplir la base; las
 * escrituras compuestas van en transacción. Ver docs/MODELO_DATOS.md.
 */
export class SqliteStore implements Store {
  private readonly db: DatabaseSync;
  private inTransaction = false;

  /**
   * @param path archivo de la base (`:memory:` para tests)
   * @param initialData datos a cargar SOLO si la base está vacía (seed o migración desde JSON)
   */
  constructor(path: string, initialData?: () => DataSet | null) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    if (path !== ":memory:") this.db.exec("PRAGMA journal_mode = WAL;"); // lectores no bloquean al escritor
    // lower() de SQLite solo entiende ASCII ("MARÍA" → "marÍa"): búsqueda con tildes vía JS.
    this.db.function("js_lower", { deterministic: true }, (value) => (typeof value === "string" ? value.toLowerCase() : value));
    // created_at se guarda en UTC: hora local del estudio para mostrar (movimientos)
    this.db.function("studio_hhmm", { deterministic: true }, (value) => (typeof value === "string" ? studioNow(new Date(value)).slice(11, 16) : value));
    migrate(this.db);
    if (initialData && this.isEmpty()) {
      const data = initialData();
      if (data) this.importData(data);
    }
  }

  close(): void {
    this.db.close();
  }

  transaction<T>(fn: () => T): T {
    if (this.inTransaction) return fn(); // anidada: forma parte de la exterior
    this.db.exec("BEGIN IMMEDIATE;");
    this.inTransaction = true;
    try {
      const result = fn();
      this.db.exec("COMMIT;");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK;");
      throw error;
    } finally {
      this.inTransaction = false;
    }
  }

  private all(sql: string, ...params: SQLInputValue[]): Row[] {
    return this.db.prepare(sql).all(...params);
  }
  private one(sql: string, ...params: SQLInputValue[]): Row | undefined {
    return this.db.prepare(sql).get(...params);
  }
  private run(sql: string, params: SQLInputValue[], field?: string): number {
    try {
      return Number(this.db.prepare(sql).run(...params).changes);
    } catch (error) {
      throw asConstraintError(error, field);
    }
  }

  private isEmpty(): boolean {
    const row = this.one(
      "SELECT (SELECT count(*) FROM services) + (SELECT count(*) FROM employees) + (SELECT count(*) FROM clients) + (SELECT count(*) FROM appointments) + (SELECT count(*) FROM expenses) AS n",
    );
    return !row || num(row, "n") === 0;
  }

  /**
   * Carga inicial (seed o `db.json` de la versión anterior) en UNA transacción.
   * Tolerante con datos viejos: clientas con teléfono repetido se unifican en la
   * primera (sus citas pasan a apuntarle) en vez de romper la migración.
   */
  private importData(data: DataSet): void {
    this.transaction(() => {
      for (const s of data.services) this.insertService(s);
      for (const e of data.employees) this.insertEmployee(e);
      const clientIdMap = new Map<string, string>();
      for (const c of data.clients) {
        const existing = this.findClientByPhone(c.phone);
        if (existing) clientIdMap.set(c.id, existing.id);
        else {
          this.insertClient(c);
          clientIdMap.set(c.id, c.id);
        }
      }
      for (const e of data.expenses) this.insertExpense(e.id, e);
      for (const a of data.appointments) {
        // completadas importadas: si no traen %, el de la empleada (seed) o 0 (datos viejos)
        const commissionPct = a.status === "completed" ? (a.commissionPct ?? this.getEmployee(a.employeeId)?.commissionPct ?? 0) : undefined;
        this.insertAppointment({ ...a, commissionPct, clientId: clientIdMap.get(a.clientId) ?? a.clientId });
      }
      for (const p of data.commissionPayments ?? []) this.insertCommissionPayment(p.id, p);
      for (const t of data.cashTransfers ?? []) this.insertCashTransfer(t.id, t);
      // arqueos en orden: cada uno compara contra el saldo calculado hasta su día
      for (const c of [...(data.balanceChecks ?? [])].sort((x, y) => x.date.localeCompare(y.date))) {
        this.insertBalanceCheck(c.id, { ...c, createdAt: `${c.date}T23:59:00.000Z` });
      }
    });
  }

  // ---------------------------------------------------------------- servicios

  listServices(): Service[] {
    return this.all("SELECT * FROM services ORDER BY rowid").map(toService);
  }
  queryServices(query: ServicesQuery): Paged<Service> {
    const where = query.q ? "WHERE js_lower(name) LIKE ? ESCAPE '\\'" : "";
    const params: SQLInputValue[] = query.q ? [likeContains(query.q.toLowerCase())] : [];
    const total = num(this.one(`SELECT count(*) AS n FROM services ${where}`, ...params) ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    const items = this.all(`SELECT * FROM services ${where} ORDER BY rowid LIMIT ? OFFSET ?`, ...params, query.limit, w.offset).map(toService);
    return { items, total, page: w.page, totalPages: w.totalPages };
  }
  getService(id: string): Service | undefined {
    const r = this.one("SELECT * FROM services WHERE id = ?", id);
    return r ? toService(r) : undefined;
  }
  private insertService(s: Service): void {
    this.run("INSERT INTO services (id, name, category, price_cents, active) VALUES (?, ?, ?, ?, ?)", [s.id, s.name, s.category, toCents(s.price), s.active ? 1 : 0]);
  }
  addService(input: Omit<Service, "id">): Service {
    const service: Service = { id: newId("srv"), ...input };
    this.insertService(service);
    return service;
  }
  updateService(id: string, input: Omit<Service, "id">): Service | undefined {
    const changed = this.run(
      "UPDATE services SET name = ?, category = ?, price_cents = ?, active = ?, updated_at = ? WHERE id = ?",
      [input.name, input.category, toCents(input.price), input.active ? 1 : 0, nowIso(), id],
    );
    return changed ? { id, ...input } : undefined;
  }

  // ---------------------------------------------------------------- empleadas

  listEmployees(): Employee[] {
    return this.all("SELECT * FROM employees ORDER BY rowid").map(toEmployee);
  }
  queryEmployees(query: EmployeesQuery): Paged<Employee> {
    const total = num(this.one("SELECT count(*) AS n FROM employees") ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    // activas primero, después las dadas de baja; dentro, en el orden de carga
    const items = this.all("SELECT * FROM employees ORDER BY active DESC, rowid LIMIT ? OFFSET ?", query.limit, w.offset).map(toEmployee);
    return { items, total, page: w.page, totalPages: w.totalPages };
  }
  getEmployee(id: string): Employee | undefined {
    const r = this.one("SELECT * FROM employees WHERE id = ?", id);
    return r ? toEmployee(r) : undefined;
  }
  private insertEmployee(e: Employee): void {
    this.run("INSERT INTO employees (id, name, specialty, commission_pct, active) VALUES (?, ?, ?, ?, ?)", [e.id, e.name, e.specialty ?? null, e.commissionPct, e.active ? 1 : 0]);
  }
  addEmployee(input: Omit<Employee, "id">): Employee {
    const employee: Employee = { id: newId("emp"), ...input };
    this.insertEmployee(employee);
    return employee;
  }
  updateEmployee(id: string, input: Omit<Employee, "id">): Employee | undefined {
    const changed = this.run(
      "UPDATE employees SET name = ?, specialty = ?, commission_pct = ?, active = ?, updated_at = ? WHERE id = ?",
      [input.name, input.specialty ?? null, input.commissionPct, input.active ? 1 : 0, nowIso(), id],
    );
    return changed ? { id, ...input } : undefined;
  }

  // ---------------------------------------------------------------- clientas

  /** Clientas con historial agregado (citas, última cita, total cobrado). */
  private clientStats(where: string, params: SQLInputValue[], tail = "", tailParams: SQLInputValue[] = []): ClientWithStats[] {
    return this.all(`
      SELECT c.id, c.name, c.phone,
             count(a.id) AS appointments_count,
             max(a.date_time) AS last_visit,
             coalesce(sum(CASE WHEN a.status = 'completed' THEN a.precio_cobrado_cents END), 0) AS completed_cents
      FROM clients c
      LEFT JOIN appointments a ON a.client_id = c.id
      ${where}
      GROUP BY c.id
      ORDER BY c.rowid
      ${tail}
    `, ...params, ...tailParams).map((r) => ({
      ...toClient(r),
      appointmentsCount: num(r, "appointments_count"),
      lastVisit: optStr(r, "last_visit"),
      totalCompleted: fromCents(num(r, "completed_cents")),
    }));
  }
  getClientWithStats(id: string): ClientWithStats | undefined {
    return this.clientStats("WHERE c.id = ?", [id])[0];
  }
  listClientsWithStats(): ClientWithStats[] {
    return this.clientStats("", []);
  }
  queryClients(query: ClientsQuery): Paged<ClientWithStats> {
    const where: string[] = [];
    const params: SQLInputValue[] = [];
    if (query.q) {
      // nombre (sin distinguir mayúsculas ni tildes de caja) o teléfono sin espacios ni guiones
      where.push("(js_lower(c.name) LIKE ? ESCAPE '\\' OR c.phone_normalized LIKE ? ESCAPE '\\')");
      params.push(likeContains(query.q.toLowerCase()), likeContains(normPhone(query.q)));
    }
    const clause = where.length ? `WHERE ${and(where)}` : "";
    const total = num(this.one(`SELECT count(*) AS n FROM clients c ${clause}`, ...params) ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    const items = this.clientStats(clause, params, "LIMIT ? OFFSET ?", [query.limit, w.offset]);
    return { items, total, page: w.page, totalPages: w.totalPages };
  }
  clientsSummary(): ClientsSummary {
    const r = this.one(`
      SELECT (SELECT count(*) FROM clients) AS total,
             (SELECT count(DISTINCT client_id) FROM appointments) AS with_visits,
             (SELECT count(*) FROM appointments) AS appointments,
             (SELECT coalesce(sum(precio_cobrado_cents), 0) FROM appointments WHERE status = 'completed') AS billed
    `);
    return r
      ? { total: num(r, "total"), withVisits: num(r, "with_visits"), appointments: num(r, "appointments"), billed: fromCents(num(r, "billed")) }
      : { total: 0, withVisits: 0, appointments: 0, billed: 0 };
  }
  getClient(id: string): Client | undefined {
    const r = this.one("SELECT * FROM clients WHERE id = ?", id);
    return r ? toClient(r) : undefined;
  }
  findClientByPhone(phone: string): Client | undefined {
    const r = this.one("SELECT * FROM clients WHERE phone_normalized = ?", normPhone(phone));
    return r ? toClient(r) : undefined;
  }
  private insertClient(c: Client): void {
    this.run("INSERT INTO clients (id, name, phone, phone_normalized) VALUES (?, ?, ?, ?)", [c.id, c.name, c.phone, normPhone(c.phone)], "phone");
  }
  addClient(input: Omit<Client, "id">): Client {
    const client: Client = { id: newId("cli"), ...input };
    this.insertClient(client);
    return client;
  }
  updateClient(id: string, input: Omit<Client, "id">): Client | undefined {
    const changed = this.run(
      "UPDATE clients SET name = ?, phone = ?, phone_normalized = ?, updated_at = ? WHERE id = ?",
      [input.name, input.phone, normPhone(input.phone), nowIso(), id],
      "phone",
    );
    return changed ? { id, ...input } : undefined;
  }

  // ------------------------------------------------------------------ gastos

  listExpenses(range: DayRange = {}): Expense[] {
    const { where, params } = rangeWhere(range, "x.date");
    return this.all(`${EXPENSE_SELECT} WHERE ${and(where)} ORDER BY x.date DESC, x.rowid`, ...params).map(toExpense);
  }
  queryExpenses(query: ExpensesQuery): ExpensesPage {
    const { where, params } = rangeWhere(query, "x.date");
    if (query.q) {
      where.push("(js_lower(x.concept) LIKE ? ESCAPE '\\' OR js_lower(c.name) LIKE ? ESCAPE '\\')");
      const needle = likeContains(query.q.toLowerCase());
      params.push(needle, needle);
    }
    const from = `FROM expenses x JOIN expense_categories c ON c.id = x.category_id WHERE ${and(where)}`;
    const total = num(this.one(`SELECT count(*) AS n ${from}`, ...params) ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    const items = this.all(`${EXPENSE_SELECT} WHERE ${and(where)} ORDER BY x.date DESC, x.rowid LIMIT ? OFFSET ?`, ...params, query.limit, w.offset).map(toExpense);
    // totales de los ACTIVOS del filtro (no de la página): las tarjetas de arriba
    const t = this.one(
      `SELECT count(*) AS n, coalesce(sum(x.amount_cents), 0) AS total,
              coalesce(sum(CASE WHEN x.kind = 'fixed' THEN x.amount_cents END), 0) AS fixed,
              coalesce(sum(CASE WHEN x.kind = 'variable' THEN x.amount_cents END), 0) AS variable,
              coalesce(sum(CASE WHEN x.payment_method = 'cash' THEN x.amount_cents END), 0) AS cash,
              coalesce(sum(CASE WHEN x.payment_method = 'transfer' THEN x.amount_cents END), 0) AS transfer
       ${from} AND x.active = 1`,
      ...params,
    );
    const v = (key: string) => (t ? fromCents(num(t, key)) : 0);
    return {
      items, total, page: w.page, totalPages: w.totalPages,
      summary: { count: t ? num(t, "n") : 0, total: v("total"), fixed: v("fixed"), variable: v("variable"), cash: v("cash"), transfer: v("transfer") },
    };
  }
  getExpense(id: string): Expense | undefined {
    const r = this.one(`${EXPENSE_SELECT} WHERE x.id = ?`, id);
    return r ? toExpense(r) : undefined;
  }
  listExpenseCategories(): ExpenseCategory[] {
    return this.all(`
      SELECT c.id, c.name, count(x.id) AS expenses_count
      FROM expense_categories c
      LEFT JOIN expenses x ON x.category_id = c.id AND x.active = 1
      GROUP BY c.id
      ORDER BY js_lower(c.name)
    `).map((r) => ({ id: str(r, "id"), name: str(r, "name"), expensesCount: num(r, "expenses_count") }));
  }

  /** Id de la categoría con ese nombre (sin distinguir mayúsculas/espacios); la crea si no existe. */
  private ensureExpenseCategory(name: string): string {
    const key = expenseCategoryKey(name);
    const existing = this.one("SELECT id FROM expense_categories WHERE name_key = ?", key);
    if (existing) return str(existing, "id");
    const id = newId("ecat");
    this.run("INSERT INTO expense_categories (id, name, name_key) VALUES (?, ?, ?)", [id, name.trim().replace(/\s+/g, " "), key], "category");
    return id;
  }

  private insertExpense(id: string, e: NewExpense): void {
    this.transaction(() => {
      const categoryId = this.ensureExpenseCategory(e.category);
      this.run(
        `INSERT INTO expenses (id, concept, category_id, service_category, employee_id, amount_cents, date, kind, payment_method, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, e.concept, categoryId, e.serviceCategory ?? null, e.employeeId ?? null, toCents(e.amount), e.date, e.kind, e.paymentMethod, e.active ? 1 : 0],
        "employeeId",
      );
    });
  }
  addExpense(input: NewExpense): Expense {
    const id = newId("exp");
    this.insertExpense(id, input);
    const created = this.getExpense(id);
    if (!created) throw new Error("El gasto recién creado no se encontró");
    return created;
  }
  updateExpense(id: string, input: NewExpense): Expense | undefined {
    const changed = this.transaction(() => {
      const categoryId = this.ensureExpenseCategory(input.category);
      return this.run(
        `UPDATE expenses SET concept = ?, category_id = ?, service_category = ?, employee_id = ?, amount_cents = ?, date = ?, kind = ?, payment_method = ?, active = ?, updated_at = ?
         WHERE id = ?`,
        [input.concept, categoryId, input.serviceCategory ?? null, input.employeeId ?? null, toCents(input.amount), input.date, input.kind, input.paymentMethod, input.active ? 1 : 0, nowIso(), id],
        "employeeId",
      );
    });
    return changed ? this.getExpense(id) : undefined;
  }
  deactivateExpense(id: string): Expense | undefined {
    const changed = this.run("UPDATE expenses SET active = 0, updated_at = ? WHERE id = ?", [nowIso(), id]);
    return changed ? this.getExpense(id) : undefined;
  }

  copyFixedExpenses(month: string): Expense[] {
    // Todo o nada: la misma regla que muestra la vista previa (packages/shared).
    return this.transaction(() => {
      const candidates = fixedExpensesToCopy(this.listExpenses(), month);
      return candidates.map(({ source, date }) => {
        const id = newId("exp");
        this.insertExpense(id, {
          concept: source.concept, category: source.category, serviceCategory: source.serviceCategory, employeeId: source.employeeId,
          amount: source.amount, date, kind: "fixed", paymentMethod: source.paymentMethod, active: true,
        });
        const created = this.getExpense(id);
        if (!created) throw new Error("El gasto copiado no se encontró");
        return created;
      });
    });
  }

  // ------------------------------------------------------------------- citas

  queryAppointments(query: AppointmentQuery): AppointmentPage {
    const where: string[] = [];
    const params: SQLInputValue[] = [];
    if (query.q) {
      // nombre/teléfono de la cita (snapshot) o de la clienta HOY (si se corrigió después)
      const needle = likeContains(query.q.toLowerCase());
      where.push(`(js_lower(a.client_name_snapshot) LIKE ? ESCAPE '\\' OR js_lower(c.name) LIKE ? ESCAPE '\\'
                   OR a.client_phone_snapshot LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\')`);
      params.push(needle, needle, needle, needle);
    }
    if (query.status) { where.push("a.status = ?"); params.push(query.status); }
    if (query.employeeId) { where.push("a.employee_id = ?"); params.push(query.employeeId); }
    if (query.clientId) { where.push("a.client_id = ?"); params.push(query.clientId); }
    if (query.category) { where.push("s.category = ?"); params.push(query.category); }
    if (query.fecha) { where.push("substr(a.date_time, 1, 10) = ?"); params.push(query.fecha); }
    // rango inclusivo por día: de las 00:00 del primero a las 23:59 del último (texto AAAA-MM-DDTHH:mm ordena como tiempo)
    if (query.desde) { where.push("a.date_time >= ?"); params.push(`${query.desde}T00:00`); }
    if (query.hasta) { where.push("a.date_time <= ?"); params.push(`${query.hasta}T23:59`); }

    const from = `
      FROM appointments a
      JOIN clients c ON c.id = a.client_id
      JOIN services s ON s.id = a.service_id
      JOIN employees e ON e.id = a.employee_id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;

    // Resumen sobre TODO el conjunto filtrado (no solo la página): una agregación.
    const countByStatus: Record<AppointmentStatus, number> = { pending: 0, completed: 0, cancelled: 0 };
    let completedCents = 0;
    for (const r of this.all(`SELECT a.status AS status, count(*) AS n, sum(a.precio_cobrado_cents) AS cents ${from} GROUP BY a.status`, ...params)) {
      const st = status(r, "status");
      countByStatus[st] = num(r, "n");
      if (st === "completed") completedCents = num(r, "cents");
    }
    const total = countByStatus.pending + countByStatus.completed + countByStatus.cancelled;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);

    const items = this.all(
      `SELECT a.*, s.name AS service_name, e.name AS employee_name ${from}
       ORDER BY a.date_time DESC, a.rowid DESC
       LIMIT ? OFFSET ?`,
      ...params, query.limit, (page - 1) * query.limit,
    ).map(toListed);

    return { items, total, page, totalPages, summary: { completedRevenue: fromCents(completedCents), countByStatus } };
  }

  getAppointment(id: string): AppointmentDetail | undefined {
    const r = this.one(
      `SELECT a.*, s.name AS service_name, s.category AS service_category, e.name AS employee_name
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       JOIN employees e ON e.id = a.employee_id
       WHERE a.id = ?`,
      id,
    );
    return r ? { ...toListed(r), serviceCategory: optStr(r, "service_category") ? category(r, "service_category") : null } : undefined;
  }

  private insertAppointment(a: Appointment): void {
    this.run(
      `INSERT INTO appointments
         (id, client_id, service_id, employee_id, date_time, status, precio_cobrado_cents, list_price_cents,
          payment_method, commission_pct, client_name_snapshot, client_phone_snapshot, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id, a.clientId, a.serviceId, a.employeeId, a.dateTime, a.status, toCents(a.precioCobrado),
        a.listPrice === undefined ? null : toCents(a.listPrice),
        a.paymentMethod ?? null, a.commissionPct ?? null, a.clientName, a.clientPhone, a.notes ?? null,
      ],
    );
  }
  addAppointment(input: NewAppointment): Appointment {
    const appointment: Appointment = { id: newId("apt"), status: "pending", ...input };
    this.insertAppointment(appointment);
    return appointment;
  }

  transitionAppointmentStatus(id: string, to: Exclude<AppointmentStatus, "pending">, paymentMethod?: PaymentMethod): StatusTransition {
    // Una sola sentencia condicionada al estado actual: si otra pestaña ya la
    // cerró, no afecta filas y se informa conflicto (no hay "leer y después escribir").
    // Al completar se congela el % de comisión que la empleada tiene HOY.
    const completing = to === "completed";
    const changed = this.run(
      `UPDATE appointments
       SET status = ?, payment_method = ?,
           commission_pct = CASE WHEN ? THEN (SELECT e.commission_pct FROM employees e WHERE e.id = appointments.employee_id) END,
           updated_at = ?
       WHERE id = ? AND status = 'pending'`,
      [to, completing ? (paymentMethod ?? null) : null, completing ? 1 : 0, nowIso(), id],
      "paymentMethod",
    );
    const row = this.one("SELECT * FROM appointments WHERE id = ?", id);
    if (!row) return { ok: false, reason: "not_found" };
    if (!changed) return { ok: false, reason: "conflict" };
    return { ok: true, appointment: toAppointment(row) };
  }
  /** Resultado de una actualización condicionada al estado: no existe / conflicto / la cita nueva. */
  private conditional(id: string, changed: number): StatusTransition {
    const row = this.one("SELECT * FROM appointments WHERE id = ?", id);
    if (!row) return { ok: false, reason: "not_found" };
    if (!changed) return { ok: false, reason: "conflict" };
    return { ok: true, appointment: toAppointment(row) };
  }

  updateAppointment(id: string, input: AppointmentEdit): StatusTransition {
    const changed = this.run(
      `UPDATE appointments
       SET service_id = ?, employee_id = ?, date_time = ?, precio_cobrado_cents = ?, list_price_cents = ?, notes = ?, updated_at = ?
       WHERE id = ? AND status = 'pending'`,
      [input.serviceId, input.employeeId, input.dateTime, toCents(input.precioCobrado), toCents(input.listPrice), input.notes ?? null, nowIso(), id],
    );
    return this.conditional(id, changed);
  }

  reopenAppointment(id: string): StatusTransition {
    // volver a pendiente borra el cobro: la caja y las comisiones dejan de contarla
    const changed = this.run(
      "UPDATE appointments SET status = 'pending', payment_method = NULL, commission_pct = NULL, updated_at = ? WHERE id = ? AND status IN ('completed', 'cancelled')",
      [nowIso(), id],
    );
    return this.conditional(id, changed);
  }

  updatePaymentMethod(id: string, paymentMethod: PaymentMethod): StatusTransition {
    const changed = this.run("UPDATE appointments SET payment_method = ?, updated_at = ? WHERE id = ? AND status = 'completed'", [paymentMethod, nowIso(), id]);
    return this.conditional(id, changed);
  }

  findConflicts(employeeId: string, dateTime: string, windowMin: number, excludeId?: string): ListedAppointment[] {
    // `AAAA-MM-DDTHH:mm` lo entiende julianday(): diferencia en minutos, redondeada
    // (sin redondear, 30 minutos exactos daban 29,9999 y contaban como superposición)
    return this.all(
      `SELECT a.*, s.name AS service_name, e.name AS employee_name
       FROM appointments a JOIN services s ON s.id = a.service_id JOIN employees e ON e.id = a.employee_id
       WHERE a.employee_id = ? AND a.status <> 'cancelled' AND a.id <> ?
         AND round(abs(julianday(a.date_time) - julianday(?)) * 1440) < ?
       ORDER BY a.date_time`,
      employeeId, excludeId ?? "", dateTime, windowMin,
    ).map(toListed);
  }


  // -------------------------------------------------------------------- caja

  cashSummary(range: { fecha?: string } & DayRange): CashSummary {
    const appt = rangeWhere(range, "a.date_time", true);
    const exp = rangeWhere(range, "x.date");
    const completedWhere = and(["a.status = 'completed'", ...appt.where]);

    // Citas completadas por servicio: base de ingresos, comisiones, descuentos y rubros.
    const byService: ServiceSummary[] = [];
    const incomeByRubro = new Map<string, number>();
    const commissionByRubro = new Map<string, number>();
    let incomeCents = 0, commissionCents = 0, discountCents = 0, completedCount = 0, discountedCount = 0;
    for (const r of this.all(
      `SELECT s.id AS service_id, s.name AS service_name, s.category AS rubro, count(*) AS n,
              sum(a.precio_cobrado_cents) AS cents, sum(${COMMISSION_CENTS}) AS commission,
              sum(CASE WHEN a.list_price_cents > a.precio_cobrado_cents THEN a.list_price_cents - a.precio_cobrado_cents ELSE 0 END) AS discount,
              sum(CASE WHEN a.list_price_cents > a.precio_cobrado_cents THEN 1 ELSE 0 END) AS discounted
       FROM appointments a JOIN services s ON s.id = a.service_id
       WHERE ${completedWhere} GROUP BY s.id ORDER BY cents DESC, s.rowid`,
      ...appt.params,
    )) {
      const rubro = str(r, "rubro");
      incomeByRubro.set(rubro, (incomeByRubro.get(rubro) ?? 0) + num(r, "cents"));
      commissionByRubro.set(rubro, (commissionByRubro.get(rubro) ?? 0) + num(r, "commission"));
      incomeCents += num(r, "cents");
      commissionCents += num(r, "commission");
      discountCents += num(r, "discount");
      discountedCount += num(r, "discounted");
      completedCount += num(r, "n");
      byService.push({ serviceId: str(r, "service_id"), serviceName: str(r, "service_name"), serviceCategory: category(r, "rubro"), completedCount: num(r, "n"), income: fromCents(num(r, "cents")) });
    }

    const byEmployee: EmployeeSummary[] = this.all(
      `SELECT e.id, e.name, count(*) AS n, sum(a.precio_cobrado_cents) AS cents, sum(${COMMISSION_CENTS}) AS commission
       FROM appointments a JOIN employees e ON e.id = a.employee_id
       WHERE ${completedWhere} GROUP BY e.id ORDER BY cents DESC, e.rowid`,
      ...appt.params,
    ).map((r) => ({ employeeId: str(r, "id"), employeeName: str(r, "name"), completedCount: num(r, "n"), income: fromCents(num(r, "cents")), commission: fromCents(num(r, "commission")) }));

    const byDay = this.all(
      `SELECT substr(a.date_time, 1, 10) AS day, count(*) AS n, sum(a.precio_cobrado_cents) AS cents
       FROM appointments a WHERE ${completedWhere} GROUP BY day ORDER BY day`,
      ...appt.params,
    ).map((r) => ({ date: str(r, "day"), income: fromCents(num(r, "cents")), completedCount: num(r, "n") }));

    const incomeByMethod = { cash: 0, transfer: 0 };
    for (const r of this.all(`SELECT a.payment_method AS method, sum(a.precio_cobrado_cents) AS cents FROM appointments a WHERE ${completedWhere} GROUP BY a.payment_method`, ...appt.params)) {
      incomeByMethod[method(r, "method")] = fromCents(num(r, "cents"));
    }

    // Canceladas (lo que se dejó de cobrar) y pendientes (previsto o sin cerrar).
    const open = { cancelled: { n: 0, cents: 0 }, pending: { n: 0, cents: 0 } };
    for (const r of this.all(
      `SELECT a.status AS status, count(*) AS n, sum(a.precio_cobrado_cents) AS cents FROM appointments a
       WHERE ${and(["a.status IN ('cancelled', 'pending')", ...appt.where])} GROUP BY a.status`,
      ...appt.params,
    )) {
      const st = str(r, "status") === "cancelled" ? "cancelled" : "pending";
      open[st] = { n: num(r, "n"), cents: num(r, "cents") };
    }

    // Gastos activos por rubro asignado (NULL = sin rubro) y por tipo.
    const expenseByRubro = new Map<string | null, number>();
    const byKind = { fixed: 0, variable: 0 };
    for (const r of this.all(
      `SELECT x.service_category AS rubro, x.kind AS kind, sum(x.amount_cents) AS cents FROM expenses x
       WHERE ${and(["x.active = 1", ...exp.where])} GROUP BY x.service_category, x.kind`,
      ...exp.params,
    )) {
      const rubro = optStr(r, "rubro") ?? null;
      expenseByRubro.set(rubro, (expenseByRubro.get(rubro) ?? 0) + num(r, "cents"));
      byKind[expenseKind(r, "kind")] += num(r, "cents");
    }

    // todo en centavos enteros: totales y balances exactos, sin coma flotante
    const byRubro: RubroSummary[] = SERVICE_CATEGORIES.map((rubro) => {
      const income = incomeByRubro.get(rubro) ?? 0;
      const commissions = commissionByRubro.get(rubro) ?? 0;
      const expenses = expenseByRubro.get(rubro) ?? 0;
      return { serviceCategory: rubro, income: fromCents(income), commissions: fromCents(commissions), expenses: fromCents(expenses), balance: fromCents(income - commissions - expenses) };
    });
    const unassigned = expenseByRubro.get(null) ?? 0;
    if (unassigned > 0) byRubro.push({ serviceCategory: null, income: 0, commissions: 0, expenses: fromCents(unassigned), balance: fromCents(-unassigned) });

    const expenseCents = byKind.fixed + byKind.variable;
    // Punto de equilibrio: lo que hay que facturar para que el margen (lo que queda
    // de cada peso después de comisiones y gastos variables) cubra los fijos.
    const margin = incomeCents > 0 ? 1 - (commissionCents + byKind.variable) / incomeCents : 0;
    const breakEven = margin > 0 ? fromCents(Math.round(byKind.fixed / margin)) : null;

    return {
      income: fromCents(incomeCents),
      commissions: fromCents(commissionCents),
      expenses: fromCents(expenseCents),
      balance: fromCents(incomeCents - commissionCents - expenseCents),
      completedCount,
      averageTicket: completedCount ? fromCents(Math.round(incomeCents / completedCount)) : 0,
      discounts: fromCents(discountCents),
      discountedCount,
      cancelledCount: open.cancelled.n,
      cancelledValue: fromCents(open.cancelled.cents),
      pendingCount: open.pending.n,
      pendingValue: fromCents(open.pending.cents),
      incomeByMethod,
      expensesByKind: { fixed: fromCents(byKind.fixed), variable: fromCents(byKind.variable) },
      breakEven,
      byRubro,
      byEmployee,
      byService,
      byDay,
    };
  }

  // -------------------------------------------------------------- comisiones

  commissionReport(range: DayRange): CommissionReport {
    const appt = rangeWhere(range, "a.date_time", true);
    const pay = rangeWhere(range, "p.date");
    const perEmployee = (sql: string, params: SQLInputValue[], value: string) => {
      const map = new Map<string, Row>();
      for (const r of this.all(sql, ...params)) map.set(str(r, "employee_id"), r);
      return (id: string) => { const r = map.get(id); return r ? num(r, value) : 0; };
    };
    const period = new Map<string, Row>();
    for (const r of this.all(
      `SELECT a.employee_id, count(*) AS n, sum(a.precio_cobrado_cents) AS cents, sum(${COMMISSION_CENTS}) AS commission
       FROM appointments a WHERE ${and(["a.status = 'completed'", ...appt.where])} GROUP BY a.employee_id`,
      ...appt.params,
    )) period.set(str(r, "employee_id"), r);
    const earnedAll = perEmployee(`SELECT a.employee_id, sum(${COMMISSION_CENTS}) AS cents FROM appointments a WHERE a.status = 'completed' GROUP BY a.employee_id`, [], "cents");
    const paidPeriod = perEmployee(`SELECT p.employee_id, sum(p.amount_cents) AS cents FROM commission_payments p WHERE ${and(["p.active = 1", ...pay.where])} GROUP BY p.employee_id`, pay.params, "cents");
    const paidAll = perEmployee("SELECT p.employee_id, sum(p.amount_cents) AS cents FROM commission_payments p WHERE p.active = 1 GROUP BY p.employee_id", [], "cents");

    const totals = { income: 0, commission: 0, paid: 0, owed: 0 };
    const lines: CommissionLine[] = [];
    for (const e of this.listEmployees()) {
      const p = period.get(e.id);
      const income = p ? num(p, "cents") : 0;
      const commission = p ? num(p, "commission") : 0;
      const paid = paidPeriod(e.id);
      const owed = earnedAll(e.id) - paidAll(e.id);
      // inactivas sin movimientos ni saldo no aparecen
      if (!e.active && !p && !paid && !owed) continue;
      totals.income += income; totals.commission += commission; totals.paid += paid; totals.owed += owed;
      lines.push({
        employeeId: e.id, employeeName: e.name, active: e.active, commissionPct: e.commissionPct,
        completedCount: p ? num(p, "n") : 0, income: fromCents(income), commission: fromCents(commission), paid: fromCents(paid), owed: fromCents(owed),
      });
    }
    return {
      lines,
      totals: { income: fromCents(totals.income), commission: fromCents(totals.commission), paid: fromCents(totals.paid), owed: fromCents(totals.owed) },
    };
  }

  private readonly paymentSelect = `
    SELECT p.*, e.name AS employee_name FROM commission_payments p JOIN employees e ON e.id = p.employee_id`;
  private toPayment(r: Row): CommissionPayment {
    return {
      id: str(r, "id"), employeeId: str(r, "employee_id"), employeeName: str(r, "employee_name"), amount: fromCents(num(r, "amount_cents")),
      date: str(r, "date"), paymentMethod: method(r, "payment_method"), notes: optStr(r, "notes"), active: bool(r, "active"),
    };
  }
  listCommissionPayments(range: DayRange = {}): CommissionPayment[] {
    const { where, params } = rangeWhere(range, "p.date");
    return this.all(`${this.paymentSelect} WHERE ${and(where)} ORDER BY p.date DESC, p.rowid DESC`, ...params).map((r) => this.toPayment(r));
  }
  queryCommissionPayments(query: PaymentsQuery): Paged<CommissionPayment> {
    const { where, params } = rangeWhere(query, "p.date");
    const total = num(this.one(`SELECT count(*) AS n FROM commission_payments p WHERE ${and(where)}`, ...params) ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    const items = this.all(`${this.paymentSelect} WHERE ${and(where)} ORDER BY p.date DESC, p.rowid DESC LIMIT ? OFFSET ?`, ...params, query.limit, w.offset).map((r) => this.toPayment(r));
    return { items, total, page: w.page, totalPages: w.totalPages };
  }
  getCommissionPayment(id: string): CommissionPayment | undefined {
    const r = this.one(`${this.paymentSelect} WHERE p.id = ?`, id);
    return r ? this.toPayment(r) : undefined;
  }
  private insertCommissionPayment(id: string, p: NewCommissionPayment): void {
    this.run(
      "INSERT INTO commission_payments (id, employee_id, amount_cents, date, payment_method, notes) VALUES (?, ?, ?, ?, ?, ?)",
      [id, p.employeeId, toCents(p.amount), p.date, p.paymentMethod, p.notes ?? null],
      "employeeId",
    );
  }
  addCommissionPayment(input: NewCommissionPayment): CommissionPayment {
    const id = newId("com");
    this.insertCommissionPayment(id, input);
    const created = this.getCommissionPayment(id);
    if (!created) throw new Error("El pago recién creado no se encontró");
    return created;
  }
  deactivateCommissionPayment(id: string): CommissionPayment | undefined {
    const changed = this.run("UPDATE commission_payments SET active = 0, updated_at = ? WHERE id = ?", [nowIso(), id]);
    return changed ? this.getCommissionPayment(id) : undefined;
  }

  // ---------------------------------------------------------- caja y cuenta

  /**
   * Saldo de una cuenta con todo lo fechado hasta `upTo` inclusive: cobros −
   * gastos − pagos de comisión + ajustes de arqueo. Lo fechado a futuro (un
   * gasto cargado para mañana) todavía no movió plata.
   */
  private balanceAt(account: PaymentMethod, upTo: string): number {
    const r = this.one(
      `SELECT
         (SELECT coalesce(sum(precio_cobrado_cents), 0) FROM appointments WHERE status = 'completed' AND payment_method = ?1 AND substr(date_time, 1, 10) <= ?2)
       - (SELECT coalesce(sum(amount_cents), 0) FROM expenses WHERE active = 1 AND payment_method = ?1 AND date <= ?2)
       - (SELECT coalesce(sum(amount_cents), 0) FROM commission_payments WHERE active = 1 AND payment_method = ?1 AND date <= ?2)
       + (SELECT coalesce(sum(counted_cents - expected_cents), 0) FROM balance_checks WHERE account = ?1 AND date <= ?2)
       - (SELECT coalesce(sum(amount_cents), 0) FROM cash_transfers WHERE active = 1 AND from_account = ?1 AND date <= ?2)
       + (SELECT coalesce(sum(amount_cents), 0) FROM cash_transfers WHERE active = 1 AND to_account = ?1 AND date <= ?2)
       AS cents`,
      account, upTo,
    );
    return r ? num(r, "cents") : 0;
  }

  private toCheck(r: Row): BalanceCheck {
    const expected = num(r, "expected_cents");
    const counted = num(r, "counted_cents");
    return {
      id: str(r, "id"), account: method(r, "account"), date: str(r, "date"), createdAt: str(r, "created_at"),
      expected: fromCents(expected), counted: fromCents(counted), difference: fromCents(counted - expected), notes: optStr(r, "notes"),
    };
  }

  accountBalances(today: string = studioToday()): AccountBalances {
    const balance = (account: PaymentMethod): AccountBalance => {
      const last = this.one("SELECT * FROM balance_checks WHERE account = ? ORDER BY created_at DESC, rowid DESC LIMIT 1", account);
      return { account, balance: fromCents(this.balanceAt(account, today)), lastCheck: last ? this.toCheck(last) : undefined };
    };
    return { cash: balance("cash"), transfer: balance("transfer") };
  }

  /** `counted` = lo contado; o `difference` (contado − esperado), que usa la importación del seed. */
  private insertBalanceCheck(id: string, c: { account: PaymentMethod; counted?: number; difference?: number; date: string; notes?: string; createdAt?: string }): BalanceCheck {
    return this.transaction(() => {
      // lo esperado se calcula DENTRO de la transacción: nadie escribe en el medio
      const expected = this.balanceAt(c.account, c.date);
      const counted = c.counted !== undefined ? toCents(c.counted) : expected + toCents(c.difference ?? 0);
      this.run(
        "INSERT INTO balance_checks (id, account, date, expected_cents, counted_cents, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, c.account, c.date, expected, counted, c.notes ?? null, c.createdAt ?? nowIso()],
      );
      const row = this.one("SELECT * FROM balance_checks WHERE id = ?", id);
      if (!row) throw new Error("El arqueo recién creado no se encontró");
      return this.toCheck(row);
    });
  }
  addBalanceCheck(input: { account: PaymentMethod; counted: number; notes?: string; date: string }): BalanceCheck {
    return this.insertBalanceCheck(newId("arq"), input);
  }

  /**
   * Movimientos del período como UNA consulta (UNION ALL de cobros, gastos,
   * pagos de comisión y arqueos): así se ordena y pagina en la base.
   */
  private movementsUnion(range: DayRange): { sql: string; params: SQLInputValue[] } {
    const appt = rangeWhere(range, "a.date_time", true);
    const exp = rangeWhere(range, "x.date");
    const pay = rangeWhere(range, "p.date");
    const chk = rangeWhere(range, "b.date");
    const trf = rangeWhere(range, "t.date");
    const sql = `
      SELECT 'cobro-' || a.id AS id, 'income' AS kind, substr(a.date_time, 1, 10) AS date, substr(a.date_time, 12, 5) AS time,
             a.client_name_snapshot || ' · ' || s.name AS description, a.payment_method AS account, a.precio_cobrado_cents AS cents,
             NULL AS transfer_id
      FROM appointments a JOIN services s ON s.id = a.service_id
      WHERE ${and(["a.status = 'completed'", ...appt.where])}
      UNION ALL
      SELECT 'gasto-' || x.id, 'expense', x.date, NULL, x.concept || ' · ' || c.name, x.payment_method, -x.amount_cents, NULL
      FROM expenses x JOIN expense_categories c ON c.id = x.category_id
      WHERE ${and(["x.active = 1", ...exp.where])}
      UNION ALL
      SELECT 'comision-' || p.id, 'commission', p.date, NULL, 'Comisión de ' || e.name || coalesce(' · ' || p.notes, ''), p.payment_method, -p.amount_cents, NULL
      FROM commission_payments p JOIN employees e ON e.id = p.employee_id
      WHERE ${and(["p.active = 1", ...pay.where])}
      UNION ALL
      SELECT 'arqueo-' || b.id, 'adjustment', b.date, studio_hhmm(b.created_at), 'Arqueo' || coalesce(' · ' || b.notes, ''), b.account, b.counted_cents - b.expected_cents, NULL
      FROM balance_checks b
      WHERE ${and(chk.where)}
      UNION ALL
      SELECT 'retiro-' || t.id, 'withdrawal', t.date, NULL, 'Retiro de la dueña' || coalesce(' · ' || t.notes, ''), t.from_account, -t.amount_cents, t.id
      FROM cash_transfers t
      WHERE ${and(["t.active = 1", "t.kind = 'withdrawal'", ...trf.where])}
      UNION ALL
      SELECT 'pase-sale-' || t.id, 'transfer', t.date, NULL, 'Pasado a ' || CASE t.to_account WHEN 'cash' THEN 'Caja' ELSE 'Cuenta' END || coalesce(' · ' || t.notes, ''), t.from_account, -t.amount_cents, t.id
      FROM cash_transfers t
      WHERE ${and(["t.active = 1", "t.kind = 'transfer'", ...trf.where])}
      UNION ALL
      SELECT 'pase-entra-' || t.id, 'transfer', t.date, NULL, 'Recibido de ' || CASE t.from_account WHEN 'cash' THEN 'Caja' ELSE 'Cuenta' END || coalesce(' · ' || t.notes, ''), t.to_account, t.amount_cents, t.id
      FROM cash_transfers t
      WHERE ${and(["t.active = 1", "t.kind = 'transfer'", ...trf.where])}`;
    return { sql, params: [...appt.params, ...exp.params, ...pay.params, ...chk.params, ...trf.params, ...trf.params, ...trf.params] };
  }

  private toMovement(r: Row): CashMovement {
    const kind = str(r, "kind");
    const found = MOVEMENT_KINDS.find((k) => k === kind);
    if (!found) throw new Error(`Tipo de movimiento desconocido: ${kind}`);
    return {
      id: str(r, "id"), kind: found, date: str(r, "date"), time: optStr(r, "time"), description: str(r, "description"),
      account: method(r, "account"), amount: fromCents(num(r, "cents")), transferId: optStr(r, "transfer_id"),
    };
  }

  /** Más recientes primero; dentro del día, por hora (sin hora al final). */
  private static readonly MOVEMENT_ORDER = "ORDER BY m.date DESC, coalesce(m.time, '') DESC, m.id";

  cashMovements(range: DayRange): CashMovement[] {
    const u = this.movementsUnion(range);
    return this.all(`SELECT * FROM (${u.sql}) m ${SqliteStore.MOVEMENT_ORDER}`, ...u.params).map((r) => this.toMovement(r));
  }

  queryMovements(query: MovementsQuery): MovementsPage {
    const u = this.movementsUnion(query);
    const filter = query.account ? "WHERE m.account = ?" : "";
    const filterParams: SQLInputValue[] = query.account ? [query.account] : [];
    const total = num(this.one(`SELECT count(*) AS n FROM (${u.sql}) m ${filter}`, ...u.params, ...filterParams) ?? { n: 0 }, "n");
    const w = pageWindow(total, query.page, query.limit);
    const items = this.all(
      `SELECT * FROM (${u.sql}) m ${filter} ${SqliteStore.MOVEMENT_ORDER} LIMIT ? OFFSET ?`,
      ...u.params, ...filterParams, query.limit, w.offset,
    ).map((r) => this.toMovement(r));
    // entradas y salidas por cuenta de TODO el período (las tarjetas de cada cuenta)
    const summary = { cash: { in: 0, out: 0 }, transfer: { in: 0, out: 0 } };
    for (const r of this.all(
      `SELECT m.account AS account, sum(CASE WHEN m.cents > 0 THEN m.cents ELSE 0 END) AS inflow, sum(CASE WHEN m.cents < 0 THEN m.cents ELSE 0 END) AS outflow
       FROM (${u.sql}) m GROUP BY m.account`,
      ...u.params,
    )) summary[method(r, "account")] = { in: fromCents(num(r, "inflow")), out: fromCents(num(r, "outflow")) };
    return { items, total, page: w.page, totalPages: w.totalPages, summary };
  }

  // ------------------------------------------- retiros y transferencias

  private toTransfer(r: Row): CashTransfer {
    const kind = str(r, "kind") === "transfer" ? "transfer" : "withdrawal";
    return {
      id: str(r, "id"), kind, from: method(r, "from_account"), to: optMethod(r, "to_account"),
      amount: fromCents(num(r, "amount_cents")), date: str(r, "date"), notes: optStr(r, "notes"), active: bool(r, "active"),
    };
  }
  getCashTransfer(id: string): CashTransfer | undefined {
    const r = this.one("SELECT * FROM cash_transfers WHERE id = ?", id);
    return r ? this.toTransfer(r) : undefined;
  }
  private insertCashTransfer(id: string, input: { kind: "withdrawal" | "transfer"; from: PaymentMethod; to?: PaymentMethod; amount: number; date: string; notes?: string }): void {
    this.run(
      "INSERT INTO cash_transfers (id, kind, from_account, to_account, amount_cents, date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [id, input.kind, input.from, input.kind === "transfer" ? (input.to ?? null) : null, toCents(input.amount), input.date, input.notes ?? null],
      "to",
    );
  }
  addCashTransfer(input: CashTransferInput): CashTransfer {
    const id = newId("mov");
    this.insertCashTransfer(id, input);
    const created = this.getCashTransfer(id);
    if (!created) throw new Error("El movimiento recién creado no se encontró");
    return created;
  }
  deactivateCashTransfer(id: string): CashTransfer | undefined {
    const changed = this.run("UPDATE cash_transfers SET active = 0, updated_at = ? WHERE id = ?", [nowIso(), id]);
    return changed ? this.getCashTransfer(id) : undefined;
  }
}
