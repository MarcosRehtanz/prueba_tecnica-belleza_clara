import type { CSSProperties, JSX, ReactNode } from "react";
import { formatCompactMoney, formatMoney } from "../../utils/money.js";
import styles from "./Charts.module.css";

/** Ranura de la paleta categórica (tokens --viz-1..3, orden fijo). */
export type VizSlot = 1 | 2 | 3;

/** Color de la marca y del texto que va ADENTRO de ella (blanco o casi negro según la luminancia). */
const slotColor = (slot: VizSlot): CSSProperties => ({ ["--c" as string]: `var(--viz-${slot})`, ["--on" as string]: `var(--viz-${slot}-on)` });
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

export interface Part {
  key: string;
  label: string;
  value: number;
  slot: VizSlot;
}

/**
 * Barra segmentada alta: un total partido en partes (≤ 6). Cada bloque imprime
 * su porcentaje adentro si entra; la leyenda nombra las partes con su monto.
 * El nombre accesible da cada parte con monto y porcentaje.
 */
export function SegmentedBar({ parts, label, legend = true }: { parts: Part[]; label: string; legend?: boolean }): JSX.Element {
  const total = parts.reduce((t, p) => t + Math.max(0, p.value), 0);
  const visible = parts.filter((p) => p.value > 0);
  const summary = `${label}: ${parts.map((p) => `${p.label} ${formatMoney(p.value)} (${pct(p.value, total)} %)`).join(", ")}`;
  return (
    <div className={styles.segmented}>
      <div className={styles.segBar} role="img" aria-label={summary}>
        {visible.map((p) => {
          const share = pct(p.value, total);
          return (
            <span key={p.key} className={styles.seg} style={{ ...slotColor(p.slot), flexGrow: p.value }} title={`${p.label}: ${formatMoney(p.value)} (${share} %)`}>
              {/* el porcentaje solo se imprime si entra con aire */}
              {share >= 12 && <span className={styles.segLabel}>{share} %</span>}
            </span>
          );
        })}
      </div>
      {legend && (
        <ul className={styles.legend}>
          {parts.map((p) => (
            <li key={p.key}>
              <span className={styles.swatch} style={slotColor(p.slot)} aria-hidden="true" />
              <span className={styles.legendLabel}>{p.label}</span>
              <strong className={styles.legendValue}>{formatMoney(p.value)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Barra segmentada fina (8 px, sin texto): para filas densas. */
export function ThinBar({ parts, label }: { parts: Part[]; label: string }): JSX.Element {
  const total = parts.reduce((t, p) => t + Math.max(0, p.value), 0);
  return (
    <div className={styles.thinBar} role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${pct(p.value, total)} %`).join(", ")}`}>
      {parts.filter((p) => p.value > 0).map((p) => <span key={p.key} style={{ ...slotColor(p.slot), flexGrow: p.value }} />)}
      {total === 0 && <span className={styles.thinEmpty} />}
    </div>
  );
}

export interface ColumnDatum {
  key: string;
  /** Rótulo corto del eje (p. ej. "15"); vacío = sin rótulo. */
  axisLabel: string;
  /** Rótulo completo para tooltip y tabla (p. ej. "lun 15/03"). */
  label: string;
  value: number;
  detail?: string;
}

/** Ticks "redondos" del eje Y: 0 y dos escalones limpios por encima del máximo. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 2;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  return [0, step, step * 2];
}

/**
 * Columnas de una sola serie (ingresos por día): marcas finas que crecen desde
 * la base, grilla recesiva, rótulos del eje selectivos y un tooltip por columna
 * al pasar el mouse. La tabla con todos los valores queda para lectores de pantalla.
 */
export function ColumnChart({ data, caption, slot = 1 }: { data: ColumnDatum[]; caption: string; slot?: VizSlot }): JSX.Element {
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1] || 1;
  return (
    <figure className={styles.columns} style={slotColor(slot)}>
      <div className={styles.plot} aria-hidden="true">
        <div className={styles.yAxis}>
          {[...ticks].reverse().map((t) => <span key={t}>{formatCompactMoney(t)}</span>)}
        </div>
        <div className={styles.area}>
          <div className={styles.bars}>
            {ticks.map((t) => <span key={t} className={styles.gridline} style={{ bottom: `${(t / top) * 100}%` }} />)}
            {data.map((d) => (
              <div key={d.key} className={styles.slot}>
                <div className={styles.column} style={{ height: `${(d.value / top) * 100}%` }} data-empty={d.value === 0 || undefined}>
                  <span className={styles.tip}>
                    <strong>{d.label}</strong>
                    <span>{formatMoney(d.value)}</span>
                    {d.detail && <span>{d.detail}</span>}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className={styles.xAxis}>
            {data.map((d) => <span key={d.key}>{d.axisLabel}</span>)}
          </div>
        </div>
      </div>
      <table className={styles.srOnly}>
        <caption>{caption}</caption>
        <thead><tr><th scope="col">Día</th><th scope="col">Monto</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.key}><th scope="row">{d.label}</th><td>{formatMoney(d.value)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  sub?: ReactNode;
  /** Partes apiladas (en orden de la leyenda); su suma es el largo de la barra. */
  parts: Array<{ value: number; slot: VizSlot; label: string }>;
  /** Valor impreso al final de la barra. */
  value: string;
}

/**
 * Barras horizontales ordenadas (por empleada, por servicio): ≤ 24 px de
 * grosor, extremo redondeado, valor al final, 2 px de aire entre partes.
 */
export function BarList({ rows, label }: { rows: BarRow[]; label: string }): JSX.Element {
  const max = Math.max(1, ...rows.map((r) => r.parts.reduce((t, p) => t + p.value, 0)));
  return (
    <ul className={styles.barList} aria-label={label}>
      {rows.map((r) => {
        const total = r.parts.reduce((t, p) => t + p.value, 0);
        return (
          <li key={r.key}>
            <div className={styles.barHead}>
              <span className={styles.barLabel}>{r.label}{r.sub && <span className={styles.barSub}>{r.sub}</span>}</span>
              <strong className={styles.barValue}>{r.value}</strong>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: `${(total / max) * 100}%` }} title={r.parts.map((p) => `${p.label}: ${formatMoney(p.value)}`).join(" · ")}>
                {r.parts.filter((p) => p.value > 0).map((p, i) => <span key={i} style={{ ...slotColor(p.slot), flexGrow: p.value }} />)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Leyenda suelta (para BarList apiladas). */
export function Legend({ items }: { items: Array<{ label: string; slot: VizSlot }> }): JSX.Element {
  return (
    <ul className={`${styles.legend} ${styles.legendInline}`}>
      {items.map((it) => (
        <li key={it.label}><span className={styles.swatch} style={slotColor(it.slot)} aria-hidden="true" /><span className={styles.legendLabel}>{it.label}</span></li>
      ))}
    </ul>
  );
}

/**
 * Barra de magnitud dentro de una celda de tabla (una sola serie): el largo es
 * relativo al máximo de la columna; el valor va siempre en texto al lado.
 */
export function InlineBar({ value, max, children }: { value: number; max: number; children: ReactNode }): JSX.Element {
  return (
    <span className={styles.inline}>
      <span className={styles.inlineValue}>{children}</span>
      <span className={styles.inlineTrack} aria-hidden="true">
        <span style={{ width: `${max > 0 ? Math.max(value > 0 ? 3 : 0, (value / max) * 100) : 0}%` }} />
      </span>
    </span>
  );
}
