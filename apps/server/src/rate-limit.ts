import type { Request, RequestHandler } from "express";

interface Entry {
  count: number;
  resetAt: number;
}

export function rateLimit(max: number, windowMs: number): RequestHandler {
  const entries = new Map<string, Entry>();
  return (request, response, next) => {
    const key = request.ip || request.socket.remoteAddress || "unknown";
    const now = Date.now();
    const current = entries.get(key);
    const entry = !current || current.resetAt <= now ? { count: 0, resetAt: now + windowMs } : current;
    entry.count += 1;
    entries.set(key, entry);
    if (entry.count > max) {
      response.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      response.status(429).json({ error: "尝试次数过多，请稍后再试" });
      return;
    }
    next();
  };
}

export function requestOriginGuard(): RequestHandler {
  return (request: Request, response, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
    const origin = request.get("origin");
    let valid = false;
    try {
      const parsed = new URL(origin || "");
      valid = parsed.protocol === "https:" && parsed.host === request.get("host");
    } catch {
      valid = false;
    }
    if (!valid) {
      response.status(403).json({ error: "请求来源无效" });
      return;
    }
    next();
  };
}
