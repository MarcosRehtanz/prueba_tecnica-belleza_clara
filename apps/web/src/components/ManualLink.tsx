import type { JSX } from "react";
import { Icon } from "./Icon.js";
import { MANUAL_PAGINAS, MANUAL_PDF, type ManualSeccion } from "../manual/paginas.js";
import styles from "./ManualLink.module.css";

/** Nombre con el que se descarga el manual. */
const ARCHIVO = "Ciruela-Manual-del-sistema.pdf";

/**
 * Enlace a la sección del manual (PDF) que explica la pantalla actual. Abre en
 * otra pestaña, en la página de esa sección (`#page=`, lo entienden los
 * visores de PDF de los navegadores).
 */
export function ManualLink({ seccion }: { seccion: ManualSeccion }): JSX.Element {
  return (
    <a
      className={styles.link}
      href={`${MANUAL_PDF}#page=${MANUAL_PAGINAS[seccion]}`}
      target="_blank"
      rel="noopener"
      aria-label="Ver esta pantalla en el manual (PDF, se abre en otra pestaña)"
      title="Ver esta pantalla en el manual"
    >
      <Icon name="manual" size={16} />
      Manual
    </a>
  );
}

/** Descarga del manual completo (menú lateral y menú deslizable). */
export function ManualDownload({ className, labelClassName }: { className?: string; labelClassName?: string }): JSX.Element {
  return (
    <a className={[styles.download, className ?? ""].join(" ")} href={MANUAL_PDF} download={ARCHIVO} title="Descargar el manual (PDF)">
      <Icon name="descargar" size={18} />
      <span className={labelClassName}>Descargar manual</span>
    </a>
  );
}
