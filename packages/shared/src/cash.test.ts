import { describe, expect, it } from "vitest";
import {
  cajaSearchSchema,
  createBalanceCheckSchema,
  createCommissionPaymentSchema,
  createEmployeeSchema,
  createExpenseSchema,
  fixedExpensesToCopy,
  previousMonth,
  updateStatusSchema,
  type FixedExpenseSource,
} from "./schemas.js";

describe("completar con medio de pago", () => {
  it("completar exige efectivo o transferencia", () => {
    expect(updateStatusSchema.safeParse({ status: "completed", paymentMethod: "cash" }).success).toBe(true);
    const missing = updateStatusSchema.safeParse({ status: "completed" });
    expect(missing.error?.issues).toEqual([expect.objectContaining({ path: ["paymentMethod"], message: "Elegí cómo pagó la clienta: efectivo o transferencia" })]);
    expect(updateStatusSchema.safeParse({ status: "completed", paymentMethod: "cheque" }).error?.issues[0]?.message).toBe("El medio de pago debe ser efectivo o transferencia");
  });

  it("cancelar no lleva medio de pago", () => {
    expect(updateStatusSchema.safeParse({ status: "cancelled" }).success).toBe(true);
    expect(updateStatusSchema.safeParse({ status: "cancelled", paymentMethod: "cash" }).error?.issues[0]?.message).toBe("Una cita cancelada no lleva medio de pago");
  });
});

describe("comisión de la empleada", () => {
  it("es opcional (0) y entera entre 0 y 100", () => {
    expect(createEmployeeSchema.parse({ name: "Lucía" }).commissionPct).toBe(0);
    expect(createEmployeeSchema.parse({ name: "Lucía", commissionPct: 40 }).commissionPct).toBe(40);
    const msg = (v: unknown) => createEmployeeSchema.safeParse({ name: "Lucía", commissionPct: v }).error?.issues[0]?.message;
    expect(msg(40.5)).toBe("La comisión debe ser un número entero");
    expect(msg(-1)).toBe("La comisión no puede ser negativa");
    expect(msg(101)).toBe("La comisión no puede superar el 100 %");
    expect(msg(Number.NaN)).toBe("Ingresá el porcentaje de comisión (0 a 100)");
  });
});

describe("gastos: tipo y medio de pago", () => {
  it("por defecto variable y en efectivo", () => {
    const parsed = createExpenseSchema.parse({ concept: "Esmaltes", category: "Insumos", amount: 10, date: "2027-03-01" });
    expect(parsed).toMatchObject({ kind: "variable", paymentMethod: "cash" });
    expect(createExpenseSchema.safeParse({ concept: "Esmaltes", category: "Insumos", amount: 10, date: "2027-03-01", kind: "mensual" }).error?.issues[0]?.message)
      .toBe("El tipo de gasto debe ser fijo o variable");
  });
});

describe("repetir gastos fijos", () => {
  const e = (id: string, concept: string, date: string, kind: FixedExpenseSource["kind"] = "fixed", active = true): FixedExpenseSource => ({ id, concept, date, kind, active });

  it("mes anterior, incluso cruzando el año", () => {
    expect(previousMonth("2027-03")).toBe("2027-02");
    expect(previousMonth("2027-01")).toBe("2026-12");
  });

  it("propone los fijos activos del mes anterior que falten, con el día ajustado", () => {
    const list = [
      e("1", "Alquiler", "2027-01-31"),
      e("2", "Luz", "2027-01-10"),
      e("3", "Esmaltes", "2027-01-10", "variable"),
      e("4", "Seguro", "2027-01-05", "fixed", false),
      e("5", "  LUZ", "2027-02-09"), // ya cargada en febrero
      e("6", "Internet", "2026-12-01"), // de hace dos meses
    ];
    expect(fixedExpensesToCopy(list, "2027-02").map((c) => [c.source.id, c.date])).toEqual([["1", "2027-02-28"]]);
  });
});

describe("pagos y arqueos", () => {
  it("un pago de comisión tiene que ser mayor a cero", () => {
    const base = { employeeId: "emp-1", date: "2027-03-01", paymentMethod: "cash" };
    expect(createCommissionPaymentSchema.safeParse({ ...base, amount: 0 }).error?.issues[0]?.message).toBe("El monto debe ser mayor a cero");
    expect(createCommissionPaymentSchema.safeParse({ ...base, amount: 1500.5 }).success).toBe(true);
    expect(createCommissionPaymentSchema.safeParse({ ...base, employeeId: "", amount: 1 }).error?.issues[0]?.message).toBe("Seleccioná una empleada");
  });

  it("un arqueo no puede contar un monto negativo", () => {
    expect(createBalanceCheckSchema.safeParse({ account: "cash", counted: -1 }).error?.issues[0]?.message).toBe("El monto no puede ser negativo");
    expect(createBalanceCheckSchema.parse({ account: "transfer", counted: 0, notes: "  " }).notes).toBeUndefined();
  });
});

describe("búsqueda de /caja", () => {
  it("descarta valores inválidos sin romper", () => {
    expect(cajaSearchSchema.parse({ periodo: "anio", fecha: "2027-02-30", desde: "2027-03-01" })).toEqual({ periodo: undefined, fecha: undefined, desde: "2027-03-01", hasta: undefined });
  });
});
