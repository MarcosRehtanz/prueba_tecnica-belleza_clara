import { test, type Page } from "@playwright/test";
import { marked } from "marked";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Etapa 2 del manual en PDF: convierte docs/manual-sistema/manual.md (con las
 * capturas de la etapa 1) en un PDF A4 con portada, índice paginado y pie, y
 * escribe la tabla de páginas que usa la app para abrir cada sección.
 *
 * Marcas propias del Markdown:
 * - `# Título {#id}` capítulo; `# Título {.parte}` divisor de parte; `## Título {#id}` sección con ancla.
 * - `![epígrafe](capturas/x.png){.media|.angosta|.alta}`; imágenes en líneas seguidas van en fila.
 * - Las citas (`>`) son los recuadros "Detrás de escena".
 *
 * Las páginas salen de los destinos de los enlaces del índice (no de buscar texto).
 */
const DOCS = new URL("../../docs/manual-sistema/", import.meta.url).pathname;
const PDF_SALIDA = new URL("../../apps/web/public/manual/ciruela-manual.pdf", import.meta.url).pathname;
const PAGINAS_SALIDA = new URL("../../apps/web/src/manual/paginas.ts", import.meta.url).pathname;
const TMP = `${DOCS}build/`;

interface Entrada { tipo: "parte" | "capitulo" | "seccion"; titulo: string; id: string; numero?: number }

function escapar(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Markdown → HTML del cuerpo + entradas del índice. */
function cuerpo(md: string): { html: string; entradas: Entrada[] } {
  const entradas: Entrada[] = [];
  let capitulo = 0;
  let parte = 0;
  const lineas = md.split("\n");
  const salida: string[] = [];
  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i] ?? "";
    const titulo = /^(#{1,2}) (.+?)(?: \{([#.])([\w-]+)\})?\s*$/.exec(linea);
    if (titulo) {
      const [, nivel, texto = "", marca, valor = ""] = titulo;
      const inline = marked.parseInline(texto) as string;
      if (nivel === "#" && marca === "." && valor === "parte") {
        parte++;
        entradas.push({ tipo: "parte", titulo: texto, id: `parte-${parte}` });
        salida.push(`<section class="parte"><p class="parte-rotulo">Parte ${parte}</p><h1 class="parte-titulo">${inline}</h1></section>`, "");
      } else if (nivel === "#") {
        capitulo++;
        const id = marca === "#" ? valor : `cap-${capitulo}`;
        entradas.push({ tipo: "capitulo", titulo: texto, id, numero: capitulo });
        salida.push(`<h1 id="${id}" class="capitulo"><span class="num">${capitulo}</span> ${inline}</h1>`, "");
      } else if (marca === "#") {
        entradas.push({ tipo: "seccion", titulo: texto, id: valor });
        salida.push(`<h2 id="${valor}">${inline}</h2>`, "");
      } else {
        salida.push(linea);
      }
      continue;
    }
    // imágenes seguidas → una fila de figuras
    const figuras: string[] = [];
    let j = i;
    for (;;) {
      const img = /^!\[([^\]]*)\]\(capturas\/([\w-]+)\.(?:png|jpg)\)(?:\{\.([\w-]+)\})?\s*$/.exec(lineas[j] ?? "");
      if (!img) break;
      const [, alt = "", archivo = "", clase = ""] = img;
      figuras.push(`<figure class="${clase}"><img src="../capturas/${archivo}.jpg" alt="${escapar(alt)}"><figcaption>${escapar(alt)}</figcaption></figure>`);
      j++;
    }
    if (figuras.length) {
      salida.push(figuras.length > 1 ? `<div class="figuras">${figuras.join("")}</div>` : (figuras[0] ?? ""), "");
      i = j - 1;
      continue;
    }
    salida.push(linea);
  }
  const html = (marked.parse(salida.join("\n")) as string)
    .replaceAll("<blockquote>", '<aside class="detras">')
    .replaceAll("</blockquote>", "</aside>");
  return { html, entradas };
}

function indice(entradas: Entrada[], paginas: Record<string, number>): string {
  const filas = entradas.map((e) => {
    const pag = paginas[e.id] ?? 0;
    if (e.tipo === "parte") return `<div class="grupo">${e.id.replace("parte-", "Parte ")} · ${escapar(e.titulo)}</div>`;
    const n = e.tipo === "capitulo" ? `<span class="n">${e.numero}</span>` : '<span class="n"></span>';
    return `<a class="${e.tipo}" href="#${e.id}">${n}${escapar(e.titulo)}<span class="puntos"></span><span class="pag">${pag || "00"}</span></a>`;
  });
  return `<section class="indice"><h1>Índice</h1>${filas.join("")}</section>`;
}

const CSS = readFileSync(`${DOCS}manual.css`, "utf8");

function documento(html: string, entradas: Entrada[], paginas: Record<string, number>): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${indice(entradas, paginas)}${html}</body></html>`;
}

const PIE = `<div style="width:100%;font-family:'Noto Sans',sans-serif;font-size:7.5pt;color:#8a7d83;padding:0 17mm;display:flex;justify-content:space-between">
  <span>Ciruela · Manual del sistema</span><span class="pageNumber"></span></div>`;

async function imprimir(page: Page, archivo: string, html: string, pie: boolean): Promise<Uint8Array> {
  writeFileSync(archivo, html);
  await page.goto(`file://${archivo}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  return page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: pie, headerTemplate: "<span></span>", footerTemplate: PIE });
}

/** Página (del cuerpo, 1 = índice) a la que lleva cada enlace del índice. */
async function ubicar(pdf: Uint8Array, entradas: Entrada[]): Promise<Record<string, number>> {
  const doc = await getDocument({ data: new Uint8Array(pdf) }).promise;
  const res: Record<string, number> = {};
  for (const e of entradas) {
    if (e.tipo === "parte") continue;
    const dest = await doc.getDestination(e.id);
    const ref = dest?.[0];
    if (!ref || typeof ref !== "object") throw new Error(`sin destino para #${e.id}`);
    res[e.id] = (await doc.getPageIndex(ref as { num: number; gen: number })) + 1;
  }
  return res;
}

test("manual en PDF", async ({ page }) => {
  mkdirSync(TMP, { recursive: true });
  const { html, entradas } = cuerpo(readFileSync(`${DOCS}manual.md`, "utf8"));

  // pasada 1: ubicar las páginas; pasada 2: escribirlas en el índice (mismo largo)
  const borrador = await imprimir(page, `${TMP}cuerpo.html`, documento(html, entradas, {}), true);
  const paginas = await ubicar(borrador, entradas);
  const final = await imprimir(page, `${TMP}cuerpo.html`, documento(html, entradas, paginas), true);
  const verificadas = await ubicar(final, entradas);
  if (JSON.stringify(verificadas) !== JSON.stringify(paginas)) throw new Error("el índice movió las páginas");

  const logo = readFileSync(`${DOCS}logo-blanco.svg`, "utf8");
  const portadaHtml = readFileSync(`${DOCS}portada.html`, "utf8").replace("{{logo}}", logo);
  const portada = await imprimir(page, `${TMP}portada.html`, portadaHtml, false);

  const pdf = await PDFDocument.create();
  for (const parte of [portada, final]) {
    const origen = await PDFDocument.load(parte);
    for (const hoja of await pdf.copyPages(origen, origen.getPageIndices())) pdf.addPage(hoja);
  }
  pdf.setTitle("Ciruela — Manual del sistema");
  pdf.setLanguage("es-AR");
  mkdirSync(new URL(".", `file://${PDF_SALIDA}`).pathname, { recursive: true });
  writeFileSync(PDF_SALIDA, await pdf.save());

  // en el archivo final la portada es la página 1: el cuerpo empieza en la 2
  const fisicas = Object.fromEntries(Object.entries(paginas).map(([id, n]) => [id, n + 1]));
  writeFileSync(
    PAGINAS_SALIDA,
    `// Generado por \`pnpm docs:manual\` (e2e/manual/2-pdf.spec.ts): no editar a mano.\n` +
      `/** Manual del sistema en PDF (apps/web/public/manual). */\n` +
      `export const MANUAL_PDF = "/manual/ciruela-manual.pdf";\n\n` +
      `/** Página del PDF (contando la portada) en la que empieza cada sección. */\n` +
      `export const MANUAL_PAGINAS = ${JSON.stringify(fisicas, null, 2)} as const;\n\n` +
      `export type ManualSeccion = keyof typeof MANUAL_PAGINAS;\n`,
  );
});
