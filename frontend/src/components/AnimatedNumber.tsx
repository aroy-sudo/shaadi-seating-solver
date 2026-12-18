"use client";

import React, { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  durationMs?: number;
}

/**
 * Smoothly eases numeric telemetry changes (e.g., 70.9% -> 79.7%) while
 * honoring prefers-reduced-motion immediately.
 */
export function AnimatedNumber({
  value,
  decimals,
  suffix = "",
  durationMs = 320,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const previousRef = useRef(value);
  const resolvedDecimals =
    decimals ?? (Number.isInteger(value) ? 0 : 1);

  useEffect(() => {
    const startVal = previousRef.current;
    previousRef.current = value;

    if (
      startVal === value ||
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayValue(value);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(startVal + (value - startVal) * eased);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, durationMs]);

  const formatted =
    Math.abs(displayValue - value) < 0.05
      ? value.toFixed(resolvedDecimals)
      : displayValue.toFixed(resolvedDecimals);

  return (
    <span className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  );
}
