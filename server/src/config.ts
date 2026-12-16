import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const envPath = fileURLToPath(new URL("../../.env", import.meta.url));
dotenv.config({ path: envPath });

export type Config = {
  clientOrigin: string;
  port: number;
  isProduction: boolean;
  sessionTtlHours: number;
  mysql: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function parsePort(name: string, raw: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${name} must be an integer from 1 to 65535`);
  }
  return parsed;
}

function parseSessionTtlHours(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") {
    return 168;
  }
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 24 * 90) {
    throw new Error("SESSION_TTL_HOURS must be an integer between 1 and 2160");
  }
  return parsed;
}

export const config: Config = {
  clientOrigin: requireEnv("CLIENT_ORIGIN"),
  port: parsePort("PORT", requireEnv("PORT")),
  isProduction: process.env["NODE_ENV"] === "production",
  sessionTtlHours: parseSessionTtlHours(process.env["SESSION_TTL_HOURS"]),
  mysql: {
    host: requireEnv("MYSQL_HOST"),
    port: parsePort("MYSQL_PORT", requireEnv("MYSQL_PORT")),
    database: requireEnv("MYSQL_DATABASE"),
    user: requireEnv("MYSQL_USER"),
    password: requireEnv("MYSQL_PASSWORD"),
  },
};
