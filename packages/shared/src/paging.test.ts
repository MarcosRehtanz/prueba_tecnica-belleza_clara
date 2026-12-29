import { describe, expect, it } from "vitest";
import { PAGE_SIZES, cajaSearchSchema, clientasSearchSchema, clientsQuerySchema, movementsQuerySchema } from "./schemas.js";

describe("paginado en la API", () => {
  it("coacciona página y tamaño desde la querystring, con valores por defecto", () => {
    expect(clientsQuerySchema.parse({})).toEqual({ q: undefined, page: 1, limit: PAGE_SIZES.clients });
    expect(clientsQuerySchema.parse({ page: "3", limit: "5", q: "  ana " })).toEqual({ q: "ana", page: 3, limit: 5 });
  });

  it("rechaza tamaños fuera de rango con el mismo mensaje que la agenda", () => {
    expect(clientsQuerySchema.safeParse({ limit: "500" }).error?.issues[0]?.message).toBe("La cantidad por página no puede superar 50");
    expect(clientsQuerySchema.safeParse({ page: "0" }).error?.issues[0]?.message).toBe("La página debe ser 1 o más");
  });

  it("movimientos: la cuenta tiene que ser cash o transfer", () => {
    expect(movementsQuerySchema.safeParse({ account: "cajon" }).success).toBe(false);
    expect(movementsQuerySchema.parse({ account: "cash" }).account).toBe("cash");
  });
});

describe("paginado en la URL", () => {
  it("una página o búsqueda inválida se descarta sin romper", () => {
    expect(clientasSearchSchema.parse({ page: "abc", q: "x".repeat(200) })).toEqual({ page: undefined, q: undefined });
    expect(cajaSearchSchema.parse({ page: "2", cuenta: "banco" })).toMatchObject({ page: 2, cuenta: undefined });
  });
});
