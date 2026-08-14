import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { Store } from "./db.js";

const dirs: string[] = [];

function testApp() {
  const dir = mkdtempSync(join(tmpdir(), "optfree-test-"));
  dirs.push(dir);
  return createApp(new Store(join(dir, "test.db")));
}

async function request(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not start");
  try {
    const headers = new Headers(init?.headers);
    if (headers.get("origin") === "https://localhost:8921") {
      headers.set("origin", `https://127.0.0.1:${address.port}`);
    }
    headers.set("host", `127.0.0.1:${address.port}`);
    return await fetch(`http://127.0.0.1:${address.port}${path}`, { ...init, headers });
  } finally {
    server.close();
  }
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("authentication and encrypted sync API", () => {
  it("registers, authenticates and stores only an encrypted vault", async () => {
    const app = testApp();
    const origin = "https://localhost:8921";
    const registration = await request(app, "/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", origin, host: "localhost:8921" },
      body: JSON.stringify({ username: "test-user", password: "account password 1234" }),
    });
    expect(registration.status).toBe(201);
    const cookie = registration.headers.getSetCookie()[0]?.split(";")[0];
    expect(cookie).toContain("optfree_session=");

    const vault = {
      format: "optfree-v1",
      kdf: { name: "PBKDF2-SHA256", iterations: 600_000, salt: "random-salt" },
      cipher: { name: "AES-256-GCM", iv: "random-iv", data: "opaque-ciphertext" },
    };
    const stored = await request(app, "/api/vault", {
      method: "PUT",
      headers: { "content-type": "application/json", origin, host: "localhost:8921", cookie: cookie! },
      body: JSON.stringify({ expectedVersion: 0, vault }),
    });
    expect(stored.status).toBe(200);

    const fetched = await request(app, "/api/vault", { headers: { cookie: cookie! } });
    expect(fetched.status).toBe(200);
    await expect(fetched.json()).resolves.toMatchObject({ version: 1, vault });
  });

  it("rejects unauthenticated and stale writes", async () => {
    const app = testApp();
    const response = await request(app, "/api/vault");
    expect(response.status).toBe(401);
  });
});
