import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { config } from "../config.js";

const MIGRATION_LOCK_NAME = "barbershop_db_migrate";
const MIGRATION_LOCK_TIMEOUT_SECONDS = 10;

const migrationsDir = fileURLToPath(
  new URL("../../db/migrations", import.meta.url),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractAppliedFilenames(rows: unknown): Set<string> {
  if (!Array.isArray(rows)) {
    throw new Error("Unexpected query result when reading schema_migrations");
  }

  const applied = new Set<string>();
  for (const row of rows) {
    if (!isRecord(row) || typeof row["filename"] !== "string") {
      throw new Error("Invalid row shape in schema_migrations");
    }
    applied.add(row["filename"]);
  }
  return applied;
}

function extractLockResult(rows: unknown): number {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Unexpected query result when acquiring migration lock");
  }
  const firstRow = rows[0];
  if (!isRecord(firstRow) || typeof firstRow["acquired"] !== "number") {
    throw new Error("Invalid lock result from MySQL GET_LOCK");
  }
  return firstRow["acquired"];
}

async function runMigrations(): Promise<void> {
  const connection = await mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    multipleStatements: true,
    // Local Docker MySQL 8.4 uses a self-signed TLS cert; encrypt transport for caching_sha2_password
    ssl: { rejectUnauthorized: false },
  });

  let lockAcquired = false;

  try {
    const [lockRows] = await connection.query(
      "SELECT GET_LOCK(?, ?) AS acquired",
      [MIGRATION_LOCK_NAME, MIGRATION_LOCK_TIMEOUT_SECONDS],
    );

    if (extractLockResult(lockRows) !== 1) {
      throw new Error(
        `Could not acquire migration lock "${MIGRATION_LOCK_NAME}" within ${MIGRATION_LOCK_TIMEOUT_SECONDS}s`,
      );
    }
    lockAcquired = true;

    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const [appliedRows] = await connection.query(
      "SELECT filename FROM schema_migrations",
    );
    const applied = extractAppliedFilenames(appliedRows);

    const entries = await readdir(migrationsDir, { withFileTypes: true });
    const migrationFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    let appliedCount = 0;

    for (const filename of migrationFiles) {
      if (applied.has(filename)) {
        continue;
      }

      const filePath = path.join(migrationsDir, filename);
      const sql = await readFile(filePath, "utf8");

      await connection.query(sql);
      await connection.execute(
        "INSERT INTO schema_migrations (filename) VALUES (?)",
        [filename],
      );

      console.log(`Applied migration: ${filename}`);
      appliedCount += 1;
    }

    if (appliedCount === 0) {
      console.log("Database is up to date (no pending migrations).");
    } else {
      console.log(`Successfully applied ${appliedCount} migration(s).`);
    }
  } finally {
    if (lockAcquired) {
      try {
        await connection.query("SELECT RELEASE_LOCK(?)", [MIGRATION_LOCK_NAME]);
      } catch (releaseError) {
        console.error("Failed to release migration lock:", releaseError);
      }
    }
    await connection.end();
  }
}

runMigrations().catch((error: unknown) => {
  console.error("Migration failed:", error);
  process.exitCode = 1;
});
