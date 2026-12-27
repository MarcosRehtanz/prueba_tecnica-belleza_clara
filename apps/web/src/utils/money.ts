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

/** Versión con símbolo: `"$ 1.000,50"`. Espacio fino entre $ y el número. */
export function formatMoney(value: number): string {
  return `$\u00A0${formatAmount(value)}`;
}

const GROUPS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * Mascara texto de entrada de moneda al vuelo. Recibe lo que escribió el usuario
 * y devuelve `{ masked, numeric }`: cómo mostrarlo y qué número reportar.
 * Solo acepta dígitos y una coma decimal; ignora el resto.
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
    return { masked: "", numeric: 0 };
  }
  const [entero, decimal] = digitsAndComma.split(",");
  const numeric = Number(`${entero || "0"}${decimal !== undefined ? "." + decimal : ""}`);
  const maskedEntero = GROUPS.format(Number(entero || "0"));
  const masked = decimal !== undefined ? `${maskedEntero},${decimal}` : maskedEntero;
  return { masked, numeric };
}
