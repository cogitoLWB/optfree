import { describe, expect, it } from "vitest";
import { decryptVault, encryptVault } from "./crypto.js";
import type { VaultData } from "./types.js";

const vault: VaultData = {
  schema: 1,
  accounts: [],
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("vault encryption", () => {
  it("round trips encrypted data", async () => {
    const encrypted = await encryptVault(vault, "correct horse battery staple", 210_000);
    expect(encrypted.cipher.data).not.toContain("accounts");
    await expect(decryptVault(encrypted, "correct horse battery staple")).resolves.toEqual(vault);
  });

  it("rejects a wrong password", async () => {
    const encrypted = await encryptVault(vault, "correct horse battery staple", 210_000);
    await expect(decryptVault(encrypted, "incorrect password value")).rejects.toThrow("主密码错误");
  });
});
