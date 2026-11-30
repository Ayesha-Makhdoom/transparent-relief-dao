import React, { useEffect, useRef, useState } from "react";
import { formatEth, shortAddr, shortHash, pct, sameAddr } from "../lib/format";
import { useUI } from "../ui/UIContext";
import { useWallet } from "../wallet/WalletContext";
import { CHAIN } from "../contract/config";

export function Icon({ name, size = 16 }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  switch (name) {
    case "copy": return <svg {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></svg>;
    case "check": return <svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
    case "x": return <svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    case "arrow": return <svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "back": return <svg {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
    case "search": return <svg {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
    case "menu": return <svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
    case "alert": return <svg {...p}><path d="M12 3l9.5 17h-19L12 3z" /><path d="M12 10v4M12 17.5v.5" /></svg>;
    case "clock": return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "pin": return <svg {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
    case "external": return <svg {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;
    case "download": return <svg {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>;
    case "shield": return <svg {...p}><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" /></svg>;
    case "wallet": return <svg {...p}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M16 12.5h2M3 9h15a3 3 0 0 0-3-3" /></svg>;
    default: return null;
  }
}

export function Eth({ value, decimals = 4, unit = true, className = "" }) {
  return (
    <span className={`num ${className}`}>
      {formatEth(value ?? 0n, decimals)}{unit && <span className="unit"> ETH</span>}
    </span>
  );
}

export function CopyButton({ text, label = "Copy" }) {
  const [done, setDone] = useState(false);
  const copy = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1400);
    } catch { /* clipboard blocked */ }
  };
  return (
    <button type="button" className="icon-btn" onClick={copy} aria-label={`${label} ${text}`} title={done ? "Copied" : label}>
      <Icon name={done ? "check" : "copy"} size={14} />
    </button>
  );
}

export function Address({ value, chars = 4, copy = true }) {
  const { account } = useWallet();
  if (!value) return <span className="muted">—</span>;
  const you = sameAddr(value, account);
  return (
    <span className="addr" title={value}>
      <span className="mono">{shortAddr(value, chars)}</span>
      {you && <span className="you-tag">you</span>}
      {copy && <CopyButton text={value} label="Copy address" />}
    </span>
  );
}

export function TxLink({ hash, short = true }) {
  const { openReceipt } = useUI();
  if (!hash) return null;
  return (
    <button type="button" className="tx-link mono" onClick={() => openReceipt(hash)} title={`Verify ${hash} on-chain`}>
      {short ? shortHash(hash) : hash}
    </button>
  );
}

export function ExplorerLink({ hash, address }) {
  if (!CHAIN.explorer) return null;
  const url = hash ? `${CHAIN.explorer}/tx/${hash}` : `${CHAIN.explorer}/address/${address}`;
  return <a className="link-inline" href={url} target="_blank" rel="noreferrer">Explorer <Icon name="external" size={12} /></a>;
}

export function Progress({ value, goal, size = "md", label }) {
  const p = pct(value, goal);
  const [w, setW] = useState(0);
  useEffect(() => { const t = requestAnimationFrame(() => setW(p)); return () => cancelAnimationFrame(t); }, [p]);
  return (
    <div className={`progress progress-${size}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)} aria-label={label || "Funding progress"}>
      <div className="progress-fill" style={{ width: `${w}%` }} />
    </div>
  );
}

export function StatusPill({ status }) {
  return <span className={`pill pill-${status.key}`}><span className="pill-dot" />{status.label}</span>;
}

export function KindTag({ kind }) {
  const labels = { donation: "Donation", allocation: "Allocation", claim: "Payout", campaign: "Campaign", governance: "Governance" };
  return <span className={`kind kind-${kind}`}>{labels[kind] || kind}</span>;
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-mark" aria-hidden>∅</div>
      <p className="empty-title">{title}</p>
      {children && <p className="empty-body">{children}</p>}
      {action}
    </div>
  );
}

export function Spinner({ small }) {
  return <span className={`spinner ${small ? "spinner-sm" : ""}`} aria-hidden />;
}

export function useCountUp(target, duration = 900) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    if (a === target) return;
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

export function CountUp({ value, decimals = 2 }) {
  const v = useCountUp(value);
  return <span className="num">{v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals })}</span>;
}

export function Field({ label, hint, error, children, htmlFor }) {
  return (
    <div className={`field ${error ? "field-error" : ""}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="field-msg error-text" role="alert">{error}</p> : hint ? <p className="field-msg">{hint}</p> : null}
    </div>
  );
}
