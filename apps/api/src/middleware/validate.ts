import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { apiErrorBody, zodIssuesToApiIssues } from "@belleza-clara/shared";

/** Valida `req[source]` con un esquema de `shared` y responde 400 con el formato estándar `{ message, issues }`. */
export function validate<T extends z.ZodTypeAny>(schema: T, source: "body" | "query" = "body") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      res.status(400).json(
        apiErrorBody("Los datos enviados no son válidos.", zodIssuesToApiIssues(result.error)),
      );
      return;
    }
    // Reemplaza el crudo por lo parseado/coaccionado para que el handler reciba tipos.
    req[source] = result.data;
    next();
  };
}
