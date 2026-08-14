import type { EncryptedVault, SyncEnvelope } from "@optfree/shared";

export interface CurrentUser {
  id: number;
  username: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `请求失败 (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  me: () => request<CurrentUser>("/api/auth/me"),
  register: (username: string, password: string) =>
    request<CurrentUser>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  login: (username: string, password: string) =>
    request<CurrentUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST", body: "{}" }),
  getVault: () => request<SyncEnvelope>("/api/vault"),
  putVault: (expectedVersion: number, vault: EncryptedVault) =>
    request<{ version: number; updatedAt: string }>("/api/vault", {
      method: "PUT",
      body: JSON.stringify({ expectedVersion, vault }),
    }),
};
