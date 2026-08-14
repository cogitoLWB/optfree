import { LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";

interface Props {
  isNew: boolean;
  error: string;
  onUnlock: (password: string) => Promise<void>;
  onLogout: () => void;
}

export function UnlockScreen({ isNew, error, onUnlock, onLogout }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isNew && password !== confirm) return setLocalError("两次输入的主密码不一致");
    setBusy(true);
    setLocalError("");
    try { await onUnlock(password); } finally { setBusy(false); }
  };
  return (
    <main className="unlock-shell">
      <button className="text-button logout-corner" onClick={onLogout}>退出账户</button>
      <form className="unlock-panel" onSubmit={submit}>
        <div className="lock-emblem"><LockKeyhole /></div>
        <h1>{isNew ? "创建加密保险库" : "解锁保险库"}</h1>
        <p>{isNew ? "设置独立于账户密码的主密码" : "输入保险库主密码"}</p>
        <label>主密码<input autoFocus type="password" minLength={12} maxLength={128} autoComplete="off" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {isNew && <label>确认主密码<input type="password" minLength={12} maxLength={128} autoComplete="off" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>}
        {(localError || error) && <p className="form-error" role="alert">{localError || error}</p>}
        <button className="primary wide" disabled={busy}>{busy ? "正在解锁..." : isNew ? "创建保险库" : "解锁"}</button>
      </form>
    </main>
  );
}
