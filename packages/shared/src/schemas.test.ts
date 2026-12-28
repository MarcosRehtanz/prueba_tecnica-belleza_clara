import { describe, expect, it } from "vitest";
import {
  appointmentFiltersSchema,
  appointmentStatusSchema,
  createAppointmentSchema,
  createClientSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
  pagedAppointmentsSchema,
  updateStatusSchema,
  agendaSearchSchema,
  hasAtMostTwoDecimals,
  studioNow,
  studioToday,
  expenseCategoryKey,
} from "./schemas.js";

/** Siempre en el futuro (el año que viene): la regla rechaza fechas pasadas al crear. */
const FUTURA = `${Number(studioToday().slice(0, 4)) + 1}-03-10T09:30`;

const citaValida = {
  clientName: "María González",
  clientPhone: "+54 11 5555-1234",
  serviceId: "srv-1",
  employeeId: "emp-1",
  dateTime: FUTURA,
  notes: "Primera visita",
};

describe("createServiceSchema", () => {
  it("acepta un servicio válido (sin duración, con activo por defecto)", () => {
    const r = createServiceSchema.parse({ name: "Manicura", price: 8000, category: "UNAS" });
    expect(r.active).toBe(true);
    expect("durationMin" in r).toBe(false);
  });

  it("rechaza una categoría fuera del enum con mensaje en español", () => {
    const result = createServiceSchema.safeParse({ name: "Masaje", price: 12000, category: "spa" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.message.startsWith("La categoría debe ser"))).toBe(true);
  });

  it.each([
    [{ name: "M", price: 8000, category: "UNAS" }, "name", "El nombre del servicio debe tener al menos 2 caracteres"],
    [{ name: "Manicura", price: -1, category: "UNAS" }, "price", "El precio no puede ser negativo"],
  ])("rechaza %j con el mensaje en el campo %j", (input, path, message) => {
    const result = createServiceSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((i) => i.path[0] === path);
    expect(issue?.message).toBe(message);
  });
});

describe("createEmployeeSchema", () => {
  it("acepta una empleada válida (especialidad opcional, activa por defecto)", () => {
    const r = createEmployeeSchema.parse({ name: "Lucía Paredes" });
    expect(r.active).toBe(true);
    expect(r.specialty).toBeUndefined();
  });
});

describe("createClientSchema", () => {
  it("acepta clienta válida y rechaza teléfono inválido con el mismo mensaje", () => {
    expect(createClientSchema.safeParse({ name: "Ana", phone: "+54 11 5555-1234" }).success).toBe(true);
    const bad = createClientSchema.safeParse({ name: "Ana", phone: "abc" });
    expect(bad.error?.issues[0]?.message).toBe("El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)");
  });
});

describe("createExpenseSchema", () => {
  it("acepta gasto válido", () => {
    expect(createExpenseSchema.safeParse({ concept: "Esmaltes", category: "Insumos", amount: 15000.5, date: "2026-12-01" }).success).toBe(true);
  });
  it("rechaza fecha inválida con mensaje en español", () => {
    const r = createExpenseSchema.safeParse({ concept: "Esmaltes", category: "Insumos", amount: 100, date: "2026-02-30" });
    expect(r.error?.issues.some((i) => i.message === "La fecha no existe en el calendario")).toBe(true);
  });
});

describe("createAppointmentSchema", () => {
  it("acepta una cita futura válida (precioCobrado opcional)", () => {
    expect(createAppointmentSchema.safeParse(citaValida).success).toBe(true);
  });

  it("acepta precioCobrado ajustado", () => {
    expect(createAppointmentSchema.safeParse({ ...citaValida, precioCobrado: 9500.5 }).success).toBe(true);
  });

  it("acepta sin notas (campo opcional)", () => {
    expect(createAppointmentSchema.safeParse({ ...citaValida, notes: undefined }).success).toBe(true);
  });

  it("acepta solo clientId (clienta existente elegida del listado)", () => {
    const { clientName: _n, clientPhone: _t, ...resto } = citaValida;
    expect(createAppointmentSchema.safeParse({ ...resto, clientId: "cli-1" }).success).toBe(true);
  });

  it("rechaza sin clientId ni nombre/teléfono con mensaje claro", () => {
    const { clientName: _n, clientPhone: _t, ...resto } = citaValida;
    const r = createAppointmentSchema.safeParse(resto);
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.message.startsWith("Elegí una clienta existente"))).toBe(true);
  });

  it("mantiene el mensaje exacto del núcleo obligatorio", () => {
    const result = createAppointmentSchema.safeParse({ ...citaValida, clientName: "M" });
    expect(result.error?.issues[0]?.message).toBe("El nombre de la clienta debe tener al menos 2 caracteres");
  });

  it.each([
    [{ ...citaValida, clientPhone: "abc" }, "El teléfono debe tener entre 6 y 20 caracteres (dígitos, espacios, guiones y un + inicial opcional)"],
    [{ ...citaValida, serviceId: "" }, "Seleccioná un servicio"],
    [{ ...citaValida, employeeId: "" }, "Seleccioná una empleada"],
    [{ ...citaValida, dateTime: "2027-03-10" }, "La fecha y hora deben tener el formato AAAA-MM-DDTHH:mm"],
    [{ ...citaValida, dateTime: "2027-02-30T10:00" }, "La fecha y hora no existe en el calendario"],
    [{ ...citaValida, dateTime: "2020-05-20T10:00" }, "La cita no puede ser en el pasado"],
    [{ ...citaValida, precioCobrado: -1 }, "El precio no puede ser negativo"],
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
    expect(appointmentFiltersSchema.parse({})).toMatchObject({ page: 1, limit: 10 });
  });

  it("coacciona strings de query a números y acepta alias/fecha", () => {
    const r = appointmentFiltersSchema.parse({ page: "2", limit: "20", categoria: "UNAS", estado: "pending", fecha: "2026-12-01", q: " maria " });
    expect(r.page).toBe(2);
    expect(r.categoria).toBe("UNAS");
    expect(r.estado).toBe("pending");
    expect(r.fecha).toBe("2026-12-01");
    expect(r.q).toBe("maria");
  });

  it("rechaza fecha inválida con mensaje en español", () => {
    const result = appointmentFiltersSchema.safeParse({ fecha: "2026-02-30" });
    expect(result.error?.issues.some((i) => i.message === "La fecha no existe en el calendario")).toBe(true);
  });
});

describe("pagedAppointmentsSchema", () => {
  it("valida una respuesta paginada completa (con precioCobrado)", () => {
    const respuesta = {
      items: [{ id: "cit-1", clientId: "cli-1", clientName: "María", clientPhone: "1155551234", serviceId: "srv-1", employeeId: "emp-1", dateTime: "2026-12-20T09:30", status: "completed", precioCobrado: 8000, serviceName: "Manicura", employeeName: "Lucía" }],
      total: 1,
      page: 1,
      totalPages: 1,
      summary: { completedRevenue: 8000, countByStatus: { pending: 0, completed: 1, cancelled: 0 } },
    };
    expect(pagedAppointmentsSchema.safeParse(respuesta).success).toBe(true);
  });
});

describe("montos con 2 decimales (coma flotante)", () => {
  it.each([19.99, 4.35, 8.2, 1.1, 0.29, 2509.99, 15000.5, 9000])("acepta %s", (n) => {
    expect(hasAtMostTwoDecimals(n)).toBe(true);
    expect(createServiceSchema.safeParse({ name: "Corte", category: "PELO", price: n }).success).toBe(true);
    expect(createExpenseSchema.safeParse({ concept: "Algodón", category: "Insumos", amount: n, date: "2026-12-01" }).success).toBe(true);
  });
  it.each([1.234, 0.001, 19.999])("rechaza %s con el mensaje de decimales", (n) => {
    const r = createServiceSchema.safeParse({ name: "Corte", category: "PELO", price: n });
    expect(r.error?.issues[0]?.message).toBe("El precio admite hasta 2 decimales");
  });
  it("rechaza NaN e Infinity", () => {
    expect(createExpenseSchema.safeParse({ concept: "Algodón", category: "Insumos", amount: Number.NaN, date: "2026-12-01" }).success).toBe(false);
    expect(createExpenseSchema.safeParse({ concept: "Algodón", category: "Insumos", amount: Infinity, date: "2026-12-01" }).success).toBe(false);
  });
});

describe("teléfono: 6–20 caracteres en total, solo espacios comunes", () => {
  const phone = (p: string) => createClientSchema.safeParse({ name: "Ana", phone: p }).success;
  it("cuenta el + dentro del largo", () => {
    expect(phone("+12345")).toBe(true); // 6
    expect(phone("+1234567890123456789")).toBe(true); // 20
    expect(phone("+12345678901234567890")).toBe(false); // 21
    expect(phone("12345")).toBe(false); // 5
  });
  it("rechaza tabs y saltos de línea", () => {
    expect(phone("123\t456")).toBe(false);
    expect(phone("123\n456")).toBe(false);
  });
});

describe("textos obligatorios se recortan antes de medir", () => {
  it("rechaza nombres de solo espacios", () => {
    expect(createClientSchema.safeParse({ name: "   ", phone: "1155551234" }).success).toBe(false);
    expect(createServiceSchema.safeParse({ name: "  ", category: "PELO", price: 1 }).success).toBe(false);
    expect(createEmployeeSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(createExpenseSchema.safeParse({ concept: "  ", category: "Insumos", amount: 1, date: "2026-12-01" }).success).toBe(false);
  });
  it("especialidad opcional, pero si viene tiene 2–60 caracteres", () => {
    expect(createEmployeeSchema.safeParse({ name: "Lucía", specialty: "" }).success).toBe(true);
    expect(createEmployeeSchema.safeParse({ name: "Lucía", specialty: "U" }).error?.issues[0]?.message).toBe("La especialidad debe tener al menos 2 caracteres");
  });
});

describe("zona horaria del estudio", () => {
  it("convierte un instante UTC a la hora de Buenos Aires (UTC-3)", () => {
    expect(studioNow(new Date("2026-12-28T13:05:00Z"))).toBe("2026-12-28T10:05");
    // 01:30 UTC del 29 todavía es 28 en Argentina
    expect(studioToday(new Date("2026-12-29T01:30:00Z"))).toBe("2026-12-28");
  });
});

describe("agendaSearchSchema [4]", () => {
  it("descarta valores inválidos en vez de romper la pantalla", () => {
    const r = agendaSearchSchema.parse({ estado: "foo", view: "xx", page: "-3", fecha: "2026-13-01", categoria: "X", q: "ana" });
    expect(r).toEqual({ q: "ana", estado: undefined, categoria: undefined, fecha: undefined, view: undefined, page: undefined });
  });
});

describe("gastos: categoría, rubro y empleada", () => {
  const base = { concept: "Esmaltes", category: "  Insumos   uñas ", amount: 100, date: "2026-12-01" };
  it("normaliza la categoría y toma los opcionales vacíos como ausentes", () => {
    const r = createExpenseSchema.parse({ ...base, serviceCategory: "", employeeId: "" });
    expect(r).toMatchObject({ category: "Insumos uñas", serviceCategory: undefined, employeeId: undefined });
  });
  it("acepta rubro y empleada válidos; rechaza un rubro inexistente", () => {
    expect(createExpenseSchema.parse({ ...base, serviceCategory: "UNAS", employeeId: "emp-1" })).toMatchObject({ serviceCategory: "UNAS", employeeId: "emp-1" });
    expect(createExpenseSchema.safeParse({ ...base, serviceCategory: "OTRO" }).success).toBe(false);
  });
  it("la clave de categoría ignora mayúsculas y espacios", () => {
    expect(expenseCategoryKey(" INSUMOS   Uñas")).toBe(expenseCategoryKey("insumos uñas"));
  });
});
