import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface UserRow {
  id: number;
  username: string;
  password_hash: string;
}

export interface VaultRow {
  version: number;
  payload: string;
  updated_at: string;
}

export class Store {
  private readonly db: DatabaseSync;

  constructor(path = resolve(process.env.DATA_DIR || "data", "optfree.db")) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS vaults (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        version INTEGER NOT NULL,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    `);
  }

  createUser(username: string, passwordHash: string): number {
    const result = this.db
      .prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)")
      .run(username, passwordHash, new Date().toISOString());
    return Number(result.lastInsertRowid);
  }

  findUser(username: string): UserRow | undefined {
    return this.db
      .prepare("SELECT id, username, password_hash FROM users WHERE username = ?")
      .get(username) as UserRow | undefined;
  }

  findUserById(id: number): Pick<UserRow, "id" | "username"> | undefined {
    return this.db.prepare("SELECT id, username FROM users WHERE id = ?").get(id) as
      | Pick<UserRow, "id" | "username">
      | undefined;
  }

  createSession(tokenHash: string, userId: number, expiresAt: string): void {
    this.db
      .prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash, userId, expiresAt, new Date().toISOString());
  }

  sessionUser(tokenHash: string): number | undefined {
    const row = this.db
      .prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?")
      .get(tokenHash, new Date().toISOString()) as { user_id: number } | undefined;
    return row?.user_id;
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  cleanSessions(): void {
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
  }

  getVault(userId: number): VaultRow | undefined {
    return this.db
      .prepare("SELECT version, payload, updated_at FROM vaults WHERE user_id = ?")
      .get(userId) as VaultRow | undefined;
  }

  putVault(userId: number, expectedVersion: number, payload: string): VaultRow | undefined {
    const updatedAt = new Date().toISOString();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.getVault(userId);
      if ((current?.version ?? 0) !== expectedVersion) {
        this.db.exec("ROLLBACK");
        return undefined;
      }
      const version = expectedVersion + 1;
      this.db
        .prepare(`
          INSERT INTO vaults (user_id, version, payload, updated_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET version = excluded.version,
            payload = excluded.payload, updated_at = excluded.updated_at
        `)
        .run(userId, version, payload, updatedAt);
      this.db.exec("COMMIT");
      return { version, payload, updated_at: updatedAt };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}
