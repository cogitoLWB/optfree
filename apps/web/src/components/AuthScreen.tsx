import { KeyRound, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, type CurrentUser } from "../api";

export function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: CurrentUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (mode === "register" && password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    try {
      const user = mode === "login" ? await api.login(username, password) : await api.register(username, password);
      onAuthenticated(user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "认证失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-brand" aria-label="OptFree">
        <div className="brand-mark"><ShieldCheck /></div>
        <h1>OptFree</h1>
        <p>端到端加密身份验证器</p>
        <div className="security-facts">
          <span>零知识云同步</span>
          <span>AES-256-GCM</span>
          <span>本地 HTTPS</span>
        </div>
      </section>
      <section className="auth-panel">
        <div className="segmented" aria-label="认证方式">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>登录</button>
          <button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>注册</button>
        </div>
        <form onSubmit={submit}>
          <div className="form-heading">
            <KeyRound size={21} />
            <h2>{mode === "login" ? "账户登录" : "创建账户"}</h2>
          </div>
          <label>用户名<input autoComplete="username" minLength={3} maxLength={32} required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
          <label>账户密码<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {mode === "register" && <label>确认密码<input type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary wide" disabled={busy}>{busy ? "处理中..." : mode === "login" ? "登录" : "创建账户"}</button>
        </form>
      </section>
    </main>
  );
}
