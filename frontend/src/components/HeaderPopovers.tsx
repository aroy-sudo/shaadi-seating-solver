"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, X } from "lucide-react";
import type { SeatingJob } from "@/lib/contracts";
import type { EventConstraintStats } from "@/lib/seatingUtils";
import { STRATEGY_META } from "@/lib/theme";

export function useDismissOnEscapeAndOutside(
  isOpen: boolean,
  insideRefs: React.RefObject<HTMLElement | null>[],
  onClose: (restoreFocus?: boolean) => void
) {
  const onCloseRef = useRef(onClose);
  const refsRef = useRef(insideRefs);

  useEffect(() => {
    onCloseRef.current = onClose;
    refsRef.current = insideRefs;
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current(true);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const isInsideAny = refsRef.current.some(
        (ref) => ref.current && ref.current.contains(target)
      );
      if (!isInsideAny) {
        onCloseRef.current(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [isOpen]);
}

export function TelemetryPopover({
  popoverRef,
  job,
  mockMode,
  onClose,
}: {
  popoverRef?: React.RefObject<HTMLDivElement | null>;
  job: SeatingJob | null;
  mockMode: boolean;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const [copiedArn, setCopiedArn] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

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
      ref={popoverRef}
      role="dialog"
      aria-label="AWS Step Functions Execution"
      className="popover-enter fixed inset-x-3 top-16 lg:inset-x-auto lg:left-[248px] lg:top-auto lg:bottom-4 lg:w-[384px] z-50 rounded-xl border border-[var(--border-subtle)] bg-white p-4 text-xs text-[var(--ink-primary)] shadow-[0_14px_34px_-6px_rgba(24,20,18,0.22)] overscroll-contain"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--ink-primary)]">
          AWS Step Functions Execution
        </span>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={() => onClose(true)}
          aria-label="Close telemetry panel"
          className="tactile-btn rounded-md p-1 text-[var(--ink-secondary)] hover:bg-[#f2ede4] hover:text-[var(--ink-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            mockMode
              ? "bg-[#fef5e2] text-[#8a5105] border border-[#f2d69f]"
              : "bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              mockMode ? "bg-[#c27812]" : "bg-[#047857]"
            }`}
          />
          {mockMode
            ? "Mock Sandbox (Client Simulation)"
            : "Live AWS API Gateway + Step Functions"}
        </span>
      </div>

      {job ? (
        <div className="space-y-3">
          <div className="rounded-lg bg-[#faf7f2] p-3 font-mono text-[11px] space-y-1.5 border border-[var(--border-subtle)]">
            <div className="flex justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">Job ID</span>
              <span className="text-[var(--ink-primary)] truncate max-w-[210px]">
                {job.jobId}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">Mode / Plan</span>
              <span className="text-[var(--ink-primary)] truncate">
                {job.mode} ·{" "}
                {STRATEGY_META[job.selectedStrategy]?.title ??
                  job.selectedStrategy}
              </span>
            </div>
            <div className="pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <span className="truncate text-[var(--ink-secondary)]">
                {job.executionArn}
              </span>
              <button
                type="button"
                onClick={() => void copyExecutionArn()}
                className="tactile-btn inline-flex shrink-0 items-center gap-1 rounded bg-white border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-sans font-medium text-[var(--ink-primary)] hover:bg-[#f2ede4]"
              >
                {copiedArn ? (
                  <Check className="h-3 w-3 text-[#047857]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedArn ? "Copied" : "Copy ARN"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
            <div className="rounded-lg bg-[#faf7f2] p-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[var(--ink-secondary)]">Validate</div>
              <div className="font-mono font-semibold mt-0.5">
                {job.timingsMs.validate}ms
              </div>
            </div>
            <div className="rounded-lg bg-[#faf7f2] p-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[var(--ink-secondary)]">Solve</div>
              <div className="font-mono font-semibold mt-0.5">
                {job.timingsMs.solve}ms
              </div>
            </div>
            <div className="rounded-lg bg-[#faf7f2] p-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[var(--ink-secondary)]">Evaluate</div>
              <div className="font-mono font-semibold mt-0.5">
                {job.timingsMs.evaluate}ms
              </div>
            </div>
            <div className="rounded-lg bg-[#fef5e2] p-2 border border-[#f2d69f]">
              <div className="text-[10px] text-[#8a5105]">Total</div>
              <div className="font-mono font-semibold text-[#8a5105] mt-0.5">
                {job.timingsMs.total}ms
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-[var(--ink-secondary)] leading-relaxed">
          Event is seeded with 0 active jobs. Run an Initial Solve to inspect Step
          Functions timings.
        </p>
      )}
    </div>
  );
}

export function DemoGuidePopover({
  popoverRef,
  constraintStats,
  job,
  onClose,
}: {
  popoverRef?: React.RefObject<HTMLDivElement | null>;
  constraintStats?: EventConstraintStats | null;
  job?: SeatingJob | null;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

  const elderSeatCost = constraintStats?.elderSeatCost ?? 229;
  const warmCap = constraintStats?.warmSeatsCapacity ?? 180;
  const draughtTable = constraintStats?.firstDraughtElderTableId ?? "T38";
  const feudCount = constraintStats?.totalFeudPairs ?? 8;

  const balWarm = job?.candidates.BALANCED?.metrics.eldersInWarmZonePct;
  const warmFirstWarm = job?.candidates.WARMTH_FIRST?.metrics.eldersInWarmZonePct;
  const famCohesion = job?.candidates.FAMILY_FIRST?.metrics.familyCohesionPct;

  const strategyComparisonDetail =
    balWarm !== undefined && warmFirstWarm !== undefined && famCohesion !== undefined
      ? `Toggle Balanced Harmony (${balWarm}% warm) vs. Warmth First (${warmFirstWarm}% warm) vs. Family Cohesion (${famCohesion}% cohesion) right in the emerald rail and watch the hall adapt immediately.`
      : "Toggle Balanced Harmony, Warmth First, and Family Cohesion right in the emerald rail after solving and watch the hall trade off warmth vs. family cohesion.";

  const demoSteps = [
    {
      step: "1",
      title: "Prove Heater Scarcity & Constraints on /",
      href: "/?table=T05",
      detail: `Show ${elderSeatCost} elder-party seats competing for ${warmCap} heated seats, inspect T05 (Pinned Wheelchairs) & ${draughtTable} (Draught Alert), and toggle Feuds & Moves to verify all ${feudCount} separated pairs.`,
    },
    {
      step: "2",
      title: "Switch Strategy Profiles Live in Rail",
      href: "/",
      detail: strategyComparisonDetail,
    },
    {
      step: "3",
      title: "Run In-Place Chaos Test & Swap Proof",
      href: "/",
      detail:
        "Open the Chaos Test tab beside the hall: fire Preset #1 (+4 Late Guests -> +NEW badge) then Preset #2 (Sudden Wheelchair -> clean 2-table curved swap arrows with minimal churn).",
    },
    {
      step: "4",
      title: "Custom Weights, Roster & Printable Cards",
      href: "/guests",
      detail:
        "Jump to Strategy Lab (/strategies) for Step Functions Lambda timings or Party Roster (/guests) to filter constraints and export CSV or print coordinator table cards.",
    },
  ];

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Judge Demo Walkthrough"
      className="popover-enter fixed inset-x-3 top-16 lg:inset-x-auto lg:left-[248px] lg:top-auto lg:bottom-4 lg:w-[390px] z-50 rounded-xl border border-[var(--border-subtle)] bg-white p-4 text-xs text-[var(--ink-primary)] shadow-[0_14px_34px_-6px_rgba(24,20,18,0.22)] overscroll-contain max-h-[80vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--ink-primary)]">
          3-Minute Hackathon Demo Script
        </span>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={() => onClose(true)}
          aria-label="Close demo guide"
          className="tactile-btn rounded-md p-1 text-[var(--ink-secondary)] hover:bg-[#f2ede4] hover:text-[var(--ink-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ol className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
        {demoSteps.map((item) => (
          <li key={item.step} className="bg-[#fffdf9] p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-semibold text-[var(--ink-primary)]">
                {item.step}. {item.title}
              </span>
              <Link
                href={item.href}
                onClick={() => onClose(false)}
                className="text-[11px] font-semibold text-[#8a5105] hover:underline shrink-0"
              >
                Open →
              </Link>
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
              {item.detail}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
