import { describe, expect, it } from "vitest";
import { formatAmount, formatMoney, maskMoneyInput } from "./money.js";

describe("formatAmount / formatMoney", () => {
  it("agrupa miles y fija 2 decimales", () => {
    expect(formatAmount(1000)).toBe("1.000,00");
    expect(formatAmount(100000)).toBe("100.000,00");
    expect(formatAmount(1000.5)).toBe("1.000,50");
    expect(formatAmount(6500)).toBe("6.500,00");
  });

  it("incluye el símbolo con espacio fino", () => {
    expect(formatMoney(1000.5)).toBe("$\u00A01.000,50");
  });

  it("negativos con el signo antes del símbolo", () => {
    expect(formatMoney(-2500)).toBe("-$\u00A02.500,00");
  });
});

describe("maskMoneyInput", () => {
  it("formatea miles mientras se tipea", () => {
    expect(maskMoneyInput("100000")).toEqual({ masked: "100.000", numeric: 100000 });
  });

  it("maneja la coma decimal", () => {
    expect(maskMoneyInput("1.000,5")).toEqual({ masked: "1.000,5", numeric: 1000.5 });
  });

  it("ignora caracteres no numéricos", () => {
    expect(maskMoneyInput("$100abc")).toEqual({ masked: "100", numeric: 100 });
  });

  it("colapsa comas múltiples a una sola", () => {
    expect(maskMoneyInput("1,,23").masked).toBe("1,23");
  });

  it("vacío o solo coma reportan NaN (el schema exige un monto, no guarda $0)", () => {
    expect(maskMoneyInput("")).toEqual({ masked: "", numeric: Number.NaN });
    expect(maskMoneyInput(",")).toEqual({ masked: "", numeric: Number.NaN });
  });

  it("corta en 2 decimales", () => {
    expect(maskMoneyInput("19,999")).toEqual({ masked: "19,99", numeric: 19.99 });
  });
});
