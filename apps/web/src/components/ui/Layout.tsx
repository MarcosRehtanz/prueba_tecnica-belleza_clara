import { useEffect, type JSX, type ReactNode } from "react";
import { Icon, type IconName } from "../Icon.js";
import { formatMoney } from "../../utils/money.js";
import { ManualLink } from "../ManualLink.js";
import type { ManualSeccion } from "../../manual/paginas.js";
import styles from "./Layout.module.css";

/** Columna de una pantalla: mismo ritmo vertical en todas. */
export function Page({ children }: { children: ReactNode }): JSX.Element {
  return <div className={styles.page}>{children}</div>;
}

/** Encabezado de pantalla: título + acciones, con alto fijo (todos los h1 a la misma altura). */
/** `manual`: sección del manual en PDF que explica esta pantalla (enlace junto al título). */
export function PageHeader({ title, actions, manual }: { title: string; actions?: ReactNode; manual?: ManualSeccion }): JSX.Element {
  useDocumentTitle(title);
  return (
    <div className={styles.pageHeader}>
      <div className={styles.pageTitle}>
        {/* tabIndex -1: recibe el foco al cambiar de pantalla (lo mueve RootLayout) */}
        <h1 tabIndex={-1} data-page-title>{title}</h1>
        {manual && <ManualLink seccion={manual} />}
      </div>
      {actions && <div className={styles.pageHeaderActions}>{actions}</div>}
    </div>
  );
}

/** Título de la pestaña del navegador por pantalla (WCAG 2.4.2). */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} — Ciruela`;
  }, [title]);
}

export function Card({ children, size = "md", as: Tag = "div", label }: { children: ReactNode; size?: "sm" | "md"; as?: "div" | "section"; label?: string }): JSX.Element {
  return <Tag className={[styles.card, size === "sm" ? styles.cardSm : ""].join(" ")} aria-label={label}>{children}</Tag>;
}

export interface StatItem {
  label: string;
  value: number;
  /** "money" formatea en pesos; "count" como entero; "percent" agrega " %". */
  format?: "money" | "count" | "percent";
  icon?: IconName;
  tone?: "default" | "negative";
  wide?: boolean;
  /** Comparación con el período anterior (valor anterior y si subir es bueno). */
  compare?: { previous: number; label: string; higherIsBetter?: boolean | null };
  /** Texto secundario bajo el valor. */
  hint?: string;
}

/** "▲ 12 % vs. feb" — variación porcentual contra el período anterior. */
/** `higherIsBetter: null` = variación neutra (sin color de bueno/malo). */
export function Delta({ value, previous, label, higherIsBetter = true }: { value: number; previous: number; label: string; higherIsBetter?: boolean | null }): JSX.Element {
  if (previous === 0 && value === 0) return <span className={styles.delta}>Igual que {label}</span>;
  if (previous === 0) return <span className={styles.delta}>Sin datos para comparar</span>;
  const pct = Math.round(((value - previous) / Math.abs(previous)) * 100);
  if (pct === 0) return <span className={styles.delta}>Igual que {label}</span>;
  const up = pct > 0;
  const tone = higherIsBetter === null ? "" : up === higherIsBetter ? styles.deltaGood : styles.deltaBad;
  return (
    <span className={[styles.delta, tone].join(" ")}>
      {/* el signo va en el texto: el color no es el único indicio */}
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {up ? "+" : "−"}{Math.abs(pct)} % {label}
    </span>
  );
}

/** Tarjetas de resumen (Agenda y Caja comparten el mismo componente). */
export function StatCards({ items, label = "Resumen de caja" }: { items: StatItem[]; label?: string }): JSX.Element {
  return (
    <section className={styles.stats} aria-label={label}>
      {items.map((it) => (
        <div key={it.label} className={[styles.stat, it.tone === "negative" ? styles.negative : "", it.wide ? styles.wide : ""].join(" ")}>
          <span className={styles.statLabel}>
            {it.icon && <Icon name={it.icon} size={14} />}
            {it.label}
          </span>
          <strong className={styles.statValue}>{it.format === "count" ? it.value : it.format === "percent" ? `${it.value} %` : formatMoney(it.value)}</strong>
          {it.compare && <Delta value={it.value} {...it.compare} />}
          {it.hint && <span className={styles.delta}>{it.hint}</span>}
        </div>
      ))}
    </section>
  );
}

/** Lista de datos etiqueta/valor (ficha de cita). */
export function DescriptionList({ items }: { items: Array<[term: string, value: ReactNode]> }): JSX.Element {
  return (
    <dl className={styles.dl}>
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pestañas de una sección (enlaces: cada una tiene su URL). */
export function TabNav({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return <nav className={styles.tabs} aria-label={label}>{children}</nav>;
}

/** Barra de herramientas de una sección: controles a la izquierda, acciones a la derecha. */
export function Toolbar({ children }: { children: ReactNode }): JSX.Element {
  return <div className={styles.toolbar}>{children}</div>;
}

/** Conmutador de opciones excluyentes (vistas de la agenda). */
export function SegmentedControl<T extends string>({ options, value, onChange, label }: { options: Array<[value: T, label: string]>; value: T; onChange: (v: T) => void; label: string }): JSX.Element {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Pie de formulario o diálogo: un único espaciado en toda la app. */
export function Actions({ children }: { children: ReactNode }): JSX.Element {
  return <div className={styles.actions}>{children}</div>;
}

export function Hint({ children, alert = false }: { children: ReactNode; alert?: boolean }): JSX.Element {
  return <p className={styles.hint} role={alert ? "alert" : undefined}>{children}</p>;
}

export { styles as layoutStyles };
