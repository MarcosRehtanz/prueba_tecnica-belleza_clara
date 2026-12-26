import { describe, expect, it } from "vitest";
import { apiErrorBody, parseApiErrorBody, zodIssuesToApiIssues } from "./errors.js";
import { appointmentStatusSchema, pagedAppointmentsSchema } from "./schemas.js";

describe("zodIssuesToApiIssues", () => {
  it("aplana los caminos a notación de puntos", () => {
    const resultado = pagedAppointmentsSchema.safeParse({
      items: [
        { id: "1", clientName: "Ana", clientPhone: "123456", serviceId: "s", employeeId: "e", dateTime: "2026-12-20T09:30", status: "pending", priceSnapshot: 100 },
        { id: "2", clientName: "", clientPhone: "123456", serviceId: "s", employeeId: "e", dateTime: "nope", status: "pending", priceSnapshot: 100 },
      ],
      total: 2,
      page: 1,
      totalPages: 1,
      summary: { completedRevenue: 0, countByStatus: { pending: 2, completed: 0, cancelled: 0 } },
    });
    expect(resultado.success).toBe(false);
    if (resultado.success) return;
    const issues = zodIssuesToApiIssues(resultado.error);
    const caminos = issues.map((i) => i.path);
    expect(caminos).toContain("items.1.clientName");
    expect(caminos).toContain("items.1.dateTime");
  });

  it("aplana un error de campo raíz con camino vacío", () => {
    const resultado = appointmentStatusSchema.safeParse("no-show");
    expect(resultado.success).toBe(false);
    if (resultado.success) return;
    expect(zodIssuesToApiIssues(resultado.error)).toEqual([
      { path: "", message: "El estado de la cita debe ser pending, completed o cancelled" },
    ]);
  });
});

describe("parseApiErrorBody", () => {
  it("interpreta el cuerpo estándar", () => {
    const cuerpo = apiErrorBody("Datos incompletos", [{ path: "clientName", message: "El nombre de la clienta debe tener al menos 2 caracteres" }]);
    expect(parseApiErrorBody(cuerpo)).toEqual(cuerpo);
  });

  it("devuelve null para cuerpos fuera de formato", () => {
    expect(parseApiErrorBody("<html>502 Bad Gateway</html>")).toBeNull();
    expect(parseApiErrorBody(null)).toBeNull();
    expect(parseApiErrorBody({ message: "sin issues" })).toBeNull();
  });
});
