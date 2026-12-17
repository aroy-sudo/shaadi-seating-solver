"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, X } from "lucide-react";
import type { SeatingJob } from "@/lib/contracts";
import { STRATEGY_META } from "@/lib/theme";

const DEMO_STEPS = [
  {
    step: "1",
    title: "Inspect Hall & Hard Rules",
    href: "/",
    detail:
      "Toggle Thermal, Accessibility, and Feud lenses on the 400-guest floorplan. Verify 0 violations and Rajesh vs. Vikram uncles separated.",
  },
  {
    step: "2",
    title: "Compare Strategy Trade-offs",
    href: "/strategies",
    detail:
      "Switch between Warmth First, Family First, and Balanced Harmony, or test preset priority weights and inspect AWS Step Functions timings.",
  },
  {
    step: "3",
    title: "Trigger Late-RSVP Chaos",
    href: "/simulator",
    detail:
      "Run a 1-click disaster preset (e.g. Chacha's +4 Guests + Feud) and compare minimal-disruption patching against a full Balanced solve.",
  },
  {
    step: "4",
    title: "Audit Moves & Party Roster",
    href: "/guests",
    detail:
      "Inspect relocation arrows on the hall or search any party in the roster and jump straight to its assigned table.",
  },
];

export function useDismissOnEscapeAndOutside(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
  onClose: () => void
) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [isOpen, containerRef, onClose]);
}

export function TelemetryPopover({
  job,
  mockMode,
  onClose,
}: {
  job: SeatingJob | null;
  mockMode: boolean;
  onClose: () => void;
}) {
  const [copiedArn, setCopiedArn] = useState(false);

  const copyExecutionArn = async () => {
    if (!job?.executionArn) return;
    try {
      await navigator.clipboard.writeText(job.executionArn);
      setCopiedArn(true);
      setTimeout(() => setCopiedArn(false), 1800);
    } catch {
      // Ignore clipboard failures on non-HTTPS origins
    }
  };

  return (
    <div
      role="dialog"
      aria-label="AWS Step Functions Execution"
      className="popover-enter fixed inset-x-3 top-14 sm:inset-x-auto sm:absolute sm:right-0 sm:top-11 sm:w-96 z-50 rounded-xl border border-stone-200 bg-white p-4 shadow-xl text-xs overscroll-contain"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold text-stone-900">
          AWS Step Functions Execution
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close telemetry panel"
          className="tactile-btn rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mb-2.5 flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            mockMode
              ? "bg-amber-100 text-amber-900"
              : "bg-emerald-100 text-emerald-900"
          }`}
        >
          {mockMode
            ? "Simulated Step Functions (Mock Mode)"
            : "Live API Gateway + Step Functions"}
        </span>
      </div>
      {job ? (
        <div className="space-y-2.5">
          <div className="rounded-lg bg-stone-50 p-2.5 font-mono text-[11px] space-y-1 border border-stone-200/80">
            <div className="flex justify-between gap-2">
              <span className="text-stone-500">Job ID</span>
              <span className="text-stone-900 truncate max-w-[190px]">
                {job.jobId}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-stone-500">Mode / Strategy</span>
              <span className="text-stone-900 truncate">
                {job.mode} ·{" "}
                {STRATEGY_META[job.selectedStrategy]?.title ??
                  job.selectedStrategy}
              </span>
            </div>
            <div className="pt-1 border-t border-stone-200 flex items-center justify-between gap-2">
              <span className="truncate text-stone-600">
                {job.executionArn}
              </span>
              <button
                type="button"
                onClick={() => void copyExecutionArn()}
                className="tactile-btn inline-flex shrink-0 items-center gap-1 rounded bg-white border border-stone-200 px-1.5 py-0.5 text-[10px] hover:bg-stone-100"
              >
                {copiedArn ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedArn ? "Copied" : "Copy ARN"}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
            <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
              <div className="text-[10px] text-stone-500">Validate</div>
              <div className="font-mono font-semibold">
                {job.timingsMs.validate}ms
              </div>
            </div>
            <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
              <div className="text-[10px] text-stone-500">Solve</div>
              <div className="font-mono font-semibold">
                {job.timingsMs.solve}ms
              </div>
            </div>
            <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
              <div className="text-[10px] text-stone-500">Evaluate</div>
              <div className="font-mono font-semibold">
                {job.timingsMs.evaluate}ms
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 p-1.5 border border-amber-200/80">
              <div className="text-[10px] text-amber-800">Total</div>
              <div className="font-mono font-semibold text-amber-900">
                {job.timingsMs.total}ms
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-stone-600">
          Event is seeded with 0 active jobs. Run an Initial Solve to inspect
          Step Functions timings.
        </p>
      )}
    </div>
  );
}

export function DemoGuidePopover({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-label="Judge Demo Walkthrough"
      className="popover-enter fixed inset-x-3 top-14 sm:inset-x-auto sm:absolute sm:right-0 sm:top-11 sm:w-96 z-50 rounded-xl border border-stone-200 bg-white p-4 shadow-xl text-xs overscroll-contain max-h-[80vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-2.5">
        <span className="font-semibold text-stone-900">
          Judge Demo Walkthrough (&lt;3 min)
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close demo guide"
          className="tactile-btn rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ol className="space-y-2">
        {DEMO_STEPS.map((item) => (
          <li
            key={item.step}
            className="rounded-lg border border-stone-200/80 bg-stone-50/80 p-2.5"
          >
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="font-semibold text-stone-900">
                {item.step}. {item.title}
              </span>
              <Link
                href={item.href}
                onClick={onClose}
                className="text-[11px] font-semibold text-amber-700 hover:underline"
              >
                Open
              </Link>
            </div>
            <p className="text-[11px] text-stone-600 leading-relaxed">
              {item.detail}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
