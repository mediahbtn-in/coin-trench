"use client";

import { useState } from "react";
import { colorFor, initials } from "@/lib/format";

export function TokenIcon({ src, symbol, mint, size = 40, badge = true }: { src?: string | null; symbol: string; mint: string; size?: number; badge?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="ticon" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <span className="ticon-fallback" style={{ background: colorFor(mint) }}>
          {initials(symbol)}
        </span>
      )}
      {badge && size >= 36 && (
        <span className="ticon-badge" aria-hidden>
          <SolMark />
        </span>
      )}
    </span>
  );
}

export function SolMark({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 20" aria-hidden>
      <defs>
        <linearGradient id="solg" x1="0" x2="1" y1="1" y2="0">
          <stop offset="0" stopColor="#9945ff" />
          <stop offset="1" stopColor="#14f195" />
        </linearGradient>
      </defs>
      <path fill="url(#solg)" d="M4 15h18l-4 4H0zM4 8h18l-4 4H0zM0 1h18l4 4H4z" />
    </svg>
  );
}

export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="rg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c4b0ff" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#rg)" />
      {/* "R" whose leg dumps down-right: the rug */}
      <path d="M10.5 24V8.5h6.5a4.75 4.75 0 0 1 0 9.5h-6.5M16.2 18l5.8 5.8" fill="none" stroke="#150b2e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22.6 19.2v5.2h-5.2" fill="none" stroke="#150b2e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
