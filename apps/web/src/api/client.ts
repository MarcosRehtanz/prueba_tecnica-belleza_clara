import { parseApiErrorBody, type ApiIssue } from "@belleza-clara/shared";

/** Error tipado que representa una respuesta de error de la API. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Distingue un abort de un fetch del resto de los errores. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

interface RequestOptions {
  signal?: AbortSignal;
  body?: unknown;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
}

/** Cliente HTTP mínimo: mismo origen (proxy /api), JSON en ambos sentidos, errores → ApiError. */
export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { signal, body, method = "GET" } = opts;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (isAbort(error)) throw error; // se propaga para que el llamador lo descarte
    throw new ApiError(0, "No se pudo conectar con el servidor.");
  }

  if (!response.ok) {
    const raw = (await response.json().catch(() => null)) as unknown;
    const parsed = parseApiErrorBody(raw);
    throw new ApiError(response.status, parsed?.message ?? "Ocurrió un error.", parsed?.issues ?? []);
  }

  // 204 o cuerpo vacío: no intentar parsear JSON.
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}
