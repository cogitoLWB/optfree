import type { EncryptedVault, VaultData } from "./types.js";

export const KDF_ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptVault(
  vault: VaultData,
  password: string,
  iterations = KDF_ITERATIONS,
): Promise<EncryptedVault> {
  if (password.length < 12) throw new Error("主密码至少需要 12 个字符");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const plaintext = encoder.encode(JSON.stringify(vault));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode("optfree-v1") },
    key,
    plaintext,
  );
  return {
    format: "optfree-v1",
    kdf: { name: "PBKDF2-SHA256", iterations, salt: bytesToBase64(salt) },
    cipher: {
      name: "AES-256-GCM",
      iv: bytesToBase64(iv),
      data: bytesToBase64(new Uint8Array(encrypted)),
    },
  };
}

export async function decryptVault(payload: EncryptedVault, password: string): Promise<VaultData> {
  if (
    payload.format !== "optfree-v1" ||
    payload.kdf?.name !== "PBKDF2-SHA256" ||
    payload.cipher?.name !== "AES-256-GCM" ||
    payload.kdf.iterations < 210_000 ||
    payload.kdf.iterations > 2_000_000
  ) {
    throw new Error("不支持或不安全的备份格式");
  }
  try {
    const key = await deriveKey(
      password,
      base64ToBytes(payload.kdf.salt),
      payload.kdf.iterations,
    );
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToBytes(payload.cipher.iv),
        additionalData: encoder.encode("optfree-v1"),
      },
      key,
      base64ToBytes(payload.cipher.data),
    );
    const parsed = JSON.parse(decoder.decode(plaintext)) as VaultData;
    if (parsed.schema !== 1 || !Array.isArray(parsed.accounts)) throw new Error();
    return parsed;
  } catch {
    throw new Error("主密码错误，或数据已损坏");
  }
}

export function randomCredential(bytes = 24): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
