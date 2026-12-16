import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

const envPath = fileURLToPath(new URL("../../.env", import.meta.url));
dotenv.config({ path: envPath });

const SAFE_DB_NAME_REGEX = /^[a-zA-Z0-9_]+$/;
const SAFE_USER_NAME_REGEX = /^[a-zA-Z0-9_-]+$/;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function parsePort(raw: string): number {
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MYSQL_PORT must be an integer from 1 to 65535");
  }
  return port;
}

function resolveTestDatabaseName(devDbName: string): string {
  const override = process.env["MYSQL_TEST_DATABASE"]?.trim();
  const testDbName =
    override !== undefined && override.length > 0
      ? override
      : `${devDbName}_test`;

  if (!SAFE_DB_NAME_REGEX.test(testDbName)) {
    throw new Error(
      `Invalid test database name "${testDbName}": only [a-zA-Z0-9_] characters are allowed`,
    );
  }
  if (testDbName === devDbName || !testDbName.endsWith("_test")) {
    throw new Error(
      `Refusing to use "${testDbName}" as test database: must differ from MYSQL_DATABASE and end with "_test"`,
    );
  }
  return testDbName;
}

function runSubprocess(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env,
      shell: false,
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (signal !== null) {
        resolve(1);
        return;
      }
      resolve(code ?? 1);
    });
  });
}

async function main(): Promise<void> {
  const host = requireEnv("MYSQL_HOST");
  const port = parsePort(requireEnv("MYSQL_PORT"));
  const devDbName = requireEnv("MYSQL_DATABASE");
  const appUser = requireEnv("MYSQL_USER");
  if (!SAFE_USER_NAME_REGEX.test(appUser)) {
    throw new Error(
      `Invalid MYSQL_USER "${appUser}": only [a-zA-Z0-9_-] characters are allowed`,
    );
  }
  const rootPassword = requireEnv("MYSQL_ROOT_PASSWORD");
  const testDbName = resolveTestDatabaseName(devDbName);
  const quotedAppUser = mysql.escape(appUser);

  const rootConn = await mysql.createConnection({
    host,
    port,
    user: "root",
    password: rootPassword,
    // Local Docker MySQL 8.4 uses a self-signed TLS cert; encrypt transport for caching_sha2_password
    ssl: { rejectUnauthorized: false },
  });

  let testDbCreated = false;
  let grantApplied = false;

  try {
    await rootConn.query(`DROP DATABASE IF EXISTS \`${testDbName}\``);
    await rootConn.query(`CREATE DATABASE \`${testDbName}\``);
    testDbCreated = true;

    await rootConn.query(
      `GRANT ALL PRIVILEGES ON \`${testDbName}\`.* TO ${quotedAppUser}@'%'`,
    );
    await rootConn.query("FLUSH PRIVILEGES");
    grantApplied = true;

    const testEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      MYSQL_DATABASE: testDbName,
    };

    const migrateExitCode = await runSubprocess(
      "npx",
      ["tsx", "src/db/migrate.ts"],
      testEnv,
    );
    if (migrateExitCode !== 0) {
      process.exitCode = migrateExitCode;
      return;
    }

    const extraArgs = process.argv.slice(2);
    const testTargets = extraArgs.length > 0 ? extraArgs : ["tests/*.test.ts"];
    const testExitCode = await runSubprocess(
      "npx",
      ["tsx", "--test", "--test-concurrency=1", ...testTargets],
      testEnv,
    );
    process.exitCode = testExitCode;
  } finally {
    if (grantApplied) {
      try {
        await rootConn.query(
          `REVOKE ALL PRIVILEGES ON \`${testDbName}\`.* FROM ${quotedAppUser}@'%'`,
        );
        await rootConn.query("FLUSH PRIVILEGES");
      } catch (revokeError: unknown) {
        console.error(
          `Failed to revoke privileges on "${testDbName}":`,
          revokeError,
        );
      }
    }
    if (testDbCreated) {
      try {
        await rootConn.query(`DROP DATABASE IF EXISTS \`${testDbName}\``);
      } catch (cleanupError: unknown) {
        console.error(
          `Failed to drop test database "${testDbName}":`,
          cleanupError,
        );
      }
    }
    await rootConn.end();
  }
}

main().catch((error: unknown) => {
  console.error("Test runner failed:", error);
  process.exitCode = 1;
});
