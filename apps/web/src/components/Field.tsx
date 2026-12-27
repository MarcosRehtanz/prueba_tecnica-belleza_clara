import { useId, type JSX } from "react";
import styles from "./Field.module.css";

interface FieldProps {
  label: string;
  /** id del error para aria-describedby. Se genera si no se pasa. */
  error?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => JSX.Element;
}

/** Campo con etiqueta asociada y mensaje de error conectado por ARIA [7]. */
export function Field({ label, error, children }: FieldProps): JSX.Element {
  const reactId = useId();
  const inputId = `field-${reactId}`;
  const errorId = `${inputId}-error`;

  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{label}</label>
      {children({ id: inputId, describedBy: error ? errorId : undefined, invalid: Boolean(error) })}
      {error && (
        <p className={styles.error} id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
