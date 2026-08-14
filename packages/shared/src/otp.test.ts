import { describe, expect, it } from "vitest";
import { generateToken, parseOtpUri, parseSetupKey } from "./otp.js";

describe("TOTP", () => {
  it("matches the RFC 6238 SHA1 vector", () => {
    const account = parseOtpUri(
      "otpauth://totp/Test:test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&algorithm=SHA1&digits=8&period=30",
    );
    expect(generateToken(account, 59_000)).toBe("94287082");
  });

  it("accepts a manually entered Setup Key", () => {
    const account = parseSetupKey("GEZD GN BVGY 3TQOJQ GEZD GN BVGY 3TQOJQ", {
      issuer: "Example",
      label: "alice@example.com",
      digits: 8,
    });
    expect(account.issuer).toBe("Example");
    expect(generateToken(account, 59_000)).toBe("94287082");
  });

  it("rejects malformed Setup Keys", () => {
    expect(() => parseSetupKey("not-a-secret-0")).toThrow("Setup Key");
  });
});
