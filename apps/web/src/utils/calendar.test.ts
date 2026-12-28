import { describe, expect, it } from "vitest";
import {
  addDays,
  dayName,
  monthGrid,
  slotFor,
  daySlots,
  startOfWeek,
  toDateKey,
  weekDays,
  weekRangeLabel,
} from "./calendar.js";

describe("semana (lunes → domingo)", () => {
  it("2026-12-28 es lunes: la semana arranca ese mismo día", () => {
    expect(startOfWeek("2026-12-28")).toBe("2026-12-28");
    const w = weekDays("2026-12-28");
    expect(w).toHaveLength(7);
    expect(w[0]).toBe("2026-12-28");
    expect(w[6]).toBe("2027-01-03"); // cruza de año sin problema
  });

  it("un domingo pertenece a la semana que empezó el lunes anterior", () => {
    expect(startOfWeek("2027-01-03")).toBe("2026-12-28");
  });

  it("weekRangeLabel formato español", () => {
    expect(weekRangeLabel(weekDays("2026-12-28"))).toBe("28 diciembre – 3 enero 2027");
  });
});

describe("grilla mensual", () => {
  it("febrero 2026 empieza en lunes y cubre todo el mes", () => {
    const g = monthGrid("2026-02-15");
    expect(g[0]).toBe("2026-01-26"); // el 1/2 fue domingo: la grilla arranca el lunes anterior
    expect(dayName(g[0] ?? "")).toBe("lun");
    expect(g[g.length - 1] ?? "").toBe("2026-03-01"); // termina en domingo
    expect(g).toContain("2026-02-28");
  });

  it("diciembre 2026 incluye los bordes del mes anterior/siguiente", () => {
    const g = monthGrid("2026-12-28");
    expect(g[0]).toBe("2026-11-30");
    expect((g[g.length - 1] ?? "").localeCompare("2026-12-31")).toBeGreaterThanOrEqual(0);
  });
});

describe("franjas horarias", () => {
  const slots = daySlots();
  it("9:00–20:00 en pasos de 30 min", () => {
    expect(slots[0]).toBe("09:00");
    expect(slots).toHaveLength(22);
  });

  it("slotFor ubica la hora en su franja y clampa extremos", () => {
    expect(slotFor("09:47", slots)).toBe(1); // dentro de 09:30
    expect(slotFor("08:00", slots)).toBe(0); // antes del inicio → primer slot
    expect(slotFor("23:30", slots)).toBe(21); // después del fin → último slot
  });
});

describe("addDays/toDateKey", () => {
  it("cruza meses preservando medianoche local", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(toDateKey(new Date(2026, 11, 28))).toBe("2026-12-28");
  });
});
