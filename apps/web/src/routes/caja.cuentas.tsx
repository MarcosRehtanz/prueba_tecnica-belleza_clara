import { useState, type JSX } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ACCOUNT_LABELS,
  MOVEMENT_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
  createBalanceCheckSchema,
  type AccountBalance,
  type AccountBalances,
  type BalanceCheck,
  type BalanceCheckInput,
  type CashMovement,
  type MovementsPage,
  PAGE_SIZES,
  type CreateBalanceCheckInput,
  type PaymentMethod,
  PAYMENT_METHODS,
  createCashTransferSchema,
  type CashTransfer,
  type CashTransferInput,
  type CashTransferKind,
  type CreateCashTransferInput,
} from "@belleza-clara/shared";
import { ChoiceGroup } from "../components/ChoiceGroup.js";
import { getRouteApi } from "@tanstack/react-router";
import { ApiError, apiFetch } from "../api/client.js";
import { useCaja } from "../hooks/useCaja.js";
import { useFetch } from "../hooks/useFetch.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Field } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { Badge, type BadgeTone } from "../components/ui/Badge.js";
import { Icon } from "../components/Icon.js";
import { Actions, SegmentedControl, Toolbar } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";
import { formatDay, todayKey } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { rangeQuery } from "../utils/period.js";
import styles from "./Caja.module.css";

const routeApi = getRouteApi("/caja");

/** Etiqueta de cada tipo de movimiento (identidad: siempre con texto). */
const KIND_TONE: Record<CashMovement["kind"], BadgeTone> = { income: "success", expense: "neutral", commission: "brand", adjustment: "warning", withdrawal: "neutral", transfer: "brand" };
type AccountFilter = "all" | PaymentMethod;

/** "+$ 1.000,00" / "-$ 1.000,00": el signo va en el texto, no solo en el color. */
const signed = (n: number) => (n > 0 ? `+${formatMoney(n)}` : formatMoney(n));

/**
 * Pestaña Caja y cuenta: saldo de hoy del cajón (efectivo) y de la cuenta
 * (transferencias), arqueo, y las entradas/salidas del período.
 */
export function CajaCuentasPage(): JSX.Element {
  const { period, reloadKey, refresh } = useCaja();
  const { notify } = useToast();
  const balances = useFetch<AccountBalances>("/api/cash/accounts", reloadKey);
  const search = routeApi.useSearch();
  // el navegador de "/caja" iría al Resumen: cada acción indica su pestaña
  const navigate = routeApi.useNavigate();
  // filtro por cuenta y página en la URL; paginado en el servidor (SQL)
  const filter: AccountFilter = search.cuenta ?? "all";
  const qs = `${rangeQuery(period)}&limit=${PAGE_SIZES.movements}${search.cuenta ? `&account=${search.cuenta}` : ""}${search.page ? `&page=${search.page}` : ""}`;
  const movements = useFetch<MovementsPage>(`/api/cash/movements?${qs}`, reloadKey);
  const [checking, setChecking] = useState<AccountBalance | null>(null);
  const [moving, setMoving] = useState<CashTransferKind | null>(null);
  const [voiding, setVoiding] = useState<{ id: string; description: string; amount: number } | null>(null);
  const [voidBusy, setVoidBusy] = useState(false);

  if (balances.status === "error" || movements.status === "error") {
    return <ErrorState message="No pudimos cargar Caja y cuenta." onRetry={() => { balances.retry(); movements.retry(); }} />;
  }
  if (!balances.data || !movements.data) return <Skeleton rows={5} />;

  const page = movements.data;
  const sum = page.summary;
  // entradas/salidas de TODO el período (de la cuenta filtrada o de ambas)
  const entradas = filter === "all" ? sum.cash.in + sum.transfer.in : sum[filter].in;
  const salidas = filter === "all" ? sum.cash.out + sum.transfer.out : sum[filter].out;
  const loading = balances.status === "loading" || movements.status === "loading";

  return (
    <div className={styles.tab} data-loading={loading ? "" : undefined}>
      <div className={styles.accounts}>
        {([balances.data.cash, balances.data.transfer] as const).map((a) => {
          return (
            <AccountCard
              key={a.account}
              account={a}
              periodLabel={period.label}
              inflow={sum[a.account].in}
              outflow={sum[a.account].out}
              onCheck={() => setChecking(a)}
            />
          );
        })}
      </div>
      <Toolbar>
        <p className={styles.note}>El saldo es el de hoy: incluye todo lo registrado hasta hoy, no solo el período elegido.</p>
        <div className={styles.toolbarActions}>
          <Button variant="secondary" icon="salida" onClick={() => setMoving("withdrawal")}>Registrar retiro</Button>
          <Button variant="secondary" icon="banco" onClick={() => setMoving("transfer")}>Mover entre Caja y Cuenta</Button>
        </div>
      </Toolbar>

      <section className={styles.block} aria-labelledby="movimientos">
        <h2 id="movimientos" className={styles.blockTitle}>Movimientos de {period.label}</h2>
        <Toolbar>
          <SegmentedControl
            label="Cuenta"
            value={filter}
            onChange={(v) => void navigate({ to: "/caja/cuentas", search: (prev) => ({ ...prev, cuenta: v === "all" ? undefined : v, page: undefined }) })}
            options={[["all", "Todas"], ["cash", ACCOUNT_LABELS.cash], ["transfer", ACCOUNT_LABELS.transfer]]}
          />
          <p className={styles.totals}>
            <span>Entradas <strong className={styles.in}>{signed(entradas)}</strong></span>
            <span>Salidas <strong className={styles.out}>{signed(salidas)}</strong></span>
            <span>Neto <strong>{signed(entradas + salidas)}</strong></span>
          </p>
        </Toolbar>
        {page.total === 0 ? <EmptyState title="No hubo movimientos en este período." /> : (
          <>
            <div className={tableStyles.wrap}>
              <table className={`${tableStyles.table} ${tableStyles.stack} ${styles.moves}`}>
                <caption className={tableStyles.caption}>Entradas y salidas del período</caption>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Detalle</th><th scope="col">Cuenta</th><th scope="col" className={tableStyles.num}>Monto</th><th scope="col"><span className={tableStyles.caption}>Acciones</span></th></tr></thead>
                <tbody>
                  {page.items.map((m) => (
                    <tr key={m.id}>
                      <td data-label="Fecha">{formatDay(m.date)}{m.time && <span className={tableStyles.secondaryLine}>{m.time}</span>}</td>
                      <td data-label="Tipo"><Badge tone={KIND_TONE[m.kind]}>{MOVEMENT_KIND_LABELS[m.kind]}</Badge></td>
                      <td data-label="Detalle">{m.description}</td>
                      <td data-label="Cuenta">{ACCOUNT_LABELS[m.account]}</td>
                      <td data-label="Monto" className={`${tableStyles.num} ${m.amount < 0 ? styles.out : styles.in}`}>{signed(m.amount)}</td>
                      <td data-label="Acciones" className={tableStyles.actionsCell}>
                        {/* retiros y pases se pueden anular; cobros y gastos se corrigen en su pantalla */}
                        {m.transferId && (
                          <Button variant="dangerOutline" size="sm" onClick={() => setVoiding({ id: m.transferId ?? "", description: m.description, amount: Math.abs(m.amount) })}>Anular</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page.page}
              pageCount={page.totalPages}
              total={page.total}
              noun={page.total === 1 ? "movimiento" : "movimientos"}
              onChange={(p) => void navigate({ to: "/caja/cuentas", search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }) })}
              label="Paginación de movimientos"
            />
          </>
        )}
      </section>

      {moving && (
        <TransferDialog
          kind={moving}
          onClose={(saved) => {
            setMoving(null);
            if (saved) { notify("success", saved.kind === "withdrawal" ? "Retiro registrado." : "Movimiento entre cuentas registrado."); refresh(); }
          }}
        />
      )}

      {voiding && (
        <ConfirmDialog
          title="Anular movimiento"
          tone="danger"
          message={`¿Anular “${voiding.description}” por ${formatMoney(voiding.amount)}? Los saldos vuelven a como estaban y deja de figurar en los movimientos.`}
          confirmLabel="Anular"
          busy={voidBusy}
          onCancel={() => setVoiding(null)}
          onConfirm={async () => {
            setVoidBusy(true);
            try {
              await apiFetch(`/api/cash/transfers/${voiding.id}`, { method: "DELETE" });
              notify("success", "Movimiento anulado.");
              setVoiding(null);
              refresh();
            } catch (error) {
              notify("error", error instanceof ApiError ? error.message : "No se pudo anular el movimiento.");
            } finally {
              setVoidBusy(false);
            }
          }}
        />
      )}

      {checking && (
        <BalanceCheckDialog
          account={checking}
          onClose={(saved) => {
            setChecking(null);
            if (saved) {
              notify("success", saved.difference === 0
                ? `${ACCOUNT_LABELS[saved.account]}: el arqueo coincide.`
                : `${ACCOUNT_LABELS[saved.account]}: arqueo registrado con una diferencia de ${signed(saved.difference)}.`);
              refresh();
            }
          }}
        />
      )}
    </div>
  );
}

function AccountCard({ account: a, periodLabel, inflow, outflow, onCheck }: {
  account: AccountBalance;
  periodLabel: string;
  inflow: number;
  outflow: number;
  onCheck: () => void;
}): JSX.Element {
  const name = ACCOUNT_LABELS[a.account];
  const last = a.lastCheck;
  const cash = a.account === "cash";
  return (
    <section className={`${styles.accountCard} ${cash ? styles.accountCash : styles.accountBank}`} aria-label={name}>
      <div className={styles.accountHead}>
        <span className={styles.accountIcon}><Icon name={cash ? "efectivo" : "banco"} size={20} /></span>
        <div className={styles.accountTitles}>
          <h3 className={styles.accountName}>{name}</h3>
          <span className={styles.sub}>{cash ? "Efectivo en el cajón" : "Transferencias (banco o billetera)"}</span>
        </div>
        <Button variant="secondary" size="sm" onClick={onCheck}>{cash ? "Hacer arqueo" : "Conciliar"}</Button>
      </div>
      <div>
        <span className={styles.accountCaption}>Saldo de hoy</span>
        <p className={`${styles.accountBalance} ${a.balance < 0 ? styles.out : ""}`}>{formatMoney(a.balance)}</p>
      </div>
      <dl className={styles.flows}>
        <div><dt><Icon name="entrada" size={14} /> Entró en {periodLabel}</dt><dd className={styles.in}>{signed(inflow)}</dd></div>
        <div><dt><Icon name="salida" size={14} /> Salió en {periodLabel}</dt><dd className={styles.out}>{signed(outflow)}</dd></div>
      </dl>
      <span className={styles.accountFoot}>
        {last
          ? `Último ${cash ? "arqueo" : "control"}: ${formatDay(last.date)} · ${last.difference === 0 ? "coincidía" : `diferencia ${signed(last.difference)}`}`
          : "Sin arqueos todavía: el primero fija el saldo inicial."}
      </span>
    </section>
  );
}

/** Arqueo: se cuenta lo que hay; la diferencia con lo esperado queda registrada como ajuste. */
function BalanceCheckDialog({ account, onClose }: { account: AccountBalance; onClose: (saved: BalanceCheck | null) => void }): JSX.Element {
  const { notify } = useToast();
  const name = ACCOUNT_LABELS[account.account];
  const form = useForm<CreateBalanceCheckInput, unknown, BalanceCheckInput>({
    resolver: zodResolver(createBalanceCheckSchema),
    defaultValues: { account: account.account, counted: Number.NaN, notes: "" },
  });
  const counted = form.watch("counted");
  const difference = Number.isFinite(counted) ? Math.round((counted - account.balance) * 100) / 100 : null;
  const [pending, setPending] = useState<BalanceCheckInput | null>(null);
  const [saving, setSaving] = useState(false);

  async function persist(input: BalanceCheckInput) {
    setSaving(true);
    try {
      onClose(await apiFetch<BalanceCheck>("/api/cash/checks", { method: "POST", body: input }));
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateBalanceCheckInput, { message: issue.message });
        notify("error", error.message);
      } else notify("error", "No se pudo registrar el arqueo.");
    } finally {
      setSaving(false);
    }
  }

  const diffText = (d: number) => (d === 0 ? "Coincide con lo registrado." : d > 0 ? `Sobran ${formatMoney(d)}.` : `Faltan ${formatMoney(-d)}.`);

  return (
    <Modal title={account.account === "cash" ? "Arqueo de Caja" : "Conciliar Cuenta"} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(setPending)} noValidate>
        <p>
          Según lo registrado, en {name} debería haber <strong>{formatMoney(account.balance)}</strong>.{" "}
          {account.account === "cash" ? "Contá el efectivo del cajón" : "Mirá el saldo del banco o la billetera"} y anotá cuánto hay.
        </p>
        <Field label={account.account === "cash" ? "Efectivo contado" : "Saldo real de la cuenta"} required error={form.formState.errors.counted?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller control={form.control} name="counted" render={({ field }) => (
              <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
            )} />
          )}
        </Field>
        {difference !== null && <p className={styles.difference} aria-live="polite">{diffText(difference)}</p>}
        <Field label="Nota (opcional)" error={form.formState.errors.notes?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...form.register("notes")} />}
        </Field>
        <p className={formStyles.hint}>La diferencia queda registrada como ajuste y el saldo pasa a ser lo contado.</p>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">Registrar arqueo</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title="Confirmar arqueo"
          lines={[
            ["Cuenta", `${name} (${PAYMENT_METHOD_LABELS[account.account]})`],
            ["Según lo registrado", formatMoney(account.balance)],
            ["Contado", formatMoney(pending.counted)],
            ["Diferencia", diffText(Math.round((pending.counted - account.balance) * 100) / 100)],
            ...(pending.notes ? [["Nota", pending.notes] as [string, string]] : []),
          ]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}

/** Retiro de la dueña o pase entre Caja y Cuenta (no es ingreso ni gasto: solo mueve saldos). */
function TransferDialog({ kind, onClose }: { kind: CashTransferKind; onClose: (saved: CashTransfer | null) => void }): JSX.Element {
  const { notify } = useToast();
  const form = useForm<CreateCashTransferInput, unknown, CashTransferInput>({
    resolver: zodResolver(createCashTransferSchema),
    defaultValues: { kind, from: "cash", to: kind === "transfer" ? "transfer" : undefined, amount: Number.NaN, date: todayKey(), notes: "" },
  });
  const from = form.watch("from");
  const [pending, setPending] = useState<CashTransferInput | null>(null);
  const [saving, setSaving] = useState(false);
  const other = (m: PaymentMethod): PaymentMethod => (m === "cash" ? "transfer" : "cash");

  async function persist(input: CashTransferInput) {
    setSaving(true);
    try {
      onClose(await apiFetch<CashTransfer>("/api/cash/transfers", { method: "POST", body: input }));
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateCashTransferInput, { message: issue.message });
        notify("error", error.message);
      } else notify("error", "No se pudo registrar el movimiento.");
    } finally {
      setSaving(false);
    }
  }

  const title = kind === "withdrawal" ? "Registrar retiro" : "Mover entre Caja y Cuenta";
  return (
    <Modal title={title} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(setPending)} noValidate>
        <p className={formStyles.hint}>
          {kind === "withdrawal"
            ? "Plata que la dueña saca del negocio (no es un gasto: no cambia la ganancia, sí el saldo)."
            : "Por ejemplo, depositar el efectivo del cajón en el banco. No cambia la ganancia: pasa de una cuenta a la otra."}
        </p>
        <Controller control={form.control} name="from" render={({ field }) => (
          <ChoiceGroup
            legend={kind === "withdrawal" ? "¿De dónde sale?" : "¿Desde dónde?"}
            value={field.value}
            onChange={(v) => { field.onChange(v); if (kind === "transfer") form.setValue("to", other(v)); }}
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: ACCOUNT_LABELS[m], hint: kind === "transfer" ? `a ${ACCOUNT_LABELS[other(m)]}` : PAYMENT_METHOD_LABELS[m] }))}
          />
        )} />
        <Field label="Monto" required error={form.formState.errors.amount?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller control={form.control} name="amount" render={({ field }) => (
              <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
            )} />
          )}
        </Field>
        <Field label="Fecha" required error={form.formState.errors.date?.message}>
          {({ id, describedBy, invalid }) => <input id={id} type="date" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("date")} />}
        </Field>
        <Field label="Nota (opcional)" error={form.formState.errors.notes?.message}>
          {({ id, describedBy, invalid }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder={kind === "withdrawal" ? "Ej.: retiro de la semana" : "Ej.: depósito en el banco"} {...form.register("notes")} />}
        </Field>
        {form.formState.errors.to?.message && <p className={formStyles.hint} role="alert">{form.formState.errors.to.message}</p>}
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">{kind === "withdrawal" ? "Registrar retiro" : "Registrar movimiento"}</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title={kind === "withdrawal" ? "Confirmar retiro" : "Confirmar movimiento"}
          lines={[
            ["Monto", formatMoney(pending.amount)],
            ...(kind === "withdrawal"
              ? [["Sale de", ACCOUNT_LABELS[pending.from]] as [string, string]]
              : [["Sale de", ACCOUNT_LABELS[pending.from]] as [string, string], ["Entra a", ACCOUNT_LABELS[pending.to ?? other(from)]] as [string, string]]),
            ["Fecha", formatDay(pending.date)],
            ...(pending.notes ? [["Nota", pending.notes] as [string, string]] : []),
          ]}
          busy={saving}
          onConfirm={() => void persist(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </Modal>
  );
}
