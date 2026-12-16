import type { Server } from "node:http";
import { createApp, type AppOptions } from "../../src/app.js";
import { config } from "../../src/config.js";
import { pool } from "../../src/db/pool.js";

export type TestResponse = {
  status: number;
  headers: Headers;
  body: unknown;
  setCookies: string[];
};

export type TestServerHandle = {
  baseUrl: string;
  request(
    path: string,
    init?: RequestInit & { cookie?: string },
  ): Promise<TestResponse>;
  close(): Promise<void>;
};

export async function resetDatabase(): Promise<void> {
  if (!config.mysql.database.endsWith("_test")) {
    throw new Error(
      `Refusing to wipe non-test database "${config.mysql.database}"`,
    );
  }
  const conn = await pool.getConnection();
  try {
    await conn.execute("DELETE FROM bookings");
    await conn.execute("DELETE FROM barber_time_offs");
    await conn.execute("DELETE FROM barber_weekly_schedules");
    await conn.execute("DELETE FROM sessions");
    await conn.execute("DELETE FROM shop_holidays");
    await conn.execute("DELETE FROM services");
    await conn.execute("DELETE FROM users");
    await conn.execute("DELETE FROM shop_config");
  } finally {
    conn.release();
  }
}

export function extractCookiePair(setCookies: readonly string[]): string {
  const first = setCookies[0];
  if (first === undefined) {
    throw new Error("Expected Set-Cookie header in response");
  }
  const pair = first.split(";")[0];
  if (pair === undefined || pair.trim() === "") {
    throw new Error(`Malformed Set-Cookie header: ${first}`);
  }
  return pair.trim();
}

export async function startTestServer(
  options?: AppOptions,
): Promise<TestServerHandle> {
  process.env["NODE_ENV"] = "test";
  const app = createApp(options);

  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, "127.0.0.1", () => resolve(started));
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Could not resolve ephemeral test server port");
  }
  const { port } = address;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    async request(path, init) {
      const headers = new Headers(init?.headers);
      if (init?.cookie !== undefined) {
        headers.set("Cookie", init.cookie);
      }
      const response = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers,
      });
      const text = await response.text();
      let body: unknown = null;
      if (text.length > 0) {
        try {
          body = JSON.parse(text);
        } catch {
          body = text;
        }
      }
      return {
        status: response.status,
        headers: response.headers,
        body,
        setCookies: response.headers.getSetCookie(),
      };
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => {
          if (error !== undefined) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
}
