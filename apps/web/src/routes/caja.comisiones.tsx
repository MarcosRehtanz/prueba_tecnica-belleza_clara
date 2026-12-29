import { useState, type JSX } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ACCOUNT_LABELS,
  PAYMENT_METHOD_LABELS,
  createCommissionPaymentSchema,
  type CommissionLine,
  type CommissionPayment,
  type CommissionPaymentInput,
  type CommissionReport,
  type CreateCommissionPaymentInput,
  type Paged,
  PAGE_SIZES,
} from "@belleza-clara/shared";
import { getRouteApi } from "@tanstack/react-router";
import { Pagination } from "../components/ui/Pagination.js";
import { ApiError, apiFetch } from "../api/client.js";
import { useCaja } from "../hooks/useCaja.js";
import { useFetch } from "../hooks/useFetch.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Field, RequiredNote } from "../components/Field.js";
import { Modal } from "../components/Modal.js";
import { MoneyInput } from "../components/MoneyInput.js";
import { PaymentMethodField } from "../components/PaymentMethodField.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { useToast } from "../components/Toast.js";
import { Button } from "../components/ui/Button.js";
import { ActiveBadge, Badge } from "../components/ui/Badge.js";
import { Actions, StatCards } from "../components/ui/Layout.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";
import { formatDay, todayKey } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";
import { rangeQuery } from "../utils/period.js";
import styles from "./Caja.module.css";

const routeApi = getRouteApi("/caja");

/**
 * Pestaña Comisiones: cuánto generó cada empleada en el período, cuánto se le
 * pagó y cuánto se le debe HOY (todo lo generado − todo lo pagado).
 */
export function CajaComisionesPage(): JSX.Element {
  const { period, reloadKey, refresh } = useCaja();
  const { notify } = useToast();
  const report = useFetch<CommissionReport>(`/api/commissions?${rangeQuery(period)}`, reloadKey);
  const search = routeApi.useSearch();
  // el navegador de "/caja" iría al Resumen: cada acción indica su pestaña
  const navigate = routeApi.useNavigate();
  // pagos paginados en el servidor (la liquidación es una fila por empleada: no se pagina)
  const payments = useFetch<Paged<CommissionPayment>>(`/api/commission-payments?${rangeQuery(period)}&limit=${PAGE_SIZES.payments}${search.page ? `&page=${search.page}` : ""}`, reloadKey);
  const [paying, setPaying] = useState<CommissionLine | null>(null);
  const [voiding, setVoiding] = useState<CommissionPayment | null>(null);
  const [busy, setBusy] = useState(false);

  if (report.status === "error" || payments.status === "error") {
    return <ErrorState message="No pudimos cargar las comisiones." onRetry={() => { report.retry(); payments.retry(); }} />;
  }
  if (!report.data || !payments.data) return <Skeleton rows={4} />;
  const { lines, totals } = report.data;
  const loading = report.status === "loading" || payments.status === "loading";

  return (
    <div className={styles.tab} data-loading={loading ? "" : undefined}>
      <StatCards
        label="Comisiones del período"
        items={[
          { label: "Comisión generada", value: totals.commission, icon: "empleadas", hint: `sobre ${formatMoney(totals.income)} facturados` },
          { label: "Pagado en el período", value: totals.paid, icon: "completar" },
          { label: "A pagar hoy", value: totals.owed, icon: "pendiente", tone: totals.owed < 0 ? "negative" : "default", hint: "Todo lo generado − todo lo pagado" },
        ]}
      />
      <p className={styles.note}>
        La comisión de cada cita se calcula con el % que tenía la empleada al completarla. “A pagar hoy” suma todo lo generado y resta todo lo pagado, de cualquier período.
      </p>
      <section className={styles.block} aria-labelledby="liquidacion">
        <h2 id="liquidacion" className={styles.blockTitle}>Liquidación de {period.label}</h2>
        {lines.length === 0 ? <EmptyState title="No hay empleadas con comisiones." /> : (
          <div className={tableStyles.wrap}>
            <table className={`${tableStyles.table} ${tableStyles.stack}`}>
              <caption className={tableStyles.caption}>Comisiones por empleada</caption>
              <thead><tr>
                <th scope="col">Empleada</th><th scope="col" className={tableStyles.num}>%</th><th scope="col" className={tableStyles.num}>Citas</th>
                <th scope="col" className={tableStyles.num}>Facturado</th><th scope="col" className={tableStyles.num}>Comisión</th>
                <th scope="col" className={tableStyles.num}>Pagado</th><th scope="col" className={tableStyles.num}>A pagar hoy</th>
                <th scope="col"><span className={tableStyles.caption}>Acciones</span></th>
              </tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.employeeId}>
                    <th scope="row">
                      <span className={styles.person}>
                        <span className={styles.avatar} aria-hidden="true">{l.employeeName.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                        {l.employeeName}{!l.active && <> <ActiveBadge active={false} feminine /></>}
                      </span>
                    </th>
                    <td data-label="%" className={tableStyles.num}>{l.commissionPct} %</td>
                    <td data-label="Citas" className={tableStyles.num}>{l.completedCount}</td>
                    <td data-label="Facturado" className={tableStyles.num}>{formatMoney(l.income)}</td>
                    <td data-label="Comisión" className={tableStyles.num}>{formatMoney(l.commission)}</td>
                    <td data-label="Pagado" className={tableStyles.num}>{formatMoney(l.paid)}</td>
                    <td data-label="A pagar hoy" className={`${tableStyles.num} ${l.owed < 0 ? tableStyles.negative : ""}`}>
                      {l.owed > 0 ? <Badge tone="warning">{formatMoney(l.owed)}</Badge> : <strong>{formatMoney(l.owed)}</strong>}
                      {l.owed < 0 && <span className={tableStyles.secondaryLine}>adelanto</span>}
                      {l.owed === 0 && <span className={tableStyles.secondaryLine}>al día</span>}
                    </td>
                    <td data-label="Acciones" className={tableStyles.actionsCell}>
                      <Button variant="secondary" size="sm" onClick={() => setPaying(l)}>Registrar pago</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className={styles.tfoot}>
                <tr>
                  <th scope="row">Total</th><td /><td />
                  <td data-label="Facturado" className={tableStyles.num}>{formatMoney(totals.income)}</td>
                  <td data-label="Comisión" className={tableStyles.num}>{formatMoney(totals.commission)}</td>
                  <td data-label="Pagado" className={tableStyles.num}>{formatMoney(totals.paid)}</td>
                  <td data-label="A pagar hoy" className={tableStyles.num}>{formatMoney(totals.owed)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className={styles.block} aria-labelledby="pagos">
        <h2 id="pagos" className={styles.blockTitle}>Pagos de {period.label}</h2>
        {payments.data.total === 0 ? <p className={styles.note}>No se registraron pagos de comisión en este período.</p> : (
          <>
          <div className={tableStyles.wrap}>
            <table className={`${tableStyles.table} ${tableStyles.stack}`}>
              <caption className={tableStyles.caption}>Pagos de comisión del período</caption>
              <thead><tr><th scope="col">Fecha</th><th scope="col">Empleada</th><th scope="col">Pagado con</th><th scope="col">Nota</th><th scope="col" className={tableStyles.num}>Monto</th><th scope="col"><span className={tableStyles.caption}>Acciones</span></th></tr></thead>
              <tbody>
                {payments.data.items.map((p) => (
                  <tr key={p.id} className={p.active ? undefined : tableStyles.deleted}>
                    <td data-label="Fecha">{formatDay(p.date)}</td>
                    <td data-label="Empleada">{p.employeeName}{!p.active && <> <Badge outline>Anulado</Badge></>}</td>
                    <td data-label="Pagado con">{PAYMENT_METHOD_LABELS[p.paymentMethod]}</td>
                    <td data-label="Nota">{p.notes ?? <span className={tableStyles.muted}>—</span>}</td>
                    <td data-label="Monto" className={tableStyles.num}>{formatMoney(p.amount)}</td>
                    <td data-label="Acciones" className={tableStyles.actionsCell}>
                      {p.active && <Button variant="dangerOutline" size="sm" onClick={() => setVoiding(p)}>Anular</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={payments.data.page}
            pageCount={payments.data.totalPages}
            total={payments.data.total}
            noun={payments.data.total === 1 ? "pago" : "pagos"}
            onChange={(page) => void navigate({ to: "/caja/comisiones", search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }) })}
            label="Paginación de pagos de comisión"
          />
          </>
        )}
      </section>

      {paying && (
        <PaymentDialog
          line={paying}
          onClose={(saved) => {
            setPaying(null);
            if (saved) { notify("success", `Pago a ${saved.employeeName} registrado.`); refresh(); }
          }}
        />
      )}

      {voiding && (
        <ConfirmDialog
          title="Anular pago"
          tone="danger"
          message={`¿Anular el pago de ${formatMoney(voiding.amount)} a ${voiding.employeeName} del ${formatDay(voiding.date)}? Vuelve a figurar como deuda y la plata deja de salir de ${ACCOUNT_LABELS[voiding.paymentMethod]}. Queda registrado como anulado.`}
          confirmLabel="Anular pago"
          busy={busy}
          onCancel={() => setVoiding(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await apiFetch(`/api/commission-payments/${voiding.id}`, { method: "DELETE" });
              notify("success", "Pago anulado.");
              setVoiding(null);
              refresh();
            } catch (error) {
              notify("error", error instanceof ApiError ? error.message : "No se pudo anular el pago.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

/** Pago de comisión: propone lo adeudado; sale de Caja o de Cuenta según el medio. */
function PaymentDialog({ line, onClose }: { line: CommissionLine; onClose: (saved: CommissionPayment | null) => void }): JSX.Element {
  const { notify } = useToast();
  const form = useForm<CreateCommissionPaymentInput, unknown, CommissionPaymentInput>({
    resolver: zodResolver(createCommissionPaymentSchema),
    defaultValues: { employeeId: line.employeeId, amount: line.owed > 0 ? line.owed : Number.NaN, date: todayKey(), paymentMethod: "cash", notes: "" },
  });
  const [pending, setPending] = useState<CommissionPaymentInput | null>(null);
  const [saving, setSaving] = useState(false);

  async function persist(input: CommissionPaymentInput) {
    setSaving(true);
    try {
      onClose(await apiFetch<CommissionPayment>("/api/commission-payments", { method: "POST", body: input }));
    } catch (error) {
      setPending(null);
      if (error instanceof ApiError) {
        for (const issue of error.issues) form.setError(issue.path as keyof CreateCommissionPaymentInput, { message: issue.message });
        notify("error", error.message);
      } else notify("error", "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Pago de comisión · ${line.employeeName}`} onClose={() => onClose(null)}>
      <form className={formStyles.form} onSubmit={form.handleSubmit(setPending)} noValidate>
        <RequiredNote />
        <p>Hoy se le deben <strong>{formatMoney(line.owed)}</strong>.</p>
        <Field label="Monto" required error={form.formState.errors.amount?.message}>
          {({ id, describedBy, invalid }) => (
            <Controller control={form.control} name="amount" render={({ field }) => (
              <MoneyInput id={id} value={field.value} invalid={invalid} describedBy={describedBy} onValueChange={(v) => field.onChange(v)} />
            )} />
          )}
        </Field>
        <Controller control={form.control} name="paymentMethod" render={({ field }) => (
          <PaymentMethodField legend="¿Cómo se le paga?" direction="out" value={field.value} onChange={field.onChange} error={form.formState.errors.paymentMethod?.message} />
        )} />
        <Field label="Fecha" required error={form.formState.errors.date?.message}>
          {({ id, describedBy, invalid }) => <input id={id} type="date" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("date")} />}
        </Field>
        <Field label="Nota (opcional)" error={form.formState.errors.notes?.message}>
          {({ id, describedBy, invalid }) => <input id={id} placeholder="Ej.: primera quincena" aria-invalid={invalid} aria-describedby={describedBy} {...form.register("notes")} />}
        </Field>
        <Actions>
          <Button variant="neutral" onClick={() => onClose(null)}>Cancelar</Button>
          <Button type="submit">Registrar pago</Button>
        </Actions>
      </form>
      {pending && (
        <ConfirmDialog
          title="Confirmar pago de comisión"
          lines={[
            ["Empleada", line.employeeName],
            ["Monto", formatMoney(pending.amount)],
            ["Pagado con", `${PAYMENT_METHOD_LABELS[pending.paymentMethod]} (sale de ${ACCOUNT_LABELS[pending.paymentMethod]})`],
            ["Fecha", formatDay(pending.date)],
            ["Queda a pagar", formatMoney(Math.round((line.owed - pending.amount) * 100) / 100)],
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
