import type { ButtonHTMLAttributes, JSX, ReactNode, Ref } from "react";
import { Link } from "@tanstack/react-router";
import { Icon, type IconName } from "../Icon.js";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "neutral" | "success" | "danger" | "dangerOutline" | "ghost";
export type ButtonSize = "sm" | "md";

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Ícono decorativo antes del texto. */
  icon?: IconName;
  /** Escritura en curso: deshabilita y anuncia `aria-busy`. */
  loading?: boolean;
  full?: boolean;
  children: ReactNode;
  /** React 19: `ref` llega como prop común (p. ej. para devolver el foco). */
  ref?: Ref<HTMLButtonElement>;
}

/** Clases del botón: también sirven para un `<Link>` con aspecto de botón. */
export function buttonClass({ variant = "primary", size = "md", full = false }: { variant?: ButtonVariant; size?: ButtonSize; full?: boolean } = {}): string {
  return [styles.button, styles[variant], size === "sm" ? styles.sm : "", full ? styles.full : ""].filter(Boolean).join(" ");
}

/** Botón único de la app (sistema de diseño v2). `type="button"` por defecto. */
export function Button({
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  full = false,
  children,
  type = "button",
  disabled,
  className,
  ref,
  ...rest
}: ButtonOwnProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">): JSX.Element {
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[buttonClass({ variant, size, full }), className].filter(Boolean).join(" ")}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 16} />}
      {children}
    </button>
  );
}

/** Enlace con aspecto de botón (navegación, no acción). */
export function ButtonLink({ to, children, variant = "primary", size = "md", icon }: { to: "/agenda" | "/servicios" | "/empleadas" | "/clientas" | "/caja"; children: ReactNode; variant?: ButtonVariant; size?: ButtonSize; icon?: IconName }): JSX.Element {
  return (
    <Link to={to} search={{}} className={buttonClass({ variant, size })}>
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 16} />}
      {children}
    </Link>
  );
}

/** Botón de solo ícono: el `label` es obligatorio (nombre accesible) [7]. */
export function IconButton({
  icon,
  label,
  size = "md",
  ghost = false,
  className,
  ...rest
}: { icon: IconName; label: string; size?: ButtonSize; ghost?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label">): JSX.Element {
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      className={[styles.iconButton, size === "sm" ? styles.sm : "", ghost ? styles.ghostIcon : "", className].filter(Boolean).join(" ")}
    >
      <Icon name={icon} size={size === "sm" ? 16 : 18} />
    </button>
  );
}
