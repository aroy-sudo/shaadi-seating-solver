"use client";

import React from "react";

export function ChaosPeekToggle({
  peekBefore,
  onChange,
}: {
  peekBefore: boolean;
  onChange: (nextPeekBefore: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Compare Pre-Chaos and Repaired Hall"
      className="grid grid-cols-2 rounded-lg bg-[#ece6da] p-0.5 text-[11px] font-semibold"
    >
      <button
        type="button"
        aria-pressed={peekBefore}
        onClick={() => onChange(true)}
        className={`tactile-btn rounded-md px-2.5 py-1 ${
          peekBefore
            ? "bg-[#0d2824] text-[#e3b65b]"
            : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        }`}
      >
        Before Chaos
      </button>
      <button
        type="button"
        aria-pressed={!peekBefore}
        onClick={() => onChange(false)}
        className={`tactile-btn rounded-md px-2.5 py-1 ${
          !peekBefore
            ? "bg-white text-[#0d2824] shadow-sm"
            : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        }`}
      >
        Repaired Plan
      </button>
    </div>
  );
}
