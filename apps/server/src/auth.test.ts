import { describe, expect, it } from "vitest";
import { createSessionToken, hashPassword, hashToken, verifyPassword } from "./auth.js";

describe("authentication primitives", () => {
  it("hashes and verifies account passwords", async () => {
    const hash = await hashPassword("a secure account password");
    expect(hash).not.toContain("a secure account password");
    await expect(verifyPassword("a secure account password", hash)).resolves.toBe(true);
    await expect(verifyPassword("a different password", hash)).resolves.toBe(false);
  });

  it("stores only session token hashes", () => {
    const token = createSessionToken();
    expect(token).toHaveLength(43);
    expect(hashToken(token)).not.toContain(token);
  });
});
