"use client";

import { useApp } from "@/lib/store";

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={"toast " + t.kind}>
          <span>{t.msg}</span>
          {t.link && (
            <a href={t.link.href} target={t.link.href.startsWith("http") ? "_blank" : undefined} rel="noopener">
              {t.link.label} ↗
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
