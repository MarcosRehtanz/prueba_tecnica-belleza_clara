import { describe, expect, it } from "vitest";
import { resolvePeriod, shiftPeriod } from "./period.js";

const HOY = "2027-03-15";

describe("resolvePeriod", () => {
  it("por defecto: el mes de hoy, comparado contra los mismos días del anterior", () => {
    const p = resolvePeriod({}, HOY);
    expect(p).toMatchObject({ periodo: "mes", from: "2027-03-01", to: "2027-03-31", label: "marzo 2027", current: true });
    expect(p.previous).toEqual({ from: "2027-02-01", to: "2027-02-15", label: "vs. 1–15 feb" });
  });

  it("un mes ya cerrado se compara contra el anterior completo", () => {
    const p = resolvePeriod({ periodo: "mes", fecha: "2027-01-20" }, HOY);
    expect(p).toMatchObject({ from: "2027-01-01", to: "2027-01-31", current: false });
    expect(p.previous).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("el 31 en curso no se pasa del fin del mes anterior", () => {
    const p = resolvePeriod({ periodo: "mes" }, "2027-03-31");
    expect(p.previous).toMatchObject({ from: "2027-02-01", to: "2027-02-28" });
  });

  it("semana de lunes a domingo; en curso, contra los mismos días", () => {
    const p = resolvePeriod({ periodo: "semana" }, HOY); // lunes 15
    expect(p).toMatchObject({ from: "2027-03-15", to: "2027-03-21" });
    expect(p.previous).toMatchObject({ from: "2027-03-08", to: "2027-03-08" });
  });

  it("día: contra el día anterior", () => {
    expect(resolvePeriod({ periodo: "dia", fecha: "2027-03-01" }, HOY).previous).toMatchObject({ from: "2027-02-28", to: "2027-02-28" });
  });

  it("rango: ordena las puntas y compara contra el mismo largo justo antes", () => {
    const p = resolvePeriod({ periodo: "rango", desde: "2027-01-10", hasta: "2027-01-01" }, HOY);
    expect(p).toMatchObject({ from: "2027-01-01", to: "2027-01-10" });
    expect(p.previous).toMatchObject({ from: "2026-12-22", to: "2026-12-31" });
  });
});

describe("shiftPeriod", () => {
  it("mes siguiente y anterior desde cualquier día", () => {
    expect(shiftPeriod({ periodo: "mes", fecha: "2027-01-31" }, 1, HOY).fecha).toBe("2027-02-01");
    expect(shiftPeriod({ periodo: "mes", fecha: "2027-03-31" }, -1, HOY).fecha).toBe("2027-02-01");
  });

  it("rango: se corre su propio largo", () => {
    expect(shiftPeriod({ periodo: "rango", desde: "2027-03-01", hasta: "2027-03-10" }, 1, HOY)).toMatchObject({ desde: "2027-03-11", hasta: "2027-03-20" });
  });
});
