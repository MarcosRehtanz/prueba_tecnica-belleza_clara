import type { JSX, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { agendaBackSearch, type AgendaFromSearch } from "../../utils/nav.js";

/** Link a /agenda que restaura los filtros y la vista recibidos en `from` [4]. */
export function AgendaBackLink({ children, className, from }: { children: ReactNode; className?: string; from?: AgendaFromSearch }): JSX.Element {
  return (
    <Link to="/agenda" search={agendaBackSearch(from) as never} className={className}>
      {children}
    </Link>
  );
}
