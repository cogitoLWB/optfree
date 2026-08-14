import type { BrowserMultiFormatReader, IScannerControls } from "@zxing/browser";
import { Camera, ImageUp, KeyRound, Link, LoaderCircle, Plus, ScanLine, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseOtpUri, parseSetupKey, type OtpAccount, type OtpAlgorithm } from "@optfree/shared";

type EntryMode = "scan" | "setup" | "uri";

interface Props {
  onAdd: (account: OtpAccount) => Promise<void>;
  onClose: () => void;
}

export function AddAccountDialog({ onAdd, onClose }: Props) {
  const [mode, setMode] = useState<EntryMode>("scan");
  const [setupKey, setSetupKey] = useState("");
  const [issuer, setIssuer] = useState("");
  const [label, setLabel] = useState("");
  const [algorithm, setAlgorithm] = useState<OtpAlgorithm>("SHA1");
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period, setPeriod] = useState(30);
  const [uri, setUri] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const controlsRef = useRef<IScannerControls | undefined>(undefined);
  const readerRef = useRef<BrowserMultiFormatReader | undefined>(undefined);

  const getReader = async () => {
    if (!readerRef.current) {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      readerRef.current = new BrowserMultiFormatReader();
    }
    return readerRef.current;
  };

  const stopScanning = () => {
    controlsRef.current?.stop();
    controlsRef.current = undefined;
    const stream = videoRef.current?.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  };

  useEffect(() => () => stopScanning(), []);

  const addParsed = async (account: OtpAccount) => {
    stopScanning();
    setError("");
    setBusy(true);
    try {
      await onAdd(account);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法添加账户");
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    if (!videoRef.current || scanning) return;
    setError("");
    setScanning(true);
    try {
      const reader = await getReader();
      controlsRef.current = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        videoRef.current,
        (result, scanError) => {
          if (result) {
            void addScannedText(result.getText());
          } else if (scanError && scanError.name !== "NotFoundException") {
            setError("无法读取二维码，请保持二维码完整并对准取景框");
          }
        },
      );
    } catch {
      stopScanning();
      setError("无法打开摄像头，请检查浏览器权限；也可以选择二维码图片");
    }
  };

  const addScannedText = async (value: string) => {
    try {
      const account = value.trim().toLowerCase().startsWith("otpauth://")
        ? parseOtpUri(value)
        : parseSetupKey(value);
      await addParsed(account);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "二维码不是有效的 TOTP 配置");
    }
  };

  const decodeImage = async (file?: File) => {
    if (!file || !imageRef.current) return;
    setError("");
    const objectUrl = URL.createObjectURL(file);
    try {
      const reader = await getReader();
      imageRef.current.src = objectUrl;
      await new Promise<void>((resolve, reject) => {
        imageRef.current!.onload = () => resolve();
        imageRef.current!.onerror = () => reject(new Error("无法读取图片"));
      });
      const result = await reader.decodeFromImageElement(imageRef.current);
      await addScannedText(result.getText());
    } catch {
      setError("图片中没有找到有效的二维码");
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submitSetup = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await addParsed(parseSetupKey(setupKey, { issuer, label, algorithm, digits, period }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Setup Key 无效");
    }
  };

  const submitUri = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await addParsed(parseOtpUri(uri));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "OTPAuth 链接无效");
    }
  };

  const changeMode = (next: EntryMode) => {
    stopScanning();
    setError("");
    setMode(next);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal add-account-modal" role="dialog" aria-modal="true" aria-labelledby="add-title">
        <header>
          <div><Plus size={20} /><h2 id="add-title">添加验证账户</h2></div>
          <button className="icon-button" title="关闭" aria-label="关闭" onClick={onClose}><X /></button>
        </header>
        <div className="entry-tabs" role="tablist" aria-label="添加方式">
          <button className={mode === "scan" ? "active" : ""} onClick={() => changeMode("scan")}><ScanLine />扫码</button>
          <button className={mode === "setup" ? "active" : ""} onClick={() => changeMode("setup")}><KeyRound />Setup Key</button>
          <button className={mode === "uri" ? "active" : ""} onClick={() => changeMode("uri")}><Link />URI</button>
        </div>
        {mode === "scan" && <div className="scan-panel">
          <div className={`camera-frame ${scanning ? "active" : ""}`}>
            <video ref={videoRef} autoPlay muted playsInline />
            {!scanning && <div className="camera-placeholder"><ScanLine /><strong>扫描认证器二维码</strong><span>二维码只会在本地处理</span></div>}
            {scanning && <div className="scan-corners" aria-hidden="true" />}
          </div>
          <div className="scan-actions">
            {!scanning ? <button className="primary" onClick={() => void startCamera()}><Camera />打开摄像头</button> : <button className="secondary" onClick={stopScanning}>停止扫描</button>}
            <button className="secondary" onClick={() => fileRef.current?.click()}><ImageUp />从图片扫码</button>
            <input ref={fileRef} hidden type="file" accept="image/*" onChange={(event) => void decodeImage(event.target.files?.[0])} />
            <img ref={imageRef} hidden alt="" />
          </div>
          <p className="scan-hint">支持 Google、Microsoft、GitHub、AWS 等服务生成的 TOTP 二维码</p>
        </div>}
        {mode === "setup" && <form className="entry-form" onSubmit={(event) => void submitSetup(event)}>
          <div className="setup-callout"><KeyRound /><div><strong>输入 Setup Key</strong><span>通常显示在“无法扫码？”或“手动设置”页面</span></div></div>
          <label>Setup Key<input autoFocus required autoComplete="off" spellCheck="false" placeholder="例如：JBSW Y3DP EHPK 3PXP" value={setupKey} onChange={(event) => setSetupKey(event.target.value)} /></label>
          <div className="two-fields"><label>服务名称<span className="optional">可选</span><input placeholder="例如：GitHub" value={issuer} onChange={(event) => setIssuer(event.target.value)} /></label><label>账户名称<span className="optional">可选</span><input placeholder="例如：alice@example.com" value={label} onChange={(event) => setLabel(event.target.value)} /></label></div>
          <details className="advanced-options">
            <summary>高级参数</summary>
            <div className="three-fields">
              <label>算法<select value={algorithm} onChange={(event) => setAlgorithm(event.target.value as OtpAlgorithm)}><option value="SHA1">SHA1</option><option value="SHA256">SHA256</option><option value="SHA512">SHA512</option></select></label>
              <label>位数<select value={digits} onChange={(event) => setDigits(Number(event.target.value) as 6 | 8)}><option value="6">6 位</option><option value="8">8 位</option></select></label>
              <label>周期<select value={period} onChange={(event) => setPeriod(Number(event.target.value))}><option value="30">30 秒</option><option value="60">60 秒</option></select></label>
            </div>
          </details>
          <button className="primary wide" disabled={busy}>{busy ? <><LoaderCircle className="spin-icon" />添加中...</> : <><Plus />添加账户</>}</button>
        </form>}
        {mode === "uri" && <form className="entry-form" onSubmit={(event) => void submitUri(event)}>
          <label>OTPAuth 链接<textarea autoFocus required rows={5} placeholder="otpauth://totp/..." value={uri} onChange={(event) => setUri(event.target.value)} /></label>
          <button className="primary wide" disabled={busy}>{busy ? "添加中..." : "添加账户"}</button>
        </form>}
        {error && <p className="form-error add-error" role="alert">{error}</p>}
        <div className="modal-footer"><button type="button" className="text-button" onClick={onClose}>取消</button></div>
      </section>
    </div>
  );
}
