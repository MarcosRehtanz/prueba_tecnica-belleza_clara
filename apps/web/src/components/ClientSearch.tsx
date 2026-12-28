import { useEffect, useId, useMemo, useRef, useState, type JSX } from "react";
import type { Client } from "@belleza-clara/shared";
import styles from "./ClientSearch.module.css";

interface ClientSearchProps {
  clients: Client[];
  loading?: boolean;
  /** id elegido (existente) o "" cuando se pasó a clienta nueva. */
  value: string;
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
 * Buscador de clientas estilo Material [7]: autocomplete por nombre/teléfono con
 * lista desplegable. Cada tecla cancela la búsqueda anterior (AbortController del
 * padre + filtrado local inmediato) y muestra la nueva. Incluye "+ Nueva clienta".
 */
export function ClientSearch({ clients, loading, value, onChange, onNewClient, id, invalid, describedBy }: ClientSearchProps): JSX.Element {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-opt-${index}`;

  // Filtrado reactivo: al escribir, la lista visible es SOLO la del término actual
  // (las coincidencias viejas desaparecen en el mismo render — no hay respuesta tardía).
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients.slice(0, 8);
    return clients.filter((c) => c.name.toLowerCase().includes(q) || c.phone.replace(/\s/g, "").includes(q.replace(/\s/g, ""))).slice(0, 8);
  }, [clients, query]);

  const selected = clients.find((c) => c.id === value);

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
        placeholder={loading ? "Cargando clientas…" : "Buscar clienta por nombre o teléfono"}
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
          {matches.length === 0 && !loading && (
            // Mensaje informativo: no es una opción elegible.
            <li role="presentation" className={styles.noMatches}>{query ? `Sin coincidencias para “${query}”` : "Todavía no hay clientas"}</li>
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
