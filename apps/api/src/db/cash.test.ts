import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { studioToday } from "@belleza-clara/shared";
import type { NewExpense } from "../store.js";
import { SqliteStore } from "./sqliteStore.js";
import { MIGRATIONS } from "./schema.js";

const open: SqliteStore[] = [];
const dirs: string[] = [];
afterEach(() => {
  for (const s of open.splice(0)) s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Base vacía con un servicio, dos empleadas (40 % y 50 %) y una clienta: montos fáciles de verificar. */
function studio() {
  const store = new SqliteStore(":memory:");
  open.push(store);
  const corte = store.addService({ name: "Corte", category: "PELO", price: 10000, active: true });
  const unas = store.addService({ name: "Uñas", category: "UNAS", price: 20000, active: true });
  const lucia = store.addEmployee({ name: "Lucía", commissionPct: 40, active: true });
  const sofia = store.addEmployee({ name: "Sofía", commissionPct: 50, active: true });
  const ana = store.addClient({ name: "Ana", phone: "1155550000" });
  const cita = (serviceId: string, employeeId: string, dateTime: string, precioCobrado: number, listPrice: number) =>
    store.addAppointment({ clientId: ana.id, clientName: ana.name, clientPhone: ana.phone, serviceId, employeeId, dateTime, precioCobrado, listPrice, notes: undefined });
  return { store, corte, unas, lucia, sofia, cita };
}

const gasto = (over: Partial<NewExpense> = {}): NewExpense => ({
  concept: "Esmaltes", category: "Insumos", amount: 1000, date: "2027-03-10", kind: "variable", paymentMethod: "cash", active: true, ...over,
});

describe("completar una cita: medio de pago y comisión", () => {
  it("guarda el medio de pago y CONGELA el % de la empleada", () => {
    const { store, corte, lucia, cita } = studio();
    const a = cita(corte.id, lucia.id, "2027-03-10T10:00", 10000, 10000);
    expect(store.transitionAppointmentStatus(a.id, "completed", "transfer")).toMatchObject({ ok: true, appointment: { paymentMethod: "transfer", commissionPct: 40 } });
    // subirle el % después no cambia lo ya completado
    store.updateEmployee(lucia.id, { name: "Lucía", commissionPct: 60, active: true });
    expect(store.commissionReport({}).lines.find((l) => l.employeeId === lucia.id)).toMatchObject({ commission: 4000, commissionPct: 60 });
  });

  it("la base rechaza una completada sin medio de pago (trigger)", () => {
    const { store, corte, lucia, cita } = studio();
    const a = cita(corte.id, lucia.id, "2027-03-10T10:00", 10000, 10000);
    expect(() => store.transitionAppointmentStatus(a.id, "completed")).toThrow(expect.objectContaining({ kind: "check" }));
    expect(store.getAppointment(a.id)?.status).toBe("pending");
  });

  it("al cancelar no queda medio de pago ni comisión", () => {
    const { store, corte, lucia, cita } = studio();
    const a = cita(corte.id, lucia.id, "2027-03-10T10:00", 10000, 10000);
    const result = store.transitionAppointmentStatus(a.id, "cancelled");
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.appointment.paymentMethod).toBeUndefined();
      expect(result.appointment.commissionPct).toBeUndefined();
    }
  });
});

describe("resultado del período", () => {
  it("ingresos − comisiones − gastos, con desgloses, descuentos y punto de equilibrio", () => {
    const { store, corte, unas, lucia, sofia, cita } = studio();
    const a1 = cita(corte.id, lucia.id, "2027-03-10T10:00", 8000, 10000); // $ 2.000 de descuento
    const a2 = cita(unas.id, sofia.id, "2027-03-11T11:00", 20000, 20000);
    const a3 = cita(unas.id, sofia.id, "2027-03-12T12:00", 20000, 20000);
    cita(corte.id, lucia.id, "2027-03-20T10:00", 10000, 10000); // queda pendiente
    cita(corte.id, lucia.id, "2027-04-01T10:00", 10000, 10000); // fuera del período
    store.transitionAppointmentStatus(a1.id, "completed", "cash");
    store.transitionAppointmentStatus(a2.id, "completed", "transfer");
    store.transitionAppointmentStatus(a3.id, "cancelled");
    store.addExpense(gasto({ amount: 3000, serviceCategory: "UNAS" }));
    store.addExpense(gasto({ concept: "Alquiler", category: "Local", amount: 6000, kind: "fixed", paymentMethod: "transfer" }));

    const s = store.cashSummary({ desde: "2027-03-01", hasta: "2027-03-31" });
    expect(s).toMatchObject({
      income: 28000,
      commissions: 3200 + 10000, // 40 % de 8.000 + 50 % de 20.000
      expenses: 9000,
      balance: 28000 - 13200 - 9000,
      completedCount: 2,
      averageTicket: 14000,
      discounts: 2000,
      discountedCount: 1,
      cancelledCount: 1,
      cancelledValue: 20000,
      pendingCount: 1,
      pendingValue: 10000,
      incomeByMethod: { cash: 8000, transfer: 20000 },
      expensesByKind: { fixed: 6000, variable: 3000 },
    });
    // margen = 1 − (13.200 + 3.000) / 28.000 → fijos 6.000 / margen
    expect(s.breakEven).toBeCloseTo(6000 / (1 - 16200 / 28000), 1);
    expect(s.byRubro.find((r) => r.serviceCategory === "UNAS")).toMatchObject({ income: 20000, commissions: 10000, expenses: 3000, balance: 7000 });
    expect(s.byRubro.find((r) => r.serviceCategory === null)).toMatchObject({ expenses: 6000, balance: -6000 });
    expect(s.byEmployee.map((e) => [e.employeeName, e.income, e.commission])).toEqual([["Sofía", 20000, 10000], ["Lucía", 8000, 3200]]);
    expect(s.byService.map((x) => x.serviceName)).toEqual(["Uñas", "Corte"]);
    expect(s.byDay).toEqual([{ date: "2027-03-10", income: 8000, completedCount: 1 }, { date: "2027-03-11", income: 20000, completedCount: 1 }]);
  });

  it("sin ingresos no hay punto de equilibrio", () => {
    const { store } = studio();
    store.addExpense(gasto({ kind: "fixed" }));
    expect(store.cashSummary({}).breakEven).toBeNull();
  });
});

describe("comisiones", () => {
  it("lo que se debe es todo lo generado menos todo lo pagado; los anulados no cuentan", () => {
    const { store, corte, lucia, cita } = studio();
    const feb = cita(corte.id, lucia.id, "2027-02-10T10:00", 10000, 10000);
    const mar = cita(corte.id, lucia.id, "2027-03-10T10:00", 10000, 10000);
    store.transitionAppointmentStatus(feb.id, "completed", "cash");
    store.transitionAppointmentStatus(mar.id, "completed", "cash");
    store.addCommissionPayment({ employeeId: lucia.id, amount: 4000, date: "2027-03-01", paymentMethod: "cash" });
    const anulado = store.addCommissionPayment({ employeeId: lucia.id, amount: 999, date: "2027-03-02", paymentMethod: "transfer" });
    store.deactivateCommissionPayment(anulado.id);

    const marzo = store.commissionReport({ desde: "2027-03-01", hasta: "2027-03-31" });
    expect(marzo.lines.find((l) => l.employeeId === lucia.id)).toMatchObject({ completedCount: 1, income: 10000, commission: 4000, paid: 4000, owed: 4000 });
    expect(marzo.totals).toMatchObject({ commission: 4000, paid: 4000, owed: 4000 });
    expect(store.listCommissionPayments({ desde: "2027-03-01" }).map((p) => p.active)).toEqual([false, true]);
  });

  it("no se puede pagar a una empleada inexistente (FK)", () => {
    const { store } = studio();
    expect(() => store.addCommissionPayment({ employeeId: "emp-nada", amount: 1, date: "2027-03-01", paymentMethod: "cash" }))
      .toThrow(expect.objectContaining({ kind: "foreign_key" }));
  });
});

describe("caja y cuenta", () => {
  it("cada medio mueve su cuenta y el arqueo ajusta el saldo a lo contado", () => {
    const { store, corte, lucia, cita } = studio();
    const today = studioToday();
    const a = cita(corte.id, lucia.id, `${today}T09:00`, 10000, 10000);
    const b = cita(corte.id, lucia.id, `${today}T10:00`, 7000, 10000);
    store.transitionAppointmentStatus(a.id, "completed", "cash");
    store.transitionAppointmentStatus(b.id, "completed", "transfer");
    store.addExpense(gasto({ amount: 1500, date: today }));
    store.addCommissionPayment({ employeeId: lucia.id, amount: 2000, date: today, paymentMethod: "transfer" });
    // lo fechado a futuro todavía no movió plata
    store.addExpense(gasto({ amount: 99999, date: "2999-01-01" }));

    expect(store.accountBalances()).toMatchObject({ cash: { balance: 8500 }, transfer: { balance: 5000 } });

    // en el cajón hay $ 500 menos: el arqueo deja el saldo en lo contado
    const check = store.addBalanceCheck({ account: "cash", counted: 8000, date: today, notes: "faltante" });
    expect(check).toMatchObject({ expected: 8500, counted: 8000, difference: -500 });
    expect(store.accountBalances().cash).toMatchObject({ balance: 8000, lastCheck: { id: check.id } });

    const movements = store.cashMovements({ desde: today, hasta: today });
    expect(movements.map((m) => [m.kind, m.account, m.amount]).sort()).toEqual([
      ["adjustment", "cash", -500],
      ["commission", "transfer", -2000],
      ["expense", "cash", -1500],
      ["income", "cash", 10000],
      ["income", "transfer", 7000],
    ]);
  });

  it("el primer arqueo funciona como saldo inicial", () => {
    const { store } = studio();
    store.addBalanceCheck({ account: "transfer", counted: 150000, date: studioToday() });
    expect(store.accountBalances().transfer.balance).toBe(150000);
  });
});

describe("gastos fijos", () => {
  it("repite los fijos del mes anterior que falten, ajustando el día al largo del mes", () => {
    const { store } = studio();
    store.addExpense(gasto({ concept: "Alquiler", amount: 300000, date: "2027-01-31", kind: "fixed", paymentMethod: "transfer" }));
    store.addExpense(gasto({ concept: "Luz", amount: 25000, date: "2027-01-05", kind: "fixed" }));
    store.addExpense(gasto({ concept: "Esmaltes", date: "2027-01-06" })); // variable: no se repite
    store.addExpense(gasto({ concept: "luz ", amount: 27000, date: "2027-02-04", kind: "fixed" })); // ya cargado en febrero

    const created = store.copyFixedExpenses("2027-02");
    expect(created.map((e) => [e.concept, e.date, e.amount, e.paymentMethod, e.kind])).toEqual([["Alquiler", "2027-02-28", 300000, "transfer", "fixed"]]);
    // repetirlo no duplica
    expect(store.copyFixedExpenses("2027-02")).toEqual([]);
  });
});

describe("migración 3: caja y comisiones", () => {
  it("las completadas viejas quedan en efectivo, sin comisión, y con precio de lista", () => {
    const dir = mkdtempSync(join(tmpdir(), "bc-m3-"));
    dirs.push(dir);
    const path = join(dir, "test.db");
    const v2 = new DatabaseSync(path);
    v2.function("expense_key", { deterministic: true }, (v) => (typeof v === "string" ? v.trim().toLowerCase() : v));
    v2.exec(MIGRATIONS[0] ?? "");
    v2.exec(MIGRATIONS[1] ?? "");
    v2.exec("PRAGMA user_version = 2;");
    v2.exec(`
      INSERT INTO services (id, name, category, price_cents) VALUES ('s1', 'Corte', 'PELO', 1000000);
      INSERT INTO employees (id, name) VALUES ('e1', 'Lucía');
      INSERT INTO clients (id, name, phone, phone_normalized) VALUES ('c1', 'Ana', '1155550000', '1155550000');
      INSERT INTO appointments (id, client_id, service_id, employee_id, date_time, status, precio_cobrado_cents, client_name_snapshot, client_phone_snapshot)
      VALUES ('a1', 'c1', 's1', 'e1', '2026-12-01T10:00', 'completed', 900000, 'Ana', '1155550000'),
             ('a2', 'c1', 's1', 'e1', '2026-12-02T10:00', 'pending', 1000000, 'Ana', '1155550000');
    `);
    v2.close();

    const store = new SqliteStore(path);
    open.push(store);
    expect(store.getAppointment("a1")).toMatchObject({ paymentMethod: "cash", commissionPct: 0, listPrice: 10000 });
    expect(store.getAppointment("a2")?.paymentMethod).toBeUndefined();
    expect(store.getEmployee("e1")?.commissionPct).toBe(0);
    expect(store.cashSummary({})).toMatchObject({ income: 9000, discounts: 1000, commissions: 0 });
  });
});
