import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPgPool, type DbPoolLike } from "./pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(
  pool: DbPoolLike,
  options?: { excludeFiles?: string[] }
): Promise<string[]> {
  const migrationsDir = path.resolve(__dirname, "../../db/migrations");
  const excluded = new Set(options?.excludeFiles ?? []);
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql") && !excluded.has(f))
    .sort();

  const applied: string[] = [];
  const client = await pool.connect();
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING",
          [file]
        );
        await client.query("COMMIT");
        applied.push(file);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    client.release();
  }
  return applied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run migrations.");
    process.exit(1);
  }
  const pool = createPgPool(databaseUrl);
  runMigrations(pool)
    .then((applied) => {
      console.log(`Applied migrations: ${applied.join(", ")}`);
      return pool.end();
    })
    .catch((err) => {
      console.error("Migration failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
