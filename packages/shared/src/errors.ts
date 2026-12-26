import { z } from "zod";

/** Issue individual, con el camino al campo en notación de puntos (`clientPhone`, `items.0.id`). */
export const apiIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});

/**
 * Formato estándar de error de la API, usado por `apps/api` al responder
 * y por `apps/web` al mostrar (mismo mensaje sin importar de dónde venga).
 */
export const apiErrorBodySchema = z.object({
  message: z.string(),
  issues: z.array(apiIssueSchema),
});

export type ApiIssue = z.infer<typeof apiIssueSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

/** Convierte los issues de un `ZodError` al formato estándar plano. */
export function zodIssuesToApiIssues(error: z.ZodError): ApiIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((segment) => String(segment)).join("."),
    message: issue.message,
  }));
}

/** Arma el cuerpo de error que responde la API. */
export function apiErrorBody(message: string, issues: ApiIssue[]): ApiErrorBody {
  return { message, issues };
}

/**
 * Interpreta el JSON de una respuesta de error de la API.
 * Devuelve `null` si el cuerpo no sigue el formato (respuesta HTML, proxy, etc.).
 */
export function parseApiErrorBody(body: unknown): ApiErrorBody | null {
  const parsed = apiErrorBodySchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}
