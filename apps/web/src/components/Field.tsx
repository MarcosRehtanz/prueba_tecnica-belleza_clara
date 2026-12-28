import { useId, type JSX } from "react";
import styles from "./Field.module.css";
import { Icon } from "./Icon.js";

/** Leyenda que explica la convención de campos obligatorios. */
export function RequiredNote(): JSX.Element {
  return (
    <p className={styles.requiredNote}>
      Los campos marcados con <span aria-hidden="true">*</span>
      <span className={styles.srOnly}>asterisco</span> son obligatorios.
    </p>
  );
}

interface FieldProps {
  label: string;
  /** Marca el campo como obligatorio: agrega asterisco visual + anuncio accesible. */
  required?: boolean;
  /** id del error para aria-describedby. Se genera si no se pasa. */
  error?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => JSX.Element;
}

/** Campo con etiqueta asociada y mensaje de error conectado por ARIA [7]. */
export function Field({ label, required = false, error, children }: FieldProps): JSX.Element {
  const reactId = useId();
  const inputId = `field-${reactId}`;
  const errorId = `${inputId}-error`;

  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>
        {label}{" "}
        {required ? (
          <>
            <span className={styles.requiredMark} aria-hidden="true">*</span>
            <span className={styles.srOnly}> (obligatorio)</span>
          </>
        ) : null}
      </label>
      {children({ id: inputId, describedBy: error ? errorId : undefined, invalid: Boolean(error) })}
      {error && (
        <p className={styles.error} id={errorId} role="alert">
          <Icon name="error" size={14} />
          {error}
        </p>
      )}
    </div>
  );
}
