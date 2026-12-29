// Generado por `pnpm docs:manual` (e2e/manual/2-pdf.spec.ts): no editar a mano.
/** Manual del sistema en PDF (apps/web/public/manual). */
export const MANUAL_PDF = "/manual/ciruela-manual.pdf";

/** Página del PDF (contando la portada) en la que empieza cada sección. */
export const MANUAL_PAGINAS = {
  "intro": 3,
  "navegacion": 5,
  "catalogo": 8,
  "agenda": 11,
  "agendar": 15,
  "completar": 19,
  "clientas": 21,
  "caja": 23,
  "caja-resumen": 23,
  "caja-cuentas": 26,
  "caja-gastos": 28,
  "caja-comisiones": 29,
  "arquitectura": 33,
  "modelo": 34,
  "reglas": 35,
  "diseno": 36,
  "pruebas": 37,
  "ia": 38
} as const;

export type ManualSeccion = keyof typeof MANUAL_PAGINAS;
