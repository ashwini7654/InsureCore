import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPgPool, type DbPoolLike } from "./pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runSeeds(pool: DbPoolLike): Promise<string[]> {
  const seedsDir = path.resolve(__dirname, "../../db/seeds");
  const files = fs
    .readdirSync(seedsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const executed: string[] = [];
  const client = await pool.connect();
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(seedsDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("COMMIT");
        executed.push(file);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    client.release();
  }
  return executed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run seeds.");
    process.exit(1);
  }
  const pool = createPgPool(databaseUrl);
  runSeeds(pool)
    .then((executed) => {
      console.log(`Executed seeds: ${executed.join(", ")}`);
      return pool.end();
    })
    .catch((err) => {
      console.error("Seed failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
