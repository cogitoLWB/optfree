import { useEffect, useRef, useState } from "react";
import { decryptVault, encryptVault, type EncryptedVault, type VaultData } from "@optfree/shared";
import { api, type CurrentUser } from "./api";
import { AuthScreen } from "./components/AuthScreen";
import { UnlockScreen } from "./components/UnlockScreen";
import { VaultScreen } from "./components/VaultScreen";

type Phase = "loading" | "auth" | "unlock" | "vault";

export default function App() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [user, setUser] = useState<CurrentUser>();
  const [vault, setVault] = useState<VaultData>();
  const [encrypted, setEncrypted] = useState<EncryptedVault>();
  const [version, setVersion] = useState(0);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState("");
  const [syncState, setSyncState] = useState("已同步");
  const masterPassword = useRef("");

  const loadEnvelope = async () => {
    try {
      const envelope = await api.getVault();
      setEncrypted(envelope.vault);
      setVersion(envelope.version);
      setIsNew(false);
      return envelope.vault;
    } catch (reason) {
      if (reason instanceof Error && reason.message === "保险库尚未创建") {
        setEncrypted(undefined);
        setVersion(0);
        setIsNew(true);
        return undefined;
      }
      throw reason;
    }
  };

  useEffect(() => {
    void api.me().then(async (current) => {
      setUser(current);
      await loadEnvelope();
      setPhase("unlock");
    }).catch(() => setPhase("auth"));
  }, []);

  const authenticated = async (current: CurrentUser) => {
    setUser(current);
    setError("");
    await loadEnvelope();
    setPhase("unlock");
  };

  const unlock = async (password: string) => {
    setError("");
    try {
      if (encrypted) {
        setVault(await decryptVault(encrypted, password));
      } else {
        const initial: VaultData = { schema: 1, accounts: [], updatedAt: new Date().toISOString() };
        const payload = await encryptVault(initial, password);
        const result = await api.putVault(0, payload);
        setVault(initial);
        setEncrypted(payload);
        setVersion(result.version);
      }
      masterPassword.current = password;
      setPhase("vault");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法解锁保险库");
    }
  };

  const saveVault = async (next: VaultData) => {
    setSyncState("正在同步");
    const payload = await encryptVault(next, masterPassword.current);
    try {
      const result = await api.putVault(version, payload);
      setVault(next);
      setEncrypted(payload);
      setVersion(result.version);
      setSyncState("已同步");
    } catch (reason) {
      setSyncState("同步冲突");
      throw reason;
    }
  };

  const importBackup = async (payload: EncryptedVault) => {
    const imported = await decryptVault(payload, masterPassword.current);
    await saveVault({ ...imported, updatedAt: new Date().toISOString() });
  };

  const refresh = async () => {
    setSyncState("正在同步");
    try {
      const payload = await loadEnvelope();
      if (!payload) throw new Error("云端保险库不存在");
      setVault(await decryptVault(payload, masterPassword.current));
      setSyncState("已同步");
    } catch (reason) {
      setSyncState(reason instanceof Error ? reason.message : "同步失败");
    }
  };

  const lock = () => {
    masterPassword.current = "";
    setVault(undefined);
    setPhase("unlock");
  };
  const logout = async () => {
    try { await api.logout(); } catch { /* The local session is cleared regardless. */ }
    masterPassword.current = "";
    setUser(undefined);
    setVault(undefined);
    setEncrypted(undefined);
    setPhase("auth");
  };

  if (phase === "loading") return <main className="loading-screen"><div className="loader" /><span>OptFree</span></main>;
  if (phase === "auth") return <AuthScreen onAuthenticated={(current) => void authenticated(current)} />;
  if (phase === "unlock") return <UnlockScreen isNew={isNew} error={error} onUnlock={unlock} onLogout={() => void logout()} />;
  if (!user || !vault || !encrypted) return null;
  return <VaultScreen username={user.username} vault={vault} encrypted={encrypted} syncState={syncState} onChange={saveVault} onImport={importBackup} onLock={lock} onLogout={() => void logout()} onRefresh={refresh} />;
}
