import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { studioNow } from "@belleza-clara/shared";

/**
 * Copia consistente de la base (aunque la API esté andando): `VACUUM INTO`
 * escribe un archivo nuevo y compacto con todo lo confirmado hasta ese momento.
 * Uso: `pnpm db:backup` → apps/api/data/backups/belleza-AAAA-MM-DD-HHmm.db
 * (DB_FILE elige otra base dentro de data/, igual que la API).
 */
const dataDir = join(process.cwd(), "data");
const dbFile = join(dataDir, process.env.DB_FILE ?? "belleza.db");
if (!existsSync(dbFile)) {
  console.error(`No existe la base ${dbFile}: arrancá la API al menos una vez.`);
  process.exit(1);
}
const backupsDir = join(dataDir, "backups");
mkdirSync(backupsDir, { recursive: true });
const stamp = studioNow().replace("T", "-").replace(":", "");
const target = join(backupsDir, `${(process.env.DB_FILE ?? "belleza.db").replace(/\.db$/, "")}-${stamp}.db`);
if (existsSync(target)) {
  console.error(`Ya existe ${target}; esperá un minuto o movelo.`);
  process.exit(1);
}
const db = new DatabaseSync(dbFile, { readOnly: true });
db.prepare("VACUUM INTO ?").run(target);
db.close();
console.log(`Respaldo listo: ${target}`);
