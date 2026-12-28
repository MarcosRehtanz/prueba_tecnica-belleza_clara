import { useState, type JSX } from "react";
import { APPOINTMENT_STATUSES, type PaymentMethod } from "@belleza-clara/shared";
import { PaymentMethodField } from "../components/PaymentMethodField.js";
import { Field, RequiredNote } from "../components/Field.js";
import { EmptyState, ErrorState, Skeleton } from "../components/states.js";
import { Button, IconButton } from "../components/ui/Button.js";
import { ActiveBadge, Badge, StatusBadge } from "../components/ui/Badge.js";
import { Actions, Card, DescriptionList, PageHeader, SegmentedControl, StatCards, TabNav, layoutStyles } from "../components/ui/Layout.js";
import { Pagination } from "../components/ui/Pagination.js";
import tableStyles from "../components/ui/Table.module.css";
import formStyles from "../components/ui/Form.module.css";
import styles from "./Estilos.module.css";

const COLORS = [
  "--primary", "--primary-hover", "--primary-subtle", "--primary-muted", "--text", "--text-subtle", "--muted",
  "--bg", "--surface", "--surface-sunken", "--border", "--border-strong",
  "--success", "--success-bg", "--warning", "--warning-bg", "--danger", "--danger-bg", "--neutral-bg",
];
const SIZES: Array<[string, string]> = [["--fs-xl", "Título de página"], ["--fs-lg", "Título de modal"], ["--fs-base", "Texto y campos"], ["--fs-md", "Tablas y navegación"], ["--fs-sm", "Etiquetas y ayudas"], ["--fs-xs", "Eyebrow y badges"]];
const SPACES = ["--space-1", "--space-2", "--space-3", "--space-4", "--space-5", "--space-6", "--space-8", "--space-10"];

/**
 * Catálogo vivo del sistema de diseño v2 (solo en desarrollo: /estilos).
 * Sirve para revisar de un vistazo todos los componentes y estados, y entra
 * en la regresión visual.
 */
export function EstilosPage(): JSX.Element {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  return (
    <div className={layoutStyles.page}>
      <PageHeader title="Sistema de diseño" actions={<Badge tone="warning">Solo desarrollo</Badge>} />
      {/* data-demo: los estados de carga de ejemplo no cuentan como "cargando" para los tests */}
      <div className={styles.grid} data-demo>
        <Card as="section" label="Colores">
          <h2 className={styles.h2}>Colores</h2>
          <div className={styles.swatches}>
            {COLORS.map((c) => (
              <div key={c} className={styles.swatch}>
                <span className={styles.chip} style={{ background: `var(${c})` }} />
                <code>{c}</code>
              </div>
            ))}
          </div>
        </Card>

        <Card as="section" label="Tipografía y espaciado">
          <h2 className={styles.h2}>Tipografía</h2>
          {SIZES.map(([t, uso]) => (
            <p key={t} className={styles.type} style={{ fontSize: `var(${t})` }}>
              {uso} <code>{t}</code>
            </p>
          ))}
          <h2 className={styles.h2}>Espaciado</h2>
          {SPACES.map((sp) => (
            <div key={sp} className={styles.space}><span style={{ width: `var(${sp})` }} /><code>{sp}</code></div>
          ))}
        </Card>

        <Card as="section" label="Botones">
          <h2 className={styles.h2}>Botones</h2>
          <div className={styles.row}>
            <Button icon="crear">Primario</Button>
            <Button variant="secondary" icon="editar">Secundario</Button>
            <Button variant="neutral">Neutro</Button>
          </div>
          <div className={styles.row}>
            <Button variant="success" icon="completar">Éxito</Button>
            <Button variant="danger">Peligro</Button>
            <Button variant="dangerOutline" icon="eliminar">Peligro suave</Button>
            <Button variant="ghost">Fantasma</Button>
          </div>
          <div className={styles.row}>
            <Button size="sm">Chico</Button>
            <Button size="sm" variant="secondary">Chico</Button>
            <Button disabled>Deshabilitado</Button>
            <Button loading>Guardando…</Button>
            <IconButton icon="anterior" label="Anterior" />
            <IconButton icon="siguiente" label="Siguiente" />
            <IconButton icon="cerrar" label="Cerrar" ghost />
          </div>
          <SegmentedControl label="Ejemplo" value="semana" onChange={() => undefined} options={[["semana", "Semana"], ["dia", "Día"], ["mes", "Mes"]]} />
          <TabNav label="Pestañas de ejemplo">
            <a href="/estilos" aria-current="page">Resumen</a>
            <a href="/estilos#gastos">Gastos</a>
            <a href="/estilos#comisiones">Comisiones</a>
          </TabNav>
        </Card>

        <Card as="section" label="Badges">
          <h2 className={styles.h2}>Badges y estados</h2>
          <div className={styles.row}>
            {APPOINTMENT_STATUSES.map((st) => <StatusBadge key={st} status={st} />)}
            {APPOINTMENT_STATUSES.map((st) => <StatusBadge key={`c-${st}`} status={st} compact />)}
          </div>
          <div className={styles.row}>
            <Badge>Marca</Badge><Badge tone="success">Éxito</Badge><Badge tone="warning">Aviso</Badge>
            <Badge tone="danger">Peligro</Badge><Badge tone="neutral">Neutro</Badge><Badge outline>Contorno</Badge>
            <ActiveBadge active /><ActiveBadge active={false} feminine />
          </div>
        </Card>

        <Card as="section" label="Formulario">
          <h2 className={styles.h2}>Formulario</h2>
          <form className={formStyles.form} onSubmit={(e) => e.preventDefault()}>
            <RequiredNote />
            <Field label="Nombre" required>{({ id }) => <input id={id} placeholder="Texto de ejemplo" />}</Field>
            <Field label="Con error" required error="Este dato es obligatorio">{({ id, invalid, describedBy }) => <input id={id} aria-invalid={invalid} aria-describedby={describedBy} />}</Field>
            <div className={formStyles.inlineRow}>
              <Field label="Opción">{({ id }) => <select id={id}><option>Elegí una</option></select>}</Field>
              <Field label="Fecha">{({ id }) => <input id={id} type="date" />}</Field>
            </div>
            <label className={formStyles.checkRow}><input type="checkbox" defaultChecked /> Casilla</label>
            <PaymentMethodField legend="Opciones excluyentes (medio de pago)" value={method} onChange={setMethod} />
            <Actions><Button variant="neutral">Cancelar</Button><Button type="submit">Guardar</Button></Actions>
          </form>
        </Card>

        <Card as="section" label="Datos">
          <h2 className={styles.h2}>Datos</h2>
          <StatCards label="Ejemplo de resumen" items={[
            { label: "Ingresos", value: 125000.5, icon: "caja", compare: { previous: 100000, label: "vs. feb" } },
            { label: "Gastos", value: 40000, compare: { previous: 32000, label: "vs. feb", higherIsBetter: false } },
            { label: "Comisiones", value: 50000, compare: { previous: 40000, label: "vs. feb", higherIsBetter: null } },
            { label: "Pendientes", value: 7, format: "count", icon: "pendiente", hint: "agendadas" },
            { label: "Balance", value: -2500, tone: "negative" },
          ]} />
          <DescriptionList items={[["Clienta", "María González"], ["Servicio", "Manicura clásica"], ["Precio", "$ 8.000,00"]]} />
          <div className={tableStyles.wrap}>
            <table className={`${tableStyles.table} ${tableStyles.compact}`}>
              <caption className={tableStyles.caption}>Tabla de ejemplo</caption>
              <thead><tr><th scope="col">Servicio</th><th scope="col" className={tableStyles.num}>Precio</th><th scope="col">Estado</th></tr></thead>
              <tbody>
                <tr><td>Corte de damas</td><td className={tableStyles.num}>$ 9.000,00</td><td><ActiveBadge active /></td></tr>
                <tr className={tableStyles.deleted}><td>Masaje</td><td className={tableStyles.num}>$ 14.000,00</td><td><ActiveBadge active={false} /></td></tr>
              </tbody>
            </table>
          </div>
          <Pagination label="Paginación de ejemplo" page={1} pageCount={3} total={24} noun="filas" onChange={() => undefined} />
        </Card>

        <Card as="section" label="Estados">
          <h2 className={styles.h2}>Estados</h2>
          <EmptyState title="Todavía no hay datos." description="Cuando cargues el primero, aparece acá."><Button icon="crear">Crear</Button></EmptyState>
          <ErrorState message="No pudimos cargar los datos." onRetry={() => undefined} />
          <Skeleton rows={2} />
        </Card>
      </div>
    </div>
  );
}
