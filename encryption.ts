import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey(): Buffer {
  const secret = process.env.LLM_KEY_ENCRYPTION_SECRET;
  if (!secret) throw new Error("LLM_KEY_ENCRYPTION_SECRET is not configured on the server.");
  const key = Buffer.from(secret, "base64");
  if (key.length !== 32) {
    throw new Error("LLM_KEY_ENCRYPTION_SECRET must be a base64-encoded 32-byte key. Generate one with the command in README.md.");
  }
  return key;
}

export function encryptApiKey(plainText: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return {
    encrypted_key: encrypted.toString("base64"),
    key_iv: iv.toString("base64"),
    key_tag: cipher.getAuthTag().toString("base64")
  };
}

export function decryptApiKey(input: { encrypted_key: string; key_iv: string; key_tag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(input.key_iv, "base64"));
  decipher.setAuthTag(Buffer.from(input.key_tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.encrypted_key, "base64")),
    decipher.final()
  ]).toString("utf8");
}
