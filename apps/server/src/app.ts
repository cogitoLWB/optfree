import { resolve } from "node:path";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { z } from "zod";
import { createSessionToken, hashPassword, hashToken, verifyPassword } from "./auth.js";
import { Store } from "./db.js";
import { rateLimit, requestOriginGuard } from "./rate-limit.js";

const SESSION_COOKIE = "optfree_session";
const SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const credentialsSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_.-]{2,31}$/),
  password: z.string().min(12).max(128),
});
const encryptedVaultSchema = z.object({
  format: z.literal("optfree-v1"),
  kdf: z.object({
    name: z.literal("PBKDF2-SHA256"),
    iterations: z.number().int().min(210_000).max(2_000_000),
    salt: z.string().max(128),
  }),
  cipher: z.object({
    name: z.literal("AES-256-GCM"),
    iv: z.string().max(128),
    data: z.string().max(2_000_000),
  }),
});
const syncSchema = z.object({ expectedVersion: z.number().int().min(0), vault: encryptedVaultSchema });

declare global {
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

export function createApp(store = new Store()) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      strictTransportSecurity: { maxAge: 31_536_000, includeSubDomains: false },
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use(express.json({ limit: "2mb", type: "application/json" }));
  app.use(cookieParser());
  app.use(requestOriginGuard());

  const setSession = (response: Response, userId: number) => {
    const token = createSessionToken();
    const expires = new Date(Date.now() + SESSION_AGE_MS);
    store.createSession(hashToken(token), userId, expires.toISOString());
    response.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      expires,
    });
  };

  const requireAuth = (request: Request, response: Response, next: NextFunction) => {
    const token = request.cookies[SESSION_COOKIE] as string | undefined;
    const userId = token ? store.sessionUser(hashToken(token)) : undefined;
    if (!userId) {
      response.status(401).json({ error: "请先登录" });
      return;
    }
    request.userId = userId;
    next();
  };

  const authLimit = rateLimit(8, 15 * 60 * 1000);
  app.post("/api/auth/register", authLimit, async (request, response) => {
    const parsed = credentialsSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "用户名格式无效，且密码至少需要 12 个字符" });
      return;
    }
    try {
      const userId = store.createUser(parsed.data.username, await hashPassword(parsed.data.password));
      setSession(response, userId);
      response.status(201).json({ username: parsed.data.username });
    } catch (error) {
      if (String(error).includes("UNIQUE")) {
        response.status(409).json({ error: "用户名已存在" });
        return;
      }
      throw error;
    }
  });

  app.post("/api/auth/login", authLimit, async (request, response) => {
    const parsed = credentialsSchema.safeParse(request.body);
    const user = parsed.success ? store.findUser(parsed.data.username) : undefined;
    const valid = user && parsed.success ? await verifyPassword(parsed.data.password, user.password_hash) : false;
    if (!user || !valid) {
      response.status(401).json({ error: "用户名或密码错误" });
      return;
    }
    setSession(response, user.id);
    response.json({ username: user.username });
  });

  app.post("/api/auth/logout", requireAuth, (request, response) => {
    const token = request.cookies[SESSION_COOKIE] as string;
    store.deleteSession(hashToken(token));
    response.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
    response.status(204).end();
  });

  app.get("/api/auth/me", requireAuth, (request, response) => {
    response.json(store.findUserById(request.userId!));
  });

  app.get("/api/vault", requireAuth, (request, response) => {
    const row = store.getVault(request.userId!);
    if (!row) {
      response.status(404).json({ error: "保险库尚未创建" });
      return;
    }
    response.json({ version: row.version, vault: JSON.parse(row.payload), updatedAt: row.updated_at });
  });

  app.put("/api/vault", requireAuth, rateLimit(120, 60 * 1000), (request, response) => {
    const parsed = syncSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "加密保险库格式无效" });
      return;
    }
    const row = store.putVault(
      request.userId!,
      parsed.data.expectedVersion,
      JSON.stringify(parsed.data.vault),
    );
    if (!row) {
      response.status(409).json({ error: "云端已有更新，请重新载入" });
      return;
    }
    response.json({ version: row.version, updatedAt: row.updated_at });
  });

  app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

  app.get("/optfree-local-ca.crt", (_request, response) => {
    response.download(resolve(process.env.CERT_DIR || "certs", "optfree-local-ca.crt"));
  });

  const webRoot = resolve(process.env.WEB_ROOT || "apps/web/dist");
  app.use(express.static(webRoot, { index: false, maxAge: "1h" }));
  app.get("/{*path}", (_request, response) => response.sendFile(resolve(webRoot, "index.html")));

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    console.error(error);
    response.status(500).json({ error: "服务器内部错误" });
  });
  store.cleanSessions();
  return app;
}
