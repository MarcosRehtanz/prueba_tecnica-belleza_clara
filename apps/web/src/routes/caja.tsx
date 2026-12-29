import { useCallback, useMemo, useRef, useState, type JSX } from "react";
import { Link, Outlet, getRouteApi, useRouterState } from "@tanstack/react-router";
import {
  ACCOUNT_LABELS,
  CASH_PERIODS,
  CASH_PERIOD_LABELS,
  type CashPeriod,
  type CashSummary,
} from "@belleza-clara/shared";
import { CajaContext, useCaja } from "../hooks/useCaja.js";
import { useFetch } from "../hooks/useFetch.js";
import { useToast } from "../components/Toast.js";
import { ExpenseForm, rubroLabel } from "../components/ExpenseForm.js";
import { ErrorState, Skeleton } from "../components/states.js";
import { Button, IconButton } from "../components/ui/Button.js";
import { Card, Delta, PageHeader, SegmentedControl, StatCards, TabNav, layoutStyles } from "../components/ui/Layout.js";
import { BarList, ColumnChart, Legend, SegmentedBar, ThinBar } from "../components/charts/Charts.js";
import { Icon } from "../components/Icon.js";
import tableStyles from "../components/ui/Table.module.css";
import { formatMoney } from "../utils/money.js";
import { addDays, dayName, formatDay, todayKey } from "../utils/calendar.js";
import { daysBetween, rangeQuery, resolvePeriod, shiftPeriod } from "../utils/period.js";
import calendarStyles from "../components/calendar/Calendar.module.css";
import type { ManualSeccion } from "../manual/paginas.js";
import styles from "./Caja.module.css";

const routeApi = getRouteApi("/caja");

const TABS = [
  ["/caja", "Resumen"],
  ["/caja/cuentas", "Caja y cuenta"],
  ["/caja/gastos", "Gastos"],
  ["/caja/comisiones", "Comisiones"],
] as const;

/** Sección del manual en PDF de cada pestaña. */
const MANUAL_TAB: Record<(typeof TABS)[number][0], ManualSeccion> = {
  "/caja": "caja-resumen",
  "/caja/cuentas": "caja-cuentas",
  "/caja/gastos": "caja-gastos",
  "/caja/comisiones": "caja-comisiones",
};

const SHIFT_LABELS: Record<CashPeriod, [string, string]> = {
  dia: ["Día anterior", "Día siguiente"],
  semana: ["Semana anterior", "Semana siguiente"],
  mes: ["Mes anterior", "Mes siguiente"],
  rango: ["Rango anterior", "Rango siguiente"],
};

/**
 * Pantalla Caja: período en la URL (día / semana / mes / rango, comparado con
 * el anterior) y cuatro pestañas que lo comparten. "Registrar gasto" está
 * siempre a mano y recarga la pestaña visible.
 */
export function CajaLayout(): JSX.Element {
  const search = routeApi.useSearch();
  const { notify } = useToast();
  const period = useMemo(() => resolvePeriod(search), [search]);
  const [reloadKey, setReloadKey] = useState(0);
  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const expenseBtn = useRef<HTMLButtonElement>(null);
  const value = useMemo(() => ({ period, reloadKey, refresh }), [period, reloadKey, refresh]);
  // el enlace al manual lleva a la sección de la pestaña visible
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const tab = TABS.find(([to]) => to !== "/caja" && pathname.startsWith(to))?.[0] ?? "/caja";
  const seccionManual = MANUAL_TAB[tab];

  return (
    <CajaContext.Provider value={value}>
      <div className={layoutStyles.page}>
        <PageHeader title="Caja" manual={seccionManual} actions={<Button ref={expenseBtn} icon="crear" onClick={() => setExpenseOpen(true)}>Registrar gasto</Button>} />
        <PeriodBar />
        <TabNav label="Secciones de caja">
          {TABS.map(([to, label]) => (
            // la página y la búsqueda son de cada pestaña: al cambiar, se limpian
            <Link key={to} to={to} search={(prev) => ({ ...prev, page: undefined, q: undefined, cuenta: undefined })} activeOptions={{ exact: true, includeSearch: false }} activeProps={{ "aria-current": "page" }}>
              {label}
            </Link>
          ))}
        </TabNav>
        <Outlet />
      </div>
      {expenseOpen && (
        <ExpenseForm
          onClose={(saved) => {
            setExpenseOpen(false);
            requestAnimationFrame(() => expenseBtn.current?.focus());
            if (saved) { notify("success", "Gasto registrado."); refresh(); }
          }}
        />
      )}
    </CajaContext.Provider>
  );
}

/** Período: Día / Semana / Mes / Rango, con Hoy y flechas (mismo patrón que la Agenda). */
function PeriodBar(): JSX.Element {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const { period } = useCaja();
  const today = todayKey();
  // Pestaña actual: el navegador de "/caja" sin destino explícito volvía al
  // Resumen al cambiar el período (desde Comisiones, "Día" llevaba a /caja).
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const tab = TABS.find(([to]) => to !== "/caja" && pathname.startsWith(to))?.[0] ?? "/caja";
  // otro período = otra lista: vuelve a la primera página, en la MISMA pestaña
  const go = (next: typeof search) => void navigate({ to: tab, search: { ...next, page: undefined }, replace: false });

  function changePeriod(periodo: CashPeriod) {
    if (periodo === "rango") go({ periodo, desde: period.from, hasta: period.to });
    // conserva el día ancla: pasar de Mes a Semana muestra una semana de ESE mes
    else go({ periodo: periodo === "mes" ? undefined : periodo, fecha: search.fecha });
  }

  const isToday = period.periodo !== "rango" && period.current && (period.periodo !== "dia" || period.anchor === today);

  return (
    <div className={styles.periodBar}>
      <SegmentedControl
        label="Período"
        value={period.periodo}
        onChange={changePeriod}
        options={CASH_PERIODS.map((p) => [p, CASH_PERIOD_LABELS[p]])}
      />
      <nav className={calendarStyles.periodNav} aria-label="Navegación de período">
        {period.periodo !== "rango" && (
          <Button variant="neutral" disabled={isToday} onClick={() => go({ periodo: search.periodo })}>Hoy</Button>
        )}
        <IconButton icon="anterior" label={SHIFT_LABELS[period.periodo][0]} onClick={() => go(shiftPeriod(search, -1))} />
        <IconButton icon="siguiente" label={SHIFT_LABELS[period.periodo][1]} onClick={() => go(shiftPeriod(search, 1))} />
        <h2 className={calendarStyles.periodLabel} aria-live="polite">{period.label}</h2>
      </nav>
      {period.periodo === "rango" && (
        <div className={styles.rangeInputs}>
          <label>
            Desde
            <input type="date" value={period.from} max={period.to} onChange={(e) => { if (e.target.value) go({ ...search, desde: e.target.value }); }} />
          </label>
          <label>
            Hasta
            <input type="date" value={period.to} min={period.from} onChange={(e) => { if (e.target.value) go({ ...search, hasta: e.target.value }); }} />
          </label>
        </div>
      )}
    </div>
  );
}

/** Pestaña Resumen: resultado del período comparado con el anterior y sus desgloses. */
export function CajaResumenPage(): JSX.Element {
  const { period, reloadKey } = useCaja();
  const current = useFetch<CashSummary>(`/api/cash/summary?${rangeQuery(period)}`, reloadKey);
  const previous = useFetch<CashSummary>(`/api/cash/summary?${rangeQuery(period.previous)}`, reloadKey);
  const s = current.data;
  const p = previous.data;

  if (current.status === "error" || previous.status === "error") {
    return <ErrorState message="No pudimos cargar el resumen de caja." onRetry={() => { current.retry(); previous.retry(); }} />;
  }
  if (!s || !p) return <Skeleton rows={4} />;

  const vs = period.previous.label;
  const share = (part: number) => (s.income > 0 ? `${Math.round((part / s.income) * 100)} %` : "—");
  const days = daysBetween(period.from, period.to) + 1;
  const byDay = new Map(s.byDay.map((d) => [d.date, d]));
  const rubros = s.byRubro.filter((r) => r.income || r.expenses);

  return (
    <div className={styles.tab} data-loading={current.status === "loading" ? "" : undefined}>
      <Hero summary={s} previous={p} periodLabel={period.label} vs={vs} />

      <StatCards
        label="Resultado del período"
        items={[
          { label: "Ingresos", value: s.income, icon: "completar", compare: { previous: p.income, label: vs } },
          { label: "Citas cobradas", value: s.completedCount, format: "count", icon: "agenda", compare: { previous: p.completedCount, label: vs } },
          { label: "Ticket promedio", value: s.averageTicket, icon: "clientas", compare: { previous: p.averageTicket, label: vs } },
          { label: "Comisiones", value: s.commissions, icon: "empleadas", compare: { previous: p.commissions, label: vs, higherIsBetter: null } },
          { label: "Gastos", value: s.expenses, icon: "caja", compare: { previous: p.expenses, label: vs, higherIsBetter: false } },
        ]}
      />

      {days > 1 && days <= 62 && (
        <Card as="section" label="Ingresos por día">
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Ingresos por día</h2>
            <span className={styles.cardMeta}>{formatMoney(s.income)} en {s.completedCount} {s.completedCount === 1 ? "cita" : "citas"}</span>
          </div>
          <ColumnChart
            caption={`Ingresos por día de ${period.label}`}
            data={Array.from({ length: days }, (_, i) => {
              const date = addDays(period.from, i);
              const d = byDay.get(date);
              const dayNum = Number(date.slice(8, 10));
              // rótulos selectivos: en un mes, el 1 y cada 5 días; en una semana, todos
              const showLabel = days <= 14 || dayNum === 1 || dayNum % 5 === 0;
              return {
                key: date,
                axisLabel: showLabel ? (days <= 7 ? `${dayName(date)} ${dayNum}` : String(dayNum)) : "",
                label: `${dayName(date)} ${formatDay(date).slice(0, 5)}`,
                value: d?.income ?? 0,
                detail: d ? `${d.completedCount} ${d.completedCount === 1 ? "cita" : "citas"}` : "Sin cobros",
              };
            })}
          />
        </Card>
      )}

      <div className={styles.cards2}>
        <Card as="section" label="Por empleada">
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Por empleada</h2>
            <Legend items={[{ label: "Queda para el estudio", slot: 1 }, { label: "Comisión", slot: 2 }]} />
          </div>
          {s.byEmployee.length === 0 ? <p className={styles.note}>No hubo citas completadas en el período.</p> : (
            <BarList
              label="Facturación por empleada"
              rows={s.byEmployee.map((e) => ({
                key: e.employeeId,
                label: e.employeeName,
                sub: `${e.completedCount} ${e.completedCount === 1 ? "cita" : "citas"} · comisión ${formatMoney(e.commission)}`,
                value: formatMoney(e.income),
                parts: [
                  { value: e.income - e.commission, slot: 1, label: "Queda para el estudio" },
                  { value: e.commission, slot: 2, label: "Comisión" },
                ],
              }))}
            />
          )}
        </Card>

        <Card as="section" label="Servicios más vendidos">
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Servicios más vendidos</h2>
            {s.byService.length > 6 && <span className={styles.cardMeta}>Los 6 primeros</span>}
          </div>
          {s.byService.length === 0 ? <p className={styles.note}>No hubo citas completadas en el período.</p> : (
            <BarList
              label="Facturación por servicio"
              rows={s.byService.slice(0, 6).map((x) => ({
                key: x.serviceId,
                label: x.serviceName,
                sub: `${rubroLabel(x.serviceCategory)} · ${x.completedCount} ${x.completedCount === 1 ? "cita" : "citas"}`,
                value: `${formatMoney(x.income)} · ${share(x.income)}`,
                parts: [{ value: x.income, slot: 1, label: x.serviceName }],
              }))}
            />
          )}
        </Card>
      </div>

      <div className={styles.cards}>
        <Card as="section" label="Cobros por medio de pago">
          <h2 className={styles.cardTitle}>Cómo te pagaron</h2>
          <ThinBar label="Cobros por medio de pago" parts={[
            { key: "cash", label: "Efectivo", value: s.incomeByMethod.cash, slot: 1 },
            { key: "transfer", label: "Transferencia", value: s.incomeByMethod.transfer, slot: 3 },
          ]} />
          <dl className={styles.rows}>
            <div><dt><span className={styles.keyed}><span className={styles.dot} style={{ background: "var(--viz-1)" }} aria-hidden="true" />Efectivo</span><span className={styles.sub}>entró a {ACCOUNT_LABELS.cash}</span></dt><dd>{formatMoney(s.incomeByMethod.cash)} <span className={styles.sub}>{share(s.incomeByMethod.cash)}</span></dd></div>
            <div><dt><span className={styles.keyed}><span className={styles.dot} style={{ background: "var(--viz-3)" }} aria-hidden="true" />Transferencia</span><span className={styles.sub}>entró a {ACCOUNT_LABELS.transfer}</span></dt><dd>{formatMoney(s.incomeByMethod.transfer)} <span className={styles.sub}>{share(s.incomeByMethod.transfer)}</span></dd></div>
          </dl>
        </Card>

        <Card as="section" label="Agenda del período">
          <h2 className={styles.cardTitle}>Agenda del período</h2>
          <ul className={styles.iconRows}>
            <li>
              <span className={`${styles.iconBubble} ${styles.bubbleBrand}`}><Icon name="pendiente" size={16} /></span>
              <span className={styles.iconText}><strong>{s.pendingCount} pendientes</strong><span className={styles.sub}>sin completar todavía</span></span>
              <span className={styles.iconValue}>{formatMoney(s.pendingValue)}</span>
            </li>
            <li>
              <span className={`${styles.iconBubble} ${styles.bubbleNeutral}`}><Icon name="cancelar" size={16} /></span>
              <span className={styles.iconText}><strong>{s.cancelledCount} canceladas</strong><span className={styles.sub}>lo que no se cobró</span></span>
              <span className={styles.iconValue}>{formatMoney(s.cancelledValue)}</span>
            </li>
            <li>
              <span className={`${styles.iconBubble} ${styles.bubbleWarning}`}><Icon name="caja" size={16} /></span>
              <span className={styles.iconText}><strong>{s.discountedCount} con descuento</strong><span className={styles.sub}>por debajo del precio de lista</span></span>
              <span className={styles.iconValue}>{formatMoney(s.discounts)}</span>
            </li>
          </ul>
        </Card>

        <Card as="section" label="Gastos fijos y punto de equilibrio">
          <h2 className={styles.cardTitle}>Punto de equilibrio</h2>
          <dl className={styles.rows}>
            <div><dt>Gastos fijos</dt><dd>{formatMoney(s.expensesByKind.fixed)}</dd></div>
            <div><dt>Gastos variables</dt><dd>{formatMoney(s.expensesByKind.variable)}</dd></div>
          </dl>
          <BreakEven summary={s} />
        </Card>
      </div>

      {/* Ganancia por rubro: siempre visible (desplegable no se entendía).
          Ingresos de sus servicios − comisiones de esas citas − gastos asignados al rubro. */}
      <Card as="section" label="Ganancia por rubro">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>Ganancia por rubro</h2>
          <span className={styles.cardMeta}>Ingresos − comisiones − gastos del rubro</span>
        </div>
        {rubros.length === 0 ? <p className={styles.note}>No hubo cobros ni gastos en el período.</p> : (
          <div className={styles.cardBody}>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.compact} ${tableStyles.stack}`}>
                <caption className={tableStyles.caption}>Ingresos, comisiones, gastos y ganancia por rubro</caption>
                <thead><tr><th scope="col">Rubro</th><th scope="col" className={tableStyles.num}>Ingresos</th><th scope="col" className={tableStyles.num}>Comisiones</th><th scope="col" className={tableStyles.num}>Gastos</th><th scope="col" className={tableStyles.num}>Ganancia</th></tr></thead>
                <tbody>
                  {rubros.map((r) => (
                    <tr key={r.serviceCategory ?? "sin-rubro"}>
                      <th scope="row">{rubroLabel(r.serviceCategory)}</th>
                      <td data-label="Ingresos" className={tableStyles.num}>{formatMoney(r.income)}</td>
                      <td data-label="Comisiones" className={tableStyles.num}>{formatMoney(r.commissions)}</td>
                      <td data-label="Gastos" className={tableStyles.num}>{formatMoney(r.expenses)}</td>
                      <td data-label="Ganancia" className={`${tableStyles.num} ${r.balance < 0 ? tableStyles.negative : ""}`}><strong>{formatMoney(r.balance)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rubros.some((r) => r.serviceCategory === null) && (
              <p className={styles.note}>“Sin rubro” son los gastos que no se asignaron a ningún rubro (alquiler, luz, limpieza): se restan de la ganancia total pero de ningún rubro en particular.</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

/**
 * Número principal de la pantalla: la ganancia del período, con su variación y
 * en qué se fue cada peso que entró (barra segmentada: ganancia, comisiones, gastos).
 */
function Hero({ summary: s, previous: p, periodLabel, vs }: { summary: CashSummary; previous: CashSummary; periodLabel: string; vs: string }): JSX.Element {
  const loss = s.balance < 0;
  const per100 = (n: number) => (s.income > 0 ? Math.round((n / s.income) * 100) : 0);
  return (
    <section className={styles.hero} aria-labelledby="ganancia-titulo">
      <div className={styles.heroTop}>
        <div className={styles.heroFigure}>
          <h2 id="ganancia-titulo" className={styles.eyebrow}>Ganancia de {periodLabel}</h2>
          <strong className={`${styles.heroValue} ${loss ? styles.out : ""}`}>{formatMoney(s.balance)}</strong>
          <Delta value={s.balance} previous={p.balance} label={vs} />
        </div>
        <p className={styles.heroText}>
          {s.income === 0
            ? "Todavía no hubo cobros en este período."
            : loss
              ? <>Las comisiones y los gastos superaron lo cobrado por <strong>{formatMoney(-s.balance)}</strong>.</>
              : <>De cada <strong>$ 100</strong> que entraron, quedaron <strong>$ {per100(s.balance)}</strong> de ganancia, <strong>$ {per100(s.commissions)}</strong> fueron comisiones y <strong>$ {per100(s.expenses)}</strong> gastos.</>}
        </p>
      </div>
      {s.income > 0 && (
        loss ? (
          <SegmentedBar label="Costos del período" parts={[
            { key: "commissions", label: "Comisiones", value: s.commissions, slot: 2 },
            { key: "expenses", label: "Gastos", value: s.expenses, slot: 3 },
          ]} />
        ) : (
          <SegmentedBar label="En qué se fueron los ingresos" parts={[
            { key: "balance", label: "Ganancia", value: s.balance, slot: 1 },
            { key: "commissions", label: "Comisiones", value: s.commissions, slot: 2 },
            { key: "expenses", label: "Gastos", value: s.expenses, slot: 3 },
          ]} />
        )
      )}
    </section>
  );
}

/** Cuánto hay que facturar para cubrir los fijos, y cuánto se lleva. */
function BreakEven({ summary: s }: { summary: CashSummary }): JSX.Element {
  if (s.expensesByKind.fixed === 0) {
    return <p className={styles.note}>No hay gastos fijos cargados en el período. Marcá el alquiler, la luz o los sueldos como “Fijo” para calcularlo.</p>;
  }
  if (s.breakEven === null) {
    return <p className={styles.note}>Sin un margen positivo (ingresos por encima de comisiones y gastos variables) no se llega a cubrir los fijos.</p>;
  }
  const pct = Math.min(100, Math.round((s.income / s.breakEven) * 100));
  const reached = s.income >= s.breakEven;
  return (
    <div className={styles.breakEven}>
      <p>
        Hay que facturar <strong>{formatMoney(s.breakEven)}</strong> para cubrir los fijos.{" "}
        {reached ? <>Ya se cubrieron: lo que entre de más es ganancia.</> : <>Faltan {formatMoney(s.breakEven - s.income)}.</>}
      </p>
      <div className={styles.meter} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Avance hacia el punto de equilibrio" aria-valuetext={`${pct} %`}>
        <span className={reached ? styles.meterDone : undefined} style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.sub}>{pct} % cubierto</span>
    </div>
  );
}
