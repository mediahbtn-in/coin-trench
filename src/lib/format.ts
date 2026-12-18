const SUB = "₀₁₂₃₄₅₆₇₈₉";

export function usd(n: number | null | undefined, opts: { dollar?: boolean } = {}): string {
  if (n == null || !isFinite(n)) return "—";
  const d = opts.dollar === false ? "" : "$";
  const a = Math.abs(n);
  const s = n < 0 ? "-" : "";
  if (a >= 1e9) return `${s}${d}${trim(a / 1e9)}B`;
  if (a >= 1e6) return `${s}${d}${trim(a / 1e6)}M`;
  if (a >= 1e3) return `${s}${d}${trim(a / 1e3)}K`;
  if (a >= 1) return `${s}${d}${trim(a)}`;
  if (a === 0) return `${d}0`;
  return `${s}${d}${a.toFixed(2)}`;
}

function trim(n: number) {
  return n >= 100 ? n.toFixed(1).replace(/\.0$/, "") : n.toFixed(n >= 10 ? 1 : 2).replace(/\.?0+$/, "");
}

export function num(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "—";
  return usd(n, { dollar: false });
}

/** Small prices with subscript zero count: 0.0000123 -> 0.0₄123 */
export function price(n: number | null | undefined, dollar = true): string {
  if (n == null || !isFinite(n)) return "—";
  const d = dollar ? "$" : "";
  if (n >= 1) return d + n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 2 : 4 });
  if (n === 0) return d + "0";
  const str = n.toFixed(20);
  const m = str.match(/^0\.(0*)(\d{1,4})/);
  if (!m) return d + n.toPrecision(4);
  const zeros = m[1].length;
  if (zeros < 4) return d + n.toFixed(zeros + 4).replace(/0+$/, "");
  const sub = String(zeros).split("").map((c) => SUB[+c]).join("");
  return `${d}0.0${sub}${m[2].replace(/0+$/, "")}`;
}

export function pct(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "—";
  const a = Math.abs(n);
  const v = a >= 1000 ? Math.round(a).toLocaleString("en-US") : a >= 100 ? a.toFixed(0) : a.toFixed(1).replace(/\.0$/, "");
  return `${n > 0 ? "+" : n < 0 ? "-" : ""}${v}%`;
}

export function age(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return "—";
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 365) return `${Math.floor(s / 86400)}d`;
  return `${Math.floor(s / (86400 * 365))}y`;
}

export function short(addr: string, a = 4, b = 4): string {
  if (!addr) return "";
  return addr.length <= a + b + 1 ? addr : `${addr.slice(0, a)}…${addr.slice(-b)}`;
}

export function initials(symbol: string): string {
  const s = (symbol || "?").replace(/[^\p{L}\p{N}$]/gu, "");
  return (s.slice(0, 1).toUpperCase() + s.slice(1, 2)).slice(0, 2) || "?";
}

export function colorFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 35% 30%)`;
}

export const isMint = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
