import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import {
  closePool,
  lockBarbersForUpdate,
  pool,
  withTransaction,
} from "../src/db/pool.js";
import { seedDatabase } from "../src/db/seed.js";
import { resetDatabase } from "./helpers/test-env.js";

function extractCount(rows: unknown): number {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Expected COUNT(*) row");
  }
  const first = rows[0];
  if (typeof first !== "object" || first === null || !("total" in first)) {
    throw new Error("Missing total column in COUNT(*) row");
  }
  return Number(first.total);
}

function extractRowId(row: unknown): number {
  if (typeof row !== "object" || row === null || !("id" in row)) {
    throw new Error("Missing id column in row");
  }
  return Number(row.id);
}

describe("Database pool, seed idempotency, and deadlock-safe barber locks", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  after(async () => {
    await closePool();
  });

  it("rolls back all writes atomically when a transaction callback throws", async () => {
    await assert.rejects(
      withTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO shop_holidays (closed_date, reason)
           VALUES ('2026-12-25', 'Christmas')`,
        );
        throw new Error("Simulated failure after insert");
      }),
      /Simulated failure after insert/,
    );

    const [rows] = await pool.query(
      "SELECT COUNT(*) AS total FROM shop_holidays WHERE closed_date = '2026-12-25'",
    );
    assert.equal(extractCount(rows), 0);
  });

  it("seeds default shop_config, users, weekly schedules, and services idempotently", async () => {
    await seedDatabase();
    await seedDatabase();

    const [configRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM shop_config",
    );
    const [adminRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'ADMIN'",
    );
    const [barberRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'BARBER'",
    );
    const [scheduleRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM barber_weekly_schedules",
    );
    const [serviceRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM services",
    );

    assert.equal(extractCount(configRows), 1);
    assert.equal(extractCount(adminRows), 1);
    assert.equal(extractCount(barberRows), 2);
    assert.equal(extractCount(scheduleRows), 14);
    assert.equal(extractCount(serviceRows), 3);
  });

  it("serializes opposing-order multi-barber locks without deadlocking", async () => {
    await seedDatabase();
    const [rows] = await pool.query(
      "SELECT id FROM users WHERE role = 'BARBER' ORDER BY id ASC",
    );
    assert.ok(Array.isArray(rows) && rows.length === 2);

    const id1 = extractRowId(rows[0]);
    const id2 = extractRowId(rows[1]);

    const timeline: string[] = [];

    let releaseFirst!: () => void;
    const firstAcquired = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const txA = withTransaction(async (conn) => {
      const locked = await lockBarbersForUpdate(conn, [id2, id1, id2]);
      assert.deepEqual(
        locked.map((b) => b.id),
        [id1, id2],
      );
      timeline.push("txA:locked");
      releaseFirst();
      await new Promise((resolve) => setTimeout(resolve, 60));
      timeline.push("txA:releasing");
    });

    await firstAcquired;

    const txB = withTransaction(async (conn) => {
      const locked = await lockBarbersForUpdate(conn, [id1, id2]);
      assert.deepEqual(
        locked.map((b) => b.id),
        [id1, id2],
      );
      timeline.push("txB:locked");
    });

    await Promise.all([txA, txB]);

    assert.deepEqual(timeline, ["txA:locked", "txA:releasing", "txB:locked"]);
  });
});
