import { formatUnits } from "viem";
import { ASSET_DECIMALS } from "../config/addresses";

/** "1,234.56" — token amounts (USDC / shares / TBILL, 6 decimals). */
export function fmtAmount(value: bigint | undefined, maxFrac = 2, decimals = ASSET_DECIMALS): string {
  if (value === undefined) return "—";
  const n = Number(formatUnits(value, decimals));
  return n.toLocaleString("en-US", { maximumFractionDigits: maxFrac, minimumFractionDigits: Math.min(2, maxFrac) });
}

/**
 * Amount for a narrow stat card: "842.50", "15,538", "1.2M". Drops the
 * decimals from 1,000 so the figure fits the card, and rounds down so a
 * balance is never overstated.
 */
export function fmtStatAmount(value: bigint | undefined, decimals = ASSET_DECIMALS): string {
  if (value === undefined) return "—";
  const n = Number(formatUnits(value, decimals));
  if (n < 1_000) return fmtAmount(value, 2, decimals);
  if (n < 1_000_000) return Math.floor(n).toLocaleString("en-US");
  return (Math.floor(n / 100_000) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M";
}

/** "1.0012" — share price in USDC, 4 decimals (headline figures). */
export function fmtPrice(value: bigint | number | undefined, frac = 4): string {
  if (value === undefined) return "—";
  const n = typeof value === "bigint" ? Number(formatUnits(value, ASSET_DECIMALS)) : value;
  return n.toLocaleString("en-US", { minimumFractionDigits: frac, maximumFractionDigits: frac });
}

/** "1.002345" — oracle price, 1e18 fixed-point. */
export function fmtPrice18(value: bigint | undefined): string {
  if (value === undefined) return "—";
  return Number(formatUnits(value, 18)).toLocaleString("en-US", {
    minimumFractionDigits: 6,
    maximumFractionDigits: 6,
  });
}

/** 450n → "4.50%" */
export function fmtBps(bps: bigint | number | undefined): string {
  if (bps === undefined) return "—";
  return (Number(bps) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
}

/** 0.00123 → "+0.12%" */
export function fmtChange(ratio: number | undefined): string {
  if (ratio === undefined || !Number.isFinite(ratio)) return "—";
  const pct = ratio * 100;
  const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
  return `${sign}${Math.abs(pct).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

export function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/** Unix seconds → "Dec 1, 14:32" (viewer's timezone). */
export function fmtTime(tsSec: number | bigint | undefined): string {
  if (tsSec === undefined || tsSec === 0n || tsSec === 0) return "—";
  return new Date(Number(tsSec) * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Unix seconds → "Dec 1" (chart axis). */
export function fmtDay(tsSec: number): string {
  return new Date(tsSec * 1000).toLocaleString("en-US", { month: "short", day: "numeric" });
}

/** Unix seconds → "3 h ago". */
export function fmtAgo(tsSec: number | undefined, nowSec = Date.now() / 1000): string {
  if (!tsSec) return "—";
  const s = Math.max(0, nowSec - tsSec);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86_400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Parse a user-typed decimal amount into 6-decimals bigint; null if invalid. */
export function parseAmount(input: string, decimals = ASSET_DECIMALS): bigint | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d*)?$/.test(s) || s === "") return null;
  const [int, frac = ""] = s.split(".");
  if (frac.length > decimals) return null;
  try {
    return BigInt(int) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
  } catch {
    return null;
  }
}
