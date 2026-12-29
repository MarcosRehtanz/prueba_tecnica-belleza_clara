import { useEffect, useId, useRef, useState, type JSX } from "react";
import { PAGE_SIZES, type Client, type Paged } from "@belleza-clara/shared";
import { apiFetch, isAbort } from "../api/client.js";
import styles from "./ClientSearch.module.css";

/** Espera entre teclas antes de consultar a la API. */
const SEARCH_DEBOUNCE_MS = 200;

interface ClientSearchProps {
  /** Clienta existente elegida, o `null` (sin elegir o clienta nueva). */
  selected: Client | null;
  /** Clienta existente elegida, o `null` cuando se deja de usar la selección. */
  onChange: (client: Client | null) => void;
  /** "+ Nueva clienta": recibe lo tipeado para precargarlo en "Nombre". */
  onNewClient: (typed: string) => void;
  /** id del input, para que el `<label htmlFor>` externo lo nombre [7]. */
  id: string;
  /** Si el campo está en error (la clienta es obligatoria). */
  invalid?: boolean;
  describedBy?: string;
}

/**
 * Buscador de clientas [7]: autocomplete por nombre o teléfono que consulta a
 * la API (paginado real: trae solo las primeras coincidencias). Cada tecla
 * cancela la consulta anterior (AbortController) y solo se muestran resultados
 * del texto ACTUAL: una respuesta vieja nunca se ve [5]. Incluye "+ Nueva clienta".
 */
export function ClientSearch({ selected, onChange, onNewClient, id, invalid, describedBy }: ClientSearchProps): JSX.Element {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-opt-${index}`;

  const value = selected?.id ?? "";
  // Resultados etiquetados con el texto que los pidió: si no coincide con el
  // actual, no se muestran (aunque la respuesta llegue tarde).
  const [results, setResults] = useState<{ q: string; items: Client[] }>({ q: "\u0000", items: [] });
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const term = query.trim();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFailed(false);
    const timer = setTimeout(() => {
      const qs = `limit=${PAGE_SIZES.clientSearch}${term ? `&q=${encodeURIComponent(term)}` : ""}`;
      apiFetch<Paged<Client>>(`/api/clients?${qs}`, { signal: controller.signal })
        .then((page) => setResults({ q: term, items: page.items }))
        .catch((error) => { if (!isAbort(error)) setFailed(true); });
    }, term ? SEARCH_DEBOUNCE_MS : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, open, retryKey]);

  const ready = results.q === term;
  const matches = ready ? results.items : [];
  const loading = open && !ready && !failed;

  // cerrar con clic fuera
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function pick(client: Client) {
    onChange(client);
    setQuery(client.name);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, matches.length)); // incluye el ítem "+Nueva"
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < matches.length) pick(matches[activeIndex] as Client);
      else if (activeIndex === matches.length) newClient();
    } else if (e.key === "Escape" && open) {
      e.stopPropagation(); // cierra la sugerencia sin cerrar el modal
      setOpen(false);
    }
  }

  function newClient() {
    onChange(null);
    onNewClient(query.trim());
    setQuery("");
    setOpen(false);
  }

  // Ítem activo (para el lector de pantalla): índice `matches.length` es "+ Nueva".
  const activeId = open && activeIndex >= 0 && activeIndex <= matches.length ? optionId(activeIndex) : undefined;

  return (
    <div className={styles.root} ref={rootRef}>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        autoComplete="off"
        placeholder="Buscar clienta por nombre o teléfono"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
          if (value) onChange(null); // dejar de usar la selección previa al retipear
        }}
        onKeyDown={onKeyDown}
      />
      {selected && <span className={styles.selectedTag}>Elegida: {selected.name}</span>}
      {open && (
        <ul id={listboxId} role="listbox" className={styles.listbox} aria-label="Clientas sugeridas">
          {/* Mensajes informativos: no son opciones elegibles. */}
          {loading && <li role="presentation" className={styles.noMatches}>Buscando…</li>}
          {failed && (
            <li role="presentation" className={styles.noMatches}>
              No pudimos buscar clientas.{" "}
              <button type="button" className={styles.retry} onMouseDown={(e) => { e.preventDefault(); setRetryKey((k) => k + 1); }}>Reintentar</button>
            </li>
          )}
          {ready && matches.length === 0 && (
            <li role="presentation" className={styles.noMatches}>{term ? `Sin coincidencias para “${term}”` : "Todavía no hay clientas"}</li>
          )}
          {matches.map((c, i) => (
            <li
              key={c.id}
              id={optionId(i)}
              role="option"
              aria-selected={c.id === value}
              className={`${styles.option} ${i === activeIndex ? styles.active : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c);
              }}
            >
              <span className={styles.optionName}>{highlight(c.name, query)}</span>
              <span className={styles.optionPhone}>{c.phone}</span>
            </li>
          ))}
          <li
            id={optionId(matches.length)}
            role="option"
            aria-selected={activeIndex === matches.length && !value}
            className={`${styles.newOption} ${activeIndex === matches.length ? styles.active : ""}`}
            onMouseDown={(e) => {
              e.preventDefault();
              newClient();
            }}
          >
            + Nueva clienta{query ? ` “${query.trim()}”` : ""}
          </li>
        </ul>
      )}
    </div>
  );
}

/** Resalta el trecho coincidente del nombre (tooltip visual mientras tipea). */
function highlight(name: string, query: string): JSX.Element {
  const q = query.trim().toLowerCase();
  if (!q) return <>{name}</>;
  const idx = name.toLowerCase().indexOf(q);
  if (idx === -1) return <>{name}</>;
  return (
    <>
      {name.slice(0, idx)}
      <mark className={styles.mark}>{name.slice(idx, idx + q.length)}</mark>
      {name.slice(idx + q.length)}
    </>
  );
}
