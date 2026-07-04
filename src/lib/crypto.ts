import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ALGO = "aes-256-gcm";

let cachedKey: Buffer | null = null;

/**
 * Lazily resolves the 32-byte encryption key from ENCRYPTION_KEY (64-char hex).
 * Throwing here (rather than at import time) keeps the server bootable when no
 * integrations are configured; the error only surfaces if an encrypt/decrypt is
 * actually attempted without a key.
 */
function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "ENCRYPTION_KEY is not set. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }
  const key = Buffer.from(raw, "hex");
  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be 64 hex characters (32 bytes).");
  }
  cachedKey = key;
  return key;
}

/** Whether encryption is configured. Callers can gate optional features on this. */
export function isEncryptionConfigured(): boolean {
  const raw = process.env.ENCRYPTION_KEY;
  return typeof raw === "string" && Buffer.from(raw, "hex").length === 32;
}

/** Encrypts UTF-8 plaintext to `iv:tag:ciphertext` (all hex). */
export function encrypt(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

/** Reverses {@link encrypt}. Throws if the payload was tampered with. */
export function decrypt(ciphertext: string): string {
  const [ivHex, tagHex, encHex] = ciphertext.split(":");
  if (!ivHex || !tagHex || !encHex) {
    throw new Error("Malformed ciphertext");
  }
  const decipher = createDecipheriv(ALGO, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return (
    decipher.update(Buffer.from(encHex, "hex")).toString("utf8") +
    decipher.final("utf8")
  );
}

/** Encrypts only when a value is present; passes through null/undefined. */
export function encryptNullable(value: string | null | undefined): string | null {
  return value == null ? null : encrypt(value);
}

/** Decrypts only when a value is present; passes through null/undefined. */
export function decryptNullable(value: string | null | undefined): string | null {
  return value == null ? null : decrypt(value);
}
