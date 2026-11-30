import { ethers } from "ethers";

export function formatEth(value, maxDecimals = 4) {
  if (value === undefined || value === null) return "0";
  const str = ethers.formatEther(value);
  const [whole, frac = ""] = str.split(".");
  const trimmed = frac.slice(0, maxDecimals).replace(/0+$/, "");
  const wholeFmt = Number(whole).toLocaleString("en-US");
  if (!trimmed && value > 0n && whole === "0") return "<0." + "0".repeat(maxDecimals - 1) + "1";
  return trimmed ? `${wholeFmt}.${trimmed}` : wholeFmt;
}

export function ethNumber(value) {
  return Number(ethers.formatEther(value || 0n));
}

export function shortAddr(addr, chars = 4) {
  if (!addr) return "";
  return `${addr.slice(0, 2 + chars)}…${addr.slice(-chars)}`;
}

export function shortHash(hash) {
  if (!hash) return "";
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

export function pct(part, whole) {
  if (!whole || whole === 0n) return 0;
  return Math.min(100, Number((part * 10000n) / whole) / 100);
}

export function timeAgo(tsSeconds) {
  if (!tsSeconds) return "";
  const diff = Math.floor(Date.now() / 1000) - tsSeconds;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return `${Math.round(diff / 86400)} d ago`;
}

export function formatDate(tsSeconds, withTime = false) {
  if (!tsSeconds) return "—";
  const d = new Date(tsSeconds * 1000);
  return d.toLocaleString("en-GB", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

export function daysLeft(deadline) {
  const diff = Number(deadline) - Math.floor(Date.now() / 1000);
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86400);
}

export function sameAddr(a, b) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
