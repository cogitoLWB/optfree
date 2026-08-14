import * as OTPAuth from "otpauth";
import type { OtpAccount } from "./types.js";

export interface SetupKeyOptions {
  issuer?: string;
  label?: string;
  algorithm?: OtpAccount["algorithm"];
  digits?: OtpAccount["digits"];
  period?: number;
}

function accountFromTotp(parsed: OTPAuth.TOTP): OtpAccount {
  return {
    id: crypto.randomUUID(),
    issuer: parsed.issuer || "",
    label: parsed.label || "未命名账户",
    secret: parsed.secret.base32,
    algorithm: parsed.algorithm as OtpAccount["algorithm"],
    digits: parsed.digits === 8 ? 8 : 6,
    period: parsed.period,
    createdAt: new Date().toISOString(),
  };
}

export function parseOtpUri(uri: string): OtpAccount {
  const parsed = OTPAuth.URI.parse(uri.trim());
  if (!(parsed instanceof OTPAuth.TOTP)) throw new Error("目前仅支持 TOTP 二维码或链接");
  return accountFromTotp(parsed);
}

export function parseSetupKey(setupKey: string, options: SetupKeyOptions = {}): OtpAccount {
  const secret = setupKey.replaceAll(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z2-7]+$/.test(secret) || secret.length < 8) {
    throw new Error("Setup Key 必须是至少 8 位的 Base32 密钥（A-Z、2-7）");
  }
  try {
    const totp = new OTPAuth.TOTP({
      issuer: options.issuer?.trim() || "",
      label: options.label?.trim() || "未命名账户",
      algorithm: options.algorithm || "SHA1",
      digits: options.digits || 6,
      period: options.period || 30,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
    return accountFromTotp(totp);
  } catch {
    throw new Error("Setup Key 无效，请检查密钥是否完整");
  }
}

export function generateToken(account: OtpAccount, now = Date.now()): string {
  return new OTPAuth.TOTP({
    issuer: account.issuer,
    label: account.label,
    algorithm: account.algorithm,
    digits: account.digits,
    period: account.period,
    secret: OTPAuth.Secret.fromBase32(account.secret.replaceAll(" ", "").toUpperCase()),
  }).generate({ timestamp: now });
}

export function secondsRemaining(period: number, now = Date.now()): number {
  return period - (Math.floor(now / 1000) % period);
}
