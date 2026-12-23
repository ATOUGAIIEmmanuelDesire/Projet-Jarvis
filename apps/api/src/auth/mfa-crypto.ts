import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD_SECONDS = 30;
const CODE_DIGITS = 6;

function decodeBase32(value: string): Buffer {
  const normalized = value.toUpperCase().replace(/=+$/, "");
  let bits = 0;
  let buffer = 0;
  const bytes: number[] = [];
  for (const char of normalized) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Secret TOTP invalide");
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (bytes.length === 0) throw new Error("Secret TOTP invalide");
  return Buffer.from(bytes);
}

function encodeBase32(value: Buffer): string {
  let bits = 0;
  let buffer = 0;
  let output = "";
  for (const byte of value) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(buffer << (5 - bits)) & 31];
  return output;
}

export function newTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function totpCode(secret: string, at: Date): string {
  const counter = Math.floor(at.getTime() / 1000 / PERIOD_SECONDS);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, "0");
}

export function verifyTotp(secret: string, code: string, at: Date): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = Buffer.from(totpCode(secret, new Date(at.getTime() + offset * PERIOD_SECONDS * 1000)));
    const actual = Buffer.from(code);
    if (timingSafeEqual(expected, actual)) return true;
  }
  return false;
}

function encryptionKey(value: string | undefined): Buffer {
  if (!value || !/^[\da-f]{64}$/i.test(value)) {
    throw new Error("JARVIS_MFA_ENCRYPTION_KEY doit contenir exactement 64 caractères hexadécimaux");
  }
  return Buffer.from(value, "hex");
}

export function encryptTotpSecret(secret: string, key: string | undefined): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(key), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptTotpSecret(value: string, key: string | undefined): string {
  const [version, ivText, tagText, encryptedText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !encryptedText)
    throw new Error("Secret TOTP chiffré invalide");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(key), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, "base64url")), decipher.final()]).toString(
    "utf8",
  );
}

export function totpProvisioningUri(secret: string, account: string): string {
  const label = encodeURIComponent(`JARVIS:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=JARVIS&algorithm=SHA1&digits=${CODE_DIGITS}&period=${PERIOD_SECONDS}`;
}
