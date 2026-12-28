import type { JSX, ReactNode } from "react";
import { Link, type HistoryState } from "@tanstack/react-router";
import { agendaBackSearch } from "../../utils/nav.js";

/** Link a /agenda que restaura los filtros y la vista del origen (state.from) [4]. */
export function AgendaBackLink({ children, className, state }: { children: ReactNode; className?: string; state: HistoryState | undefined }): JSX.Element {
  return (
    <Link to="/agenda" search={agendaBackSearch(state) as never} className={className}>
      {children}
    </Link>
  );
}
