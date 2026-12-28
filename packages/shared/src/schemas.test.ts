import { describe, expect, it } from "vitest";
import {
  appointmentFiltersSchema,
  appointmentStatusSchema,
  appointmentSummarySchema,
  createAppointmentSchema,
  createEmployeeSchema,
  createServiceSchema,
  pagedAppointmentsSchema,
  updateStatusSchema,
} from "./schemas.js";

/** Siempre en el futuro: la regla de F1 rechaza fechas pasadas al crear. */
const FUTURA = "2027-03-10T09:30";

const citaValida = {
  clientName: "María González",
  clientPhone: "+54 11 5555-1234",
  serviceId: "srv-1",
  employeeId: "emp-1",
  dateTime: FUTURA,
  notes: "Primera visita",
};

describe("createServiceSchema", () => {
  it("acepta un servicio válido", () => {
    expect(createServiceSchema.safeParse({ name: "Manicura", durationMin: 45, price: 8000, category: "UNAS" }).success).toBe(true);
  });

  it("rechaza una categoría fuera del enum con mensaje en español", () => {
    const result = createServiceSchema.safeParse({ name: "Masaje", durationMin: 60, price: 12000, category: "spa" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.message.startsWith("La categoría debe ser"))).toBe(true);
  });

  it.each([
    [{ name: "M", durationMin: 45, price: 8000, category: "UNAS" }, "name", "El nombre del servicio debe tener al menos 2 caracteres"],
    [{ name: "Manicura", durationMin: 3, price: 8000, category: "UNAS" }, "durationMin", "La duración mínima es de 5 minutos"],
    [{ name: "Manicura", durationMin: 45.5, price: 8000, category: "UNAS" }, "durationMin", "La duración debe ser una cantidad entera de minutos"],
    [{ name: "Manicura", durationMin: 45, price: -1, category: "UNAS" }, "price", "El precio no puede ser negativo"],
  ])("rechaza %j con el mensaje en el campo %j", (input, path, message) => {
    const result = createServiceSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((i) => i.path[0] === path);
    expect(issue?.message).toBe(message);
  });
});

describe("createEmployeeSchema", () => {
  it("acepta una empleada válida", () => {
    expect(createEmployeeSchema.safeParse({ name: "Lucía Paredes", specialty: "Uñas acrílicas" }).success).toBe(true);
  });

  it("exige especialidad con al menos 2 caracteres", () => {
    const result = createEmployeeSchema.safeParse({ name: "Lucía", specialty: "U" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("La especialidad debe tener al menos 2 caracteres");
  });
});

describe("createAppointmentSchema", () => {
  it("acepta una cita futura válida", () => {
    expect(createAppointmentSchema.safeParse(citaValida).success).toBe(true);
  });

  it("acepta sin notas (campo opcional)", () => {
    expect(createAppointmentSchema.safeParse({ ...citaValida, notes: undefined }).success).toBe(true);
  });

  it("mantiene el mensaje exacto del núcleo obligatorio", () => {
    const result = createAppointmentSchema.safeParse({ ...citaValida, clientName: "M" });
    expect(result.error?.issues[0]?.message).toBe("El nombre de la clienta debe tener al menos 2 caracteres");
  });

  it.each([
    [{ ...citaValida, clientPhone: "abc" }, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)"],
    [{ ...citaValida, clientPhone: "12345" }, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)"],
    [{ ...citaValida, serviceId: "" }, "Seleccioná un servicio"],
    [{ ...citaValida, employeeId: "" }, "Seleccioná una empleada"],
    [{ ...citaValida, dateTime: "2027-03-10" }, "La fecha y hora deben tener el formato AAAA-MM-DDTHH:mm"],
    [{ ...citaValida, dateTime: "2027-02-30T10:00" }, "La fecha y hora no existe en el calendario"],
    [{ ...citaValida, dateTime: "2027-03-10T25:00" }, "La fecha y hora no existe en el calendario"],
    [{ ...citaValida, dateTime: "2020-05-20T10:00" }, "La cita no puede ser en el pasado"],
    [{ ...citaValida, notes: "x".repeat(501) }, "Las notas no pueden superar los 500 caracteres"],
  ])("rechaza %j", (input, message) => {
    const result = createAppointmentSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.message === message)).toBe(true);
  });
});

describe("appointmentStatusSchema / updateStatusSchema", () => {
  it("acepta los tres estados conocidos", () => {
    for (const status of ["pending", "completed", "cancelled"]) {
      expect(appointmentStatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it("rechaza estados desconocidos con mensaje en español", () => {
    const result = appointmentStatusSchema.safeParse("no-show");
    expect(result.error?.issues[0]?.message).toBe("El estado de la cita debe ser pending, completed o cancelled");
  });

  it("updateStatusSchema no permite volver a pending", () => {
    const result = updateStatusSchema.safeParse({ status: "pending" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("El nuevo estado debe ser completed o cancelled");
  });
});

describe("appointmentFiltersSchema (coerción desde la URL)", () => {
  it("aplica defaults cuando no viene nada", () => {
    expect(appointmentFiltersSchema.parse({})).toEqual({ page: 1, limit: 10 });
  });

  it("coacciona strings de query a números", () => {
    expect(appointmentFiltersSchema.parse({ page: "3", limit: "20" })).toEqual({ page: 3, limit: 20 });
  });

  it("convierte búsqueda vacía en undefined", () => {
    expect(appointmentFiltersSchema.parse({ q: "   " }).q).toBeUndefined();
    expect(appointmentFiltersSchema.parse({ q: " maria " }).q).toBe("maria");
  });

  it.each([
    [{ page: "0" }, "La página debe ser 1 o más"],
    [{ page: "x" }, "La página debe ser un número"],
    [{ limit: "51" }, "La cantidad por página no puede superar 50"],
    [{ status: "bogus" }, "El estado de la cita debe ser pending, completed o cancelled"],
    [{ q: "x".repeat(101) }, "La búsqueda no puede superar los 100 caracteres"],
  ])("rechaza %j", (input, message) => {
    const result = appointmentFiltersSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe("appointmentSummarySchema / pagedAppointmentsSchema", () => {
  const cita = {
    id: "cit-1",
    ...citaValida,
    dateTime: "2026-12-20T09:30",
    status: "completed" as const,
    priceSnapshot: 8000,
  };

  it("valida una respuesta paginada completa", () => {
    const respuesta = {
      items: [cita],
      total: 1,
      page: 1,
      totalPages: 1,
      summary: { completedRevenue: 8000, countByStatus: { pending: 0, completed: 1, cancelled: 0 } },
    };
    expect(pagedAppointmentsSchema.safeParse(respuesta).success).toBe(true);
  });

  it("exige summary con los tres estados contados", () => {
    expect(appointmentSummarySchema.safeParse({ completedRevenue: 0, countByStatus: { pending: 1 } }).success).toBe(false);
  });

  it("una cita persistida puede tener fecha pasada", () => {
    expect(pagedAppointmentsSchema.safeParse({
      items: [cita],
      total: 1,
      page: 1,
      totalPages: 1,
      summary: { completedRevenue: 8000, countByStatus: { pending: 0, completed: 1, cancelled: 0 } },
    }).success).toBe(true);
  });
});
