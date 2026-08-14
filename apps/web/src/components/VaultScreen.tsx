import { Check, Clipboard, Cloud, Download, KeyRound, Lock, LogOut, Plus, RefreshCw, Search, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { generateToken, secondsRemaining, type EncryptedVault, type OtpAccount, type VaultData } from "@optfree/shared";
import { AddAccountDialog } from "./AddAccountDialog";

interface Props {
  username: string;
  vault: VaultData;
  encrypted: EncryptedVault;
  syncState: string;
  onChange: (vault: VaultData) => Promise<void>;
  onImport: (encrypted: EncryptedVault) => Promise<void>;
  onLock: () => void;
  onLogout: () => void;
  onRefresh: () => Promise<void>;
}

export function VaultScreen(props: Props) {
  const [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [copied, setCopied] = useState("");
  const [menu, setMenu] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const accounts = props.vault.accounts.filter((account) =>
    `${account.issuer} ${account.label}`.toLowerCase().includes(query.toLowerCase()),
  );
  const updateAccounts = (next: OtpAccount[]) => props.onChange({ ...props.vault, accounts: next, updatedAt: new Date().toISOString() });
  const copy = async (account: OtpAccount) => {
    await navigator.clipboard.writeText(generateToken(account, now));
    setCopied(account.id);
    window.setTimeout(() => setCopied(""), 1200);
  };
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(props.encrypted, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `optfree-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    setMenu(false);
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try { await props.onImport(JSON.parse(await file.text()) as EncryptedVault); }
    finally { if (importRef.current) importRef.current.value = ""; setMenu(false); }
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><div className="mini-mark"><ShieldCheck /></div><strong>OptFree</strong></div>
        <nav>
          <button className="nav-item active"><KeyRound />验证码 <span>{props.vault.accounts.length}</span></button>
          <button className="nav-item" onClick={() => setMenu((value) => !value)}><Download />备份</button>
          {menu && <div className="backup-menu"><button onClick={exportBackup}><Download />导出加密备份</button><button onClick={() => importRef.current?.click()}><Upload />导入加密备份</button></div>}
          <input ref={importRef} hidden type="file" accept="application/json,.json" onChange={(e) => void importBackup(e.target.files?.[0])} />
        </nav>
        <div className="sidebar-footer">
          <div className="user-line"><span>{props.username.slice(0, 2).toUpperCase()}</span><div><strong>{props.username}</strong><small><Cloud size={12} />{props.syncState}</small></div></div>
          <div className="footer-actions"><button className="icon-button" title="锁定保险库" onClick={props.onLock}><Lock /></button><button className="icon-button" title="退出账户" onClick={props.onLogout}><LogOut /></button></div>
        </div>
      </aside>
      <main className="vault-main">
        <header className="topbar">
          <div><h1>验证码</h1><p>{props.vault.accounts.length} 个账户</p></div>
          <div className="top-actions"><button className="icon-button" title="从云端刷新" onClick={() => void props.onRefresh()}><RefreshCw /></button><button className="primary" onClick={() => setShowAdd(true)}><Plus />添加账户</button></div>
        </header>
        <div className="search"><Search /><input aria-label="搜索账户" placeholder="搜索账户" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        {accounts.length ? <section className="account-grid">
          {accounts.map((account) => {
            const remaining = secondsRemaining(account.period, now);
            const token = generateToken(account, now);
            return <article className="account-card" key={account.id}>
              <div className="account-head"><span className="issuer-icon">{(account.issuer || account.label).slice(0, 1).toUpperCase()}</span><div><h2>{account.issuer || "未分类"}</h2><p>{account.label}</p></div><button className="icon-button danger" title="删除账户" onClick={() => confirm(`删除 ${account.label}？`) && void updateAccounts(props.vault.accounts.filter((item) => item.id !== account.id))}><Trash2 /></button></div>
              <button className="token-row" title="复制验证码" onClick={() => void copy(account)}><strong>{token.slice(0, token.length / 2)} {token.slice(token.length / 2)}</strong>{copied === account.id ? <Check /> : <Clipboard />}</button>
              <div className="timer"><span style={{ width: `${(remaining / account.period) * 100}%` }} /><small>{remaining} 秒</small></div>
            </article>;
          })}
        </section> : <section className="empty-state"><div><KeyRound /></div><h2>{query ? "未找到匹配账户" : "暂无验证码"}</h2><p>{query ? "尝试其他搜索词" : "添加第一个 TOTP 账户"}</p>{!query && <button className="primary" onClick={() => setShowAdd(true)}><Plus />添加账户</button>}</section>}
      </main>
      {showAdd && <AddAccountDialog onClose={() => setShowAdd(false)} onAdd={async (account) => updateAccounts([...props.vault.accounts, account])} />}
    </div>
  );
}
