import mysql, { type Pool, type PoolConnection } from "mysql2/promise";
import { SHOP_TIMEZONE_OFFSET } from "@barbershop/shared";
import { config } from "../config.js";

const MAX_TRANSACTION_RETRIES = 3;
const MYSQL_DEADLOCK_ERRNO = 1213;
const MYSQL_LOCK_WAIT_TIMEOUT_ERRNO = 1205;

export type LockedBarber = {
  id: number;
  isActive: boolean;
};

export const pool: Pool = mysql.createPool({
  host: config.mysql.host,
  port: config.mysql.port,
  user: config.mysql.user,
  password: config.mysql.password,
  database: config.mysql.database,
  timezone: SHOP_TIMEZONE_OFFSET,
  // Local Docker MySQL 8.4 uses a self-signed TLS cert; encrypt transport for caching_sha2_password
  ssl: { rejectUnauthorized: false },
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRetryableLockError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }
  const errno = error["errno"];
  return errno === MYSQL_DEADLOCK_ERRNO || errno === MYSQL_LOCK_WAIT_TIMEOUT_ERRNO;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt += 1) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (error: unknown) {
      try {
        await conn.rollback();
      } catch (rollbackError: unknown) {
        console.error("Failed to rollback transaction:", rollbackError);
      }
      if (attempt < MAX_TRANSACTION_RETRIES && isRetryableLockError(error)) {
        continue;
      }
      throw error;
    } finally {
      conn.release();
    }
  }
  throw new Error("Transaction retry loop exhausted unexpectedly");
}

function parseLockedBarberRow(row: unknown): LockedBarber {
  if (!isRecord(row)) {
    throw new Error("Invalid barber lock row returned from MySQL");
  }
  const id = Number(row["id"]);
  const rawActive = row["is_active"];
  const isActive = rawActive === 1 || rawActive === true;
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid barber id returned from lock query");
  }
  if (rawActive !== 0 && rawActive !== 1 && typeof rawActive !== "boolean") {
    throw new Error("Invalid is_active flag returned from lock query");
  }
  return { id, isActive };
}

export async function lockBarbersForUpdate(
  conn: PoolConnection,
  barberIds: readonly number[],
): Promise<LockedBarber[]> {
  const uniqueSortedIds = [...new Set(barberIds)].sort((a, b) => a - b);
  if (uniqueSortedIds.length === 0) {
    return [];
  }
  for (const id of uniqueSortedIds) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new RangeError(`Invalid barberId for row lock: ${id}`);
    }
  }

  const placeholders = uniqueSortedIds.map(() => "?").join(", ");
  const [rows] = await conn.execute(
    `SELECT id, is_active FROM users WHERE id IN (${placeholders}) AND role = 'BARBER' ORDER BY id ASC FOR UPDATE`,
    uniqueSortedIds,
  );
  if (!Array.isArray(rows)) {
    throw new Error("Unexpected query result when locking barber rows");
  }
  return rows.map(parseLockedBarberRow);
}

export async function closePool(): Promise<void> {
  await pool.end();
}
