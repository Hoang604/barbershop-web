import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const HASH_PREFIX = "scrypt";
const SALT_BYTES = 16;
const KEY_LENGTH = 64;

function deriveKey(password: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, saltHex, KEY_LENGTH, (error, derivedKey) => {
      if (error !== null) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const saltHex = randomBytes(SALT_BYTES).toString("hex");
  const derivedKey = await deriveKey(plainPassword, saltHex);
  return `${HASH_PREFIX}$${saltHex}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(
  plainPassword: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3) {
    return false;
  }
  const [prefix, saltHex, expectedHex] = parts;
  if (
    prefix !== HASH_PREFIX ||
    saltHex === undefined ||
    expectedHex === undefined ||
    saltHex.length === 0 ||
    expectedHex.length !== KEY_LENGTH * 2
  ) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedHex, "hex");
  const actualBuffer = await deriveKey(plainPassword, saltHex);
  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }
  return timingSafeEqual(expectedBuffer, actualBuffer);
}
