import { pathToFileURL } from "node:url";
import { DAYS_OF_WEEK, type DayOfWeek, type UserRole } from "@barbershop/shared";
import { hashPassword } from "../modules/auth/password.js";
import { closePool, withTransaction } from "./pool.js";

type SeedUser = {
  name: string;
  phoneNumber: string;
  plainPassword: string;
  role: UserRole;
};

type SeedService = {
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
};

const SEED_USERS: readonly SeedUser[] = [
  {
    name: "Quản trị viên",
    phoneNumber: "0900000001",
    plainPassword: "admin123",
    role: "ADMIN",
  },
  {
    name: "Thợ Minh",
    phoneNumber: "0900000002",
    plainPassword: "barber123",
    role: "BARBER",
  },
  {
    name: "Thợ Hùng",
    phoneNumber: "0900000003",
    plainPassword: "barber123",
    role: "BARBER",
  },
];

const SEED_SERVICES: readonly SeedService[] = [
  {
    name: "Cắt tóc nam cơ bản",
    description: "Tư vấn kiểu tóc, cắt tạo form và xả sạch",
    price: 80_000,
    durationMinutes: 30,
  },
  {
    name: "Cắt + Gội thư giãn",
    description: "Cắt tạo kiểu kèm gội đầu massage thư giãn",
    price: 120_000,
    durationMinutes: 45,
  },
  {
    name: "Combo Cắt + Gội + Uốn nhẹ",
    description: "Trọn gói cắt tạo kiểu, gội và uốn tạo phồng tự nhiên",
    price: 250_000,
    durationMinutes: 60,
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractNumericId(row: unknown): number {
  if (!isRecord(row)) {
    throw new Error("Expected row object with id");
  }
  const id = Number(row["id"]);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid id in seed lookup");
  }
  return id;
}

function extractInsertId(result: unknown): number {
  if (!isRecord(result) || typeof result["insertId"] !== "number") {
    throw new Error("Expected numeric insertId during seed");
  }
  return result["insertId"];
}

export async function seedDatabase(): Promise<void> {
  const hashedPasswords = new Map<string, string>();
  for (const user of SEED_USERS) {
    hashedPasswords.set(user.phoneNumber, await hashPassword(user.plainPassword));
  }

  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO shop_config (
         id, open_time, close_time, work_days,
         cancel_cutoff_minutes, min_advance_booking_minutes, max_advance_booking_days
       )
       VALUES (1, '08:30:00', '20:30:00', 'MON,TUE,WED,THU,FRI,SAT,SUN', 120, 30, 30)
       ON DUPLICATE KEY UPDATE id = id`,
    );

    const seededBarberIds: number[] = [];

    for (const user of SEED_USERS) {
      const [existingRows] = await conn.execute(
        "SELECT id FROM users WHERE phone_number = ? LIMIT 1",
        [user.phoneNumber],
      );

      let userId: number;
      if (Array.isArray(existingRows) && existingRows.length > 0) {
        userId = extractNumericId(existingRows[0]);
      } else {
        const passwordHash = hashedPasswords.get(user.phoneNumber);
        if (passwordHash === undefined) {
          throw new Error(`Missing hashed password for ${user.phoneNumber}`);
        }
        const [insertResult] = await conn.execute(
          `INSERT INTO users (name, phone_number, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, TRUE)`,
          [user.name, user.phoneNumber, passwordHash, user.role],
        );
        userId = extractInsertId(insertResult);
      }

      if (user.role === "BARBER") {
        seededBarberIds.push(userId);
      }
    }

    for (const barberId of seededBarberIds) {
      for (const day of DAYS_OF_WEEK) {
        const isWorking: boolean = day !== ("SUN" satisfies DayOfWeek);
        await conn.execute(
          `INSERT IGNORE INTO barber_weekly_schedules (
             barber_id, barber_role, day_of_week, is_working, start_time, end_time
           )
           VALUES (?, 'BARBER', ?, ?, ?, ?)`,
          [
            barberId,
            day,
            isWorking,
            isWorking ? "09:00:00" : null,
            isWorking ? "19:00:00" : null,
          ],
        );
      }
    }

    for (const service of SEED_SERVICES) {
      const [existingRows] = await conn.execute(
        "SELECT id FROM services WHERE name = ? LIMIT 1",
        [service.name],
      );
      if (Array.isArray(existingRows) && existingRows.length > 0) {
        continue;
      }
      await conn.execute(
        `INSERT INTO services (name, description, price, duration_minutes, is_active)
         VALUES (?, ?, ?, ?, TRUE)`,
        [
          service.name,
          service.description,
          service.price,
          service.durationMinutes,
        ],
      );
    }
  });
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  seedDatabase()
    .then(() => {
      console.log("Database seed completed successfully.");
    })
    .catch((error: unknown) => {
      console.error("Database seed failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool();
    });
}
