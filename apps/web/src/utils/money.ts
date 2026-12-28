/**
 * Formato de moneda es-AR para toda la app: separador de miles con punto y
 * decimal con coma, fijo a 2 dígitos ($1.000,50). Sin dependencias externas.
 */
const MONEY = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `1000` → `"1.000,00"`; `1000.5` → `"1.000,50"`. No incluye el símbolo. */
export function formatAmount(value: number): string {
  return MONEY.format(value);
}

/** Versión con símbolo: `"$ 1.000,50"`; negativos como `"-$ 2.500,00"` (convención es-AR). */
export function formatMoney(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$\u00A0${formatAmount(Math.abs(value))}`;
}

const GROUPS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * Mascara texto de entrada de moneda al vuelo. Recibe lo que escribió el usuario
 * y devuelve `{ masked, numeric }`: cómo mostrarlo y qué número reportar.
 * Solo acepta dígitos y una coma decimal (máximo 2 decimales); ignora el resto.
 * Un campo VACÍO reporta `NaN` (no 0): así Zod muestra "Ingresá un monto
 * válido" en vez de guardar $0 en silencio en un campo obligatorio.
 */
export function maskMoneyInput(raw: string): { masked: string; numeric: number } {
  // Conserva dígitos y coma; colapsa comas múltiples a una sola.
  const seenComma = { v: false };
  let digitsAndComma = "";
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") digitsAndComma += ch;
    else if (ch === "," && !seenComma.v) { digitsAndComma += ","; seenComma.v = true; }
  }
  if (digitsAndComma === "" || digitsAndComma === ",") {
    return { masked: "", numeric: Number.NaN };
  }
  const [entero, decimalRaw] = digitsAndComma.split(",");
  const decimal = decimalRaw === undefined ? undefined : decimalRaw.slice(0, 2);
  const numeric = Number(`${entero || "0"}${decimal !== undefined ? "." + decimal : ""}`);
  const maskedEntero = GROUPS.format(Number(entero || "0"));
  const masked = decimal !== undefined ? `${maskedEntero},${decimal}` : maskedEntero;
  return { masked, numeric };
}

/** Monto abreviado para ejes y etiquetas chicas: `$ 950`, `$ 12 mil`, `$ 1,2 M`. */
export function formatCompactMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const fmt = (n: number, digits: number) => n.toLocaleString("es-AR", { maximumFractionDigits: digits });
  if (abs >= 1_000_000) return `${sign}$ ${fmt(abs / 1_000_000, 1)} M`;
  if (abs >= 1_000) return `${sign}$ ${fmt(abs / 1_000, abs >= 10_000 ? 0 : 1)} mil`;
  return `${sign}$ ${fmt(abs, 0)}`;
}
