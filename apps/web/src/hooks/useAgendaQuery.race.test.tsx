// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PagedAppointments } from "@belleza-clara/shared";
import { useAgendaQuery } from "./useAgendaQuery.js";

/** Fetcher controlado: cada consulta queda pendiente hasta que el test la resuelve. */
function deferredFetcher() {
  const pending = new Map<string, (v: PagedAppointments) => void>();
  const queries: string[] = [];
  const fetcher = (query: string): Promise<PagedAppointments> =>
    new Promise<PagedAppointments>((resolve) => {
      queries.push(query);
      pending.set(query, resolve);
    });
  /** Resuelve la consulta `query` como si su respuesta llegara ahora. */
  const settle = async (query: string, items: PagedAppointments["items"]) => {
    const resolve = pending.get(query);
    if (!resolve) throw new Error(`consulta inexistente: ${query}`);
    await act(async () => {
      resolve(page(items));
      await Promise.resolve();
    });
  };
  return { fetcher, settle, queries };
}

function page(items: PagedAppointments["items"]): PagedAppointments {
  return {
    items,
    total: items.length,
    page: 1,
    totalPages: 1,
    summary: { completedRevenue: 0, countByStatus: { pending: 0, completed: 0, cancelled: 0 } },
  };
}

const cita = (id: string): PagedAppointments["items"][number] => ({
  id,
  clientId: "cli-1",
  clientName: `Clienta ${id}`,
  clientPhone: "1155550000",
  serviceId: "srv-1",
  employeeId: "emp-1",
  dateTime: "2027-01-01T10:00",
  status: "pending",
  precioCobrado: 1000,
  notes: undefined,
  serviceName: "Manicura",
  employeeName: "Lucía",
});

describe("useAgendaQuery — respuestas fuera de orden [5]", () => {
  it("resoluciones fuera de orden: gana SIEMPRE la última consulta emitida", async () => {
    const { fetcher, settle, queries } = deferredFetcher();

    // 1) sale la consulta A ("vieja") y queda pendiente
    const { result, rerender } = renderHook(({ q }) => useAgendaQuery(q, fetcher), { initialProps: { q: "A" } });
    // 2) el usuario cambia de búsqueda: sale B ("nueva"); A sigue pendiente
    rerender({ q: "B" });
    expect(queries).toEqual(["A", "B"]);

    // 3) B responde primero → la UI muestra B
    await settle("B", [cita("gano-B")]);
    expect(result.current.status).toBe("ok");
    expect(result.current.data?.items.map((a) => a.id)).toEqual(["gano-B"]);

    // 4) A responde TARDE (fuera de orden) → debe descartarse por secuencia
    await settle("A", [cita("perdio-A")]);
    expect(result.current.data?.items.map((a) => a.id)).toEqual(["gano-B"]);
    expect(result.current.status).toBe("ok");
  });

  it("sin abort (respuesta tardía ya resuelta) gana siempre la última secuencia", async () => {
    // fetcher que IGNORA el signal: simula una respuesta que llegó cuando el
    // abort ya no podía cortarla (fetch completado, microtask pendiente).
    const late: Array<(v: PagedAppointments) => void> = [];
    const fetcher = (query: string): Promise<PagedAppointments> =>
      new Promise<PagedAppointments>((resolve) => {
        late.push(resolve);
        if (query === "nueva") resolve(page([cita("ganadora-nueva")])); // inmediata
      });

    const { result, rerender } = renderHook(({ q }) => useAgendaQuery(q, fetcher), { initialProps: { q: "vieja" } });
    rerender({ q: "nueva" });

    // la vieja responde ahora, tarde (el abort ya fue llamado pero este fetcher no lo escucha)
    await act(async () => {
      late[0]?.(page([cita("perdedora-vieja")]));
      await new Promise((r) => setTimeout(r, 30));
    });

    // La UI conserva SOLO la última búsqueda [5]
    expect(result.current.data?.items.map((a) => a.id)).toEqual(["ganadora-nueva"]);
  });

  it("un error posterior no borra datos de una consulta superada", async () => {
    const boom = vi.fn((query: string): Promise<PagedAppointments> => {
      if (query === "mala") return Promise.reject(new Error("red"));
      return Promise.resolve(page([cita("ok-data")]));
    });
    const { result, rerender } = renderHook(({ q }) => useAgendaQuery(q, boom), { initialProps: { q: "buena" } });
    await waitFor(() => expect(result.current.status).toBe("ok"));
    rerender({ q: "mala" });
    await waitFor(() => expect(result.current.status).toBe("error"));
    rerender({ q: "buena" });
    await waitFor(() => expect(result.current.status).toBe("ok"));
    expect(result.current.data?.items[0]?.id).toBe("ok-data");
  });
});

describe("reversión optimista concurrente [3]", () => {
  /** Cambio de estado de una cita de $1000: mismo cálculo que la Agenda. */
  const shift = (from: "pending" | "completed", to: "pending" | "completed") => (sm: PagedAppointments["summary"]) => ({
    completedRevenue: sm.completedRevenue + (to === "completed" ? 1000 : 0) - (from === "completed" ? 1000 : 0),
    countByStatus: { ...sm.countByStatus, [from]: sm.countByStatus[from] - 1, [to]: sm.countByStatus[to] + 1 },
  });

  it("si A falla y B se guarda, revertir A no se lleva puesto el cambio de B", async () => {
    const initial = { ...page([cita("A"), cita("B")]), summary: { completedRevenue: 0, countByStatus: { pending: 2, completed: 0, cancelled: 0 } } };
    const { result } = renderHook(() => useAgendaQuery("q", async () => initial));
    await waitFor(() => expect(result.current.status).toBe("ok"));

    // dos optimistas en vuelo: A y B pasan a completada
    act(() => result.current.patchOptimistic("A", { status: "completed" }, shift("pending", "completed")));
    act(() => result.current.patchOptimistic("B", { status: "completed" }, shift("pending", "completed")));
    expect(result.current.data?.summary.completedRevenue).toBe(2000);

    // falla A: se deshace SOLO A (antes se restauraba una foto previa y se perdía B)
    act(() => result.current.revertOptimistic("A", "completed", { status: "pending" }, shift("completed", "pending")));
    expect(result.current.data?.items.find((a) => a.id === "A")?.status).toBe("pending");
    expect(result.current.data?.items.find((a) => a.id === "B")?.status).toBe("completed");
    expect(result.current.data?.summary).toEqual({ completedRevenue: 1000, countByStatus: { pending: 1, completed: 1, cancelled: 0 } });
  });

  it("si la fila ya no está (cambió el filtro), revertir no toca los datos nuevos", async () => {
    const { result } = renderHook(() => useAgendaQuery("q", async () => page([cita("Z")])));
    await waitFor(() => expect(result.current.status).toBe("ok"));
    const before = result.current.data;
    act(() => result.current.revertOptimistic("A", "completed", { status: "pending" }, shift("completed", "pending")));
    expect(result.current.data).toBe(before);
  });
});
