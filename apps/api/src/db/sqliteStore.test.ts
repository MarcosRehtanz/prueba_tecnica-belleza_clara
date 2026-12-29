import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { appointmentSchema, createClientSchema, createEmployeeSchema, createExpenseSchema, createServiceSchema } from "@belleza-clara/shared";
import { ConstraintError, loadLegacyJson, loadSeed, type DataSet } from "../store.js";
import { SqliteStore } from "./sqliteStore.js";
import { MIGRATIONS } from "./schema.js";

const SEED = join(process.cwd(), "data", "seed.json");
const NEXT_YEAR = new Date().getFullYear() + 1;

const open: SqliteStore[] = [];
const dirs: string[] = [];
afterEach(() => {
  for (const s of open.splice(0)) s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Base en memoria sembrada con la demo. */
function seeded(): SqliteStore {
  const store = new SqliteStore(":memory:", () => loadSeed(SEED));
  open.push(store);
  return store;
}

function tmpDb(): string {
  const dir = mkdtempSync(join(tmpdir(), "bc-db-"));
  dirs.push(dir);
  return join(dir, "test.db");
}

const cita = (store: SqliteStore, over: Partial<Parameters<SqliteStore["addAppointment"]>[0]> = {}) => {
  const client = store.listClientsWithStats()[0];
  const service = store.listServices().find((s) => s.active);
  const employee = store.listEmployees().find((e) => e.active);
  if (!client || !service || !employee) throw new Error("seed incompleto");
  return store.addAppointment({
    clientId: client.id, clientName: client.name, clientPhone: client.phone,
    serviceId: service.id, employeeId: employee.id,
    dateTime: `${NEXT_YEAR}-02-01T10:00`, precioCobrado: service.price, notes: undefined,
    ...over,
  });
};

describe("seed de la demo", () => {
  it("pasa los esquemas compartidos y carga completo en una base nueva", () => {
    const data = loadSeed(SEED);
    for (const s of data.services) expect(createServiceSchema.safeParse(s).success).toBe(true);
    for (const e of data.employees) expect(createEmployeeSchema.safeParse(e).success).toBe(true);
    for (const c of data.clients) expect(createClientSchema.safeParse(c).success).toBe(true);
    for (const e of data.expenses) expect(createExpenseSchema.safeParse(e).success).toBe(true);
    for (const a of data.appointments) expect(appointmentSchema.safeParse(a).success).toBe(true);

    const store = seeded();
    expect(store.listServices()).toHaveLength(data.services.length);
    expect(store.listEmployees()).toHaveLength(data.employees.length);
    expect(store.listClientsWithStats()).toHaveLength(data.clients.length); // teléfonos únicos: ninguna se unificó
    expect(store.listExpenses()).toHaveLength(data.expenses.length);
    expect(store.queryAppointments({ page: 1, limit: 50 }).total).toBe(data.appointments.length);
  });

  it("las fechas se expanden contra hoy: pasadas cerradas, hoy mezclado y futuras pendientes", () => {
    const today = "2026-12-28";
    const data = loadSeed(SEED, today);
    const day = (a: { dateTime: string }) => a.dateTime.slice(0, 10);
    for (const a of data.appointments) {
      if (day(a) > today) expect(a.status).toBe("pending"); // nada futuro se completó (F17)
      // en el pasado solo puede quedar "sin cerrar" algo de los últimos dos días
      if (day(a) < "2026-12-26") expect(a.status).not.toBe("pending");
    }
    expect(data.appointments.some((a) => day(a) < today)).toBe(true);
    expect(data.appointments.some((a) => day(a) === today)).toBe(true);
    expect(data.appointments.some((a) => day(a) > today)).toBe(true);
    expect(data.cashTransfers?.length).toBeGreaterThan(0);
  });

  it("los saldos de la demo nunca quedan negativos y el arqueo registra su diferencia", () => {
    const today = "2026-12-28";
    const store = new SqliteStore(":memory:", () => loadSeed(SEED, today));
    open.push(store);
    for (let i = 60; i >= 0; i--) {
      const d = new Date(`${today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - i);
      const b = store.accountBalances(d.toISOString().slice(0, 10));
      expect(b.cash.balance).toBeGreaterThanOrEqual(0);
      expect(b.transfer.balance).toBeGreaterThanOrEqual(0);
    }
    expect(store.accountBalances(today).cash.lastCheck?.difference).toBe(-500);
  });
});

describe("esquema y migraciones", () => {
  it("aplica todas las migraciones y guarda la versión", () => {
    const path = tmpDb();
    open.push(new SqliteStore(path));
    const raw = new DatabaseSync(path);
    expect(raw.prepare("PRAGMA user_version").get()?.user_version).toBe(MIGRATIONS.length);
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
    expect(tables).toEqual(["appointments", "balance_checks", "cash_transfers", "clients", "commission_payments", "employees", "expense_categories", "expenses", "services"]);
    raw.close();
  });

  it("los datos persisten al reabrir y NO se vuelve a sembrar", () => {
    const path = tmpDb();
    const first = new SqliteStore(path, () => loadSeed(SEED));
    const created = first.addService({ name: "Brushing", category: "PELO", price: 5000, active: true });
    first.close();
    const again = new SqliteStore(path, () => { throw new Error("no debería sembrar una base con datos"); });
    open.push(again);
    expect(again.getService(created.id)?.name).toBe("Brushing");
  });
});

describe("migración 2: gastos relacionados", () => {
  it("convierte una base v1 conservando los gastos y unificando categorías", () => {
    const path = tmpDb();
    // base en la versión 1 (antes de las categorías de gasto) con datos reales
    const v1 = new DatabaseSync(path);
    v1.exec(MIGRATIONS[0] ?? "");
    v1.exec("PRAGMA user_version = 1;");
    const insert = v1.prepare("INSERT INTO expenses (id, concept, category, amount_cents, date, active) VALUES (?, ?, ?, ?, ?, ?)");
    insert.run("e1", "Esmaltes", "Insumos uñas", 1850000, "2026-12-01", 1);
    insert.run("e2", "Top coat", "  insumos   UÑAS", 500050, "2026-12-02", 1);
    insert.run("e3", "Luz", "Servicios", 900000, "2026-12-03", 0);
    v1.close();

    const store = new SqliteStore(path);
    open.push(store);
    const expenses = store.listExpenses();
    expect(expenses.map((e) => e.id).sort()).toEqual(["e1", "e2", "e3"]);
    expect(store.getExpense("e1")?.categoryId).toBe(store.getExpense("e2")?.categoryId);
    expect(store.getExpense("e2")).toMatchObject({ amount: 5000.5, active: true, serviceCategory: undefined, employeeId: undefined });
    expect(store.getExpense("e3")?.active).toBe(false);
    expect(store.listExpenseCategories().map((c) => c.name)).toEqual(["Insumos uñas", "Servicios"]);
  });

  it("un gasto no puede apuntar a una empleada inexistente (FK)", () => {
    const store = seeded();
    expect(() => store.addExpense({ concept: "Algo", category: "Insumos", employeeId: "emp-nada", amount: 1, date: "2026-01-01", kind: "variable", paymentMethod: "cash", active: true }))
      .toThrow(expect.objectContaining({ kind: "foreign_key" }));
  });

  it("no se puede borrar una categoría de gasto en uso", () => {
    const store = seeded();
    const raw = (store as unknown as { db: DatabaseSync }).db;
    expect(() => raw.prepare("DELETE FROM expense_categories").run()).toThrow(/FOREIGN KEY constraint failed/);
  });
});

describe("integridad garantizada por la base", () => {
  it("teléfono único (normalizado): '11 5555-0000' y '1155550000' son el mismo", () => {
    const store = seeded();
    store.addClient({ name: "Nueva Uno", phone: "11 5555-0000" });
    expect(() => store.addClient({ name: "Nueva Dos", phone: "1155550000" })).toThrow(ConstraintError);
    try {
      store.addClient({ name: "Nueva Dos", phone: "1155550000" });
    } catch (error) {
      expect(error).toMatchObject({ kind: "unique", field: "phone" });
    }
  });

  it("clave foránea: una cita no puede apuntar a una clienta inexistente", () => {
    const store = seeded();
    expect(() => cita(store, { clientId: "cli-no-existe" })).toThrow(expect.objectContaining({ kind: "foreign_key" }));
  });

  it("CHECK: precio negativo, categoría o estado fuera de lista", () => {
    const store = seeded();
    expect(() => store.addService({ name: "Raro", category: "PELO", price: -1, active: true })).toThrow(expect.objectContaining({ kind: "check" }));
    const raw = (store as unknown as { db: DatabaseSync }).db;
    expect(() => raw.prepare("UPDATE appointments SET status = 'perdida' WHERE status = 'pending'").run()).toThrow(/CHECK constraint failed/);
    expect(() => raw.prepare("UPDATE services SET category = 'OTRA'").run()).toThrow(/CHECK constraint failed/);
  });

  it("no se puede borrar un servicio con citas (ON DELETE RESTRICT)", () => {
    const store = seeded();
    const raw = (store as unknown as { db: DatabaseSync }).db;
    expect(() => raw.prepare("DELETE FROM services WHERE id = 'srv-1'").run()).toThrow(/FOREIGN KEY constraint failed/);
  });
});

describe("transacciones", () => {
  it("si algo falla adentro, no queda nada a medias (rollback)", () => {
    const store = seeded();
    const before = store.listClientsWithStats().length;
    expect(() =>
      store.transaction(() => {
        store.addClient({ name: "A Medias", phone: "+54 11 9999-0000" });
        throw new Error("falla la cita");
      }),
    ).toThrow("falla la cita");
    expect(store.listClientsWithStats().length).toBe(before);
    expect(store.findClientByPhone("+54 11 9999-0000")).toBeUndefined();
  });
});

describe("cambio de estado atómico", () => {
  it("solo desde pending; el segundo intento es conflicto; id inexistente es not_found", () => {
    const store = seeded();
    const a = cita(store);
    expect(store.transitionAppointmentStatus(a.id, "completed", "cash")).toMatchObject({ ok: true, appointment: { status: "completed" } });
    expect(store.transitionAppointmentStatus(a.id, "cancelled")).toEqual({ ok: false, reason: "conflict" });
    expect(store.transitionAppointmentStatus("apt-nada", "completed")).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("dinero en centavos enteros", () => {
  it("guarda y suma sin errores de coma flotante", () => {
    const store = seeded();
    const before = store.cashSummary({}).expenses;
    for (const amount of [0.1, 0.2, 19.99]) store.addExpense({ concept: "Prueba", category: "Insumos", amount, date: "2026-01-01", kind: "variable", paymentMethod: "cash", active: true });
    expect(store.cashSummary({}).expenses).toBe(Math.round((before + 20.29) * 100) / 100);
    expect(store.cashSummary({ fecha: "2026-01-01" })).toMatchObject({ income: 0, expenses: 20.29, balance: -20.29 });
  });
});

describe("consultas de agenda en SQL", () => {
  it("búsqueda sin distinguir mayúsculas, con tildes", () => {
    const store = seeded();
    const maria = store.addClient({ name: "María Ñandú", phone: "+54 11 1212-3434" });
    cita(store, { clientId: maria.id, clientName: maria.name, clientPhone: maria.phone });
    const page = store.queryAppointments({ q: "MARÍA ÑAN", page: 1, limit: 10 });
    expect(page.items.map((i) => i.clientName)).toEqual(["María Ñandú"]);
  });

  it("los comodines de LIKE en la búsqueda se toman literalmente", () => {
    const store = seeded();
    expect(store.queryAppointments({ q: "%", page: 1, limit: 10 }).total).toBe(0);
  });

  it("orden descendente, paginación y resumen sobre TODO el filtro", () => {
    const store = seeded();
    const all = store.queryAppointments({ page: 1, limit: 50 });
    const dates = all.items.map((i) => i.dateTime);
    expect(dates).toEqual([...dates].sort().reverse());
    const page2 = store.queryAppointments({ page: 2, limit: 5 });
    expect(page2.items).toHaveLength(5);
    expect(page2.summary).toEqual(all.summary); // el resumen no depende de la página
    const everything = Array.from({ length: all.totalPages }, (_, i) => store.queryAppointments({ page: i + 1, limit: 50 }).items).flat();
    expect(everything).toHaveLength(all.total);
    const sum = everything.filter((i) => i.status === "completed").reduce((acc, i) => acc + i.precioCobrado, 0);
    expect(all.summary.completedRevenue).toBe(sum);
  });

  it("buscar por el nombre actual encuentra citas con el nombre viejo (snapshot)", () => {
    const store = seeded();
    const client = store.addClient({ name: "Nombre Viejo", phone: "+54 11 5656-7878" });
    cita(store, { clientId: client.id, clientName: client.name, clientPhone: client.phone });
    store.updateClient(client.id, { name: "Nombre Corregido", phone: client.phone });
    const page = store.queryAppointments({ q: "corregido", page: 1, limit: 10 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.clientName).toBe("Nombre Viejo"); // la cita conserva el dato del momento
  });
});

describe("migración desde el db.json anterior", () => {
  it("importa todo una vez y unifica clientas con teléfono repetido", () => {
    const seed = loadSeed(SEED);
    const first = seed.clients[0];
    const firstAppointment = seed.appointments[0];
    if (!first || !firstAppointment) throw new Error("seed incompleto");
    const duplicated = { id: "cli-dup", name: "Duplicada", phone: first.phone.replace(/\s/g, "") };
    const legacy: DataSet = {
      ...seed,
      clients: [...seed.clients, duplicated],
      appointments: [...seed.appointments, { ...firstAppointment, id: "apt-dup", clientId: "cli-dup", dateTime: `${NEXT_YEAR}-03-03T10:00` }],
    };
    const dir = mkdtempSync(join(tmpdir(), "bc-legacy-"));
    dirs.push(dir);
    const jsonPath = join(dir, "db.json");
    writeFileSync(jsonPath, JSON.stringify(legacy));

    const store = new SqliteStore(join(dir, "belleza.db"), () => loadLegacyJson(jsonPath));
    open.push(store);
    expect(store.listClientsWithStats()).toHaveLength(seed.clients.length);
    expect(store.getAppointment("apt-dup")?.clientId).toBe(first.id);
    expect(store.queryAppointments({ page: 1, limit: 50 }).total).toBe(seed.appointments.length + 1);
  });

  it("un db.json roto o ausente devuelve null (se siembra la demo)", () => {
    expect(loadLegacyJson("/no/existe.json")).toBeNull();
  });
});
