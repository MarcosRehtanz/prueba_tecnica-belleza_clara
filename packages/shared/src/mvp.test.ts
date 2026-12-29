import { describe, expect, it } from "vitest";
import { canComplete, createCashTransferSchema, studioToday, updateAppointmentSchema, updateAppointmentSchemaFor } from "./schemas.js";

describe("completar solo citas de hoy o anteriores", () => {
  it("compara el día en la zona del estudio", () => {
    expect(canComplete("2027-03-15T23:59", "2027-03-15")).toBe(true);
    expect(canComplete("2027-03-14T09:00", "2027-03-15")).toBe(true);
    expect(canComplete("2027-03-16T00:00", "2027-03-15")).toBe(false);
  });
});

describe("reprogramar una cita", () => {
  const year = Number(studioToday().slice(0, 4)) + 1;
  it("valida con los mismos mensajes que el alta (fecha pasada, servicio, precio)", () => {
    const ok = { serviceId: "srv-1", employeeId: "emp-1", dateTime: `${year}-05-05T10:00`, precioCobrado: 9000, notes: "  " };
    expect(updateAppointmentSchema.parse(ok).notes).toBeUndefined();
    expect(updateAppointmentSchemaFor(`${year}-05-05T10:00`).safeParse({ ...ok, dateTime: "2000-01-01T10:00" }).error?.issues[0]?.message).toBe("La cita no puede ser en el pasado");
    expect(updateAppointmentSchema.safeParse({ ...ok, serviceId: "" }).error?.issues[0]?.message).toBe("Seleccioná un servicio");
    expect(updateAppointmentSchema.safeParse({ ...ok, precioCobrado: -1 }).error?.issues[0]?.message).toBe("El precio no puede ser negativo");
  });

  it("una cita con fecha pasada se corrige sin moverla; a otra fecha pasada, no", () => {
    const ok = { serviceId: "srv-1", employeeId: "emp-1", dateTime: "2000-01-01T10:00", precioCobrado: 9000, notes: "trajo su esmalte" };
    const schema = updateAppointmentSchemaFor("2000-01-01T10:00");
    expect(schema.safeParse(ok).success).toBe(true);
    expect(schema.safeParse({ ...ok, dateTime: "2000-01-01T11:00" }).error?.issues[0]?.message).toBe("La cita no puede ser en el pasado");
    expect(schema.safeParse({ ...ok, dateTime: `${year}-05-05T10:00` }).success).toBe(true);
    expect(updateAppointmentSchema.safeParse(ok).success).toBe(true); // la base solo valida el formato
  });
});

describe("retiros y movimientos entre cuentas", () => {
  const base = { amount: 100, date: "2027-03-01" };
  it("el pase necesita un destino distinto del origen", () => {
    expect(createCashTransferSchema.safeParse({ ...base, kind: "transfer", from: "cash" }).error?.issues[0]?.message).toBe("Elegí a qué cuenta entra la plata");
    expect(createCashTransferSchema.safeParse({ ...base, kind: "transfer", from: "cash", to: "cash" }).error?.issues[0]?.message).toBe("La cuenta de destino tiene que ser distinta de la de origen");
    expect(createCashTransferSchema.safeParse({ ...base, kind: "transfer", from: "cash", to: "transfer" }).success).toBe(true);
  });
  it("un retiro es mayor a cero", () => {
    expect(createCashTransferSchema.safeParse({ ...base, kind: "withdrawal", from: "transfer", amount: 0 }).error?.issues[0]?.message).toBe("El monto debe ser mayor a cero");
  });
});
