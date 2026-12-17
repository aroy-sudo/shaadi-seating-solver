"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Play,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import {
  BanquetFloorplan,
  type FloorplanLens,
} from "@/components/BanquetFloorplan";
import { useShaadi } from "@/context/ShaadiProvider";
import { STRATEGY_META } from "@/lib/theme";

const WEIGHT_PRESETS = [
  { label: "Elder Warmth (75/20/5)", w: 75, f: 20, v: 5 },
  { label: "Balanced (40/40/20)", w: 40, f: 40, v: 20 },
  { label: "Family Clusters (20/75/5)", w: 20, f: 75, v: 5 },
  { label: "VIP Front Row (25/25/50)", w: 25, f: 25, v: 50 },
];

function normalizeWeights(w: number, f: number, v: number) {
  const rawTotal = w + f + v;
  if (rawTotal <= 0) {
    return {
      rawTotal: 0,
      pctWarmth: 0,
      pctFamily: 0,
      pctVip: 0,
      normWarmth: 0,
      normFamily: 0,
      normVip: 0,
    };
  }
  const pctWarmth = Math.round((w / rawTotal) * 100);
  const pctFamily = Math.min(
    100 - pctWarmth,
    Math.round((f / rawTotal) * 100)
  );
  const pctVip = Math.max(0, 100 - pctWarmth - pctFamily);

  const wMilli = Math.round((w / rawTotal) * 1000);
  const fMilli = Math.min(1000 - wMilli, Math.round((f / rawTotal) * 1000));
  const vMilli = Math.max(0, 1000 - wMilli - fMilli);

  return {
    rawTotal,
    pctWarmth,
    pctFamily,
    pctVip,
    normWarmth: wMilli / 1000,
    normFamily: fMilli / 1000,
    normVip: vMilli / 1000,
  };
}

export default function StrategiesPage() {
  const {
    event,
    activeJob,
    activePlan,
    lastAddedPartyIds,
    constraintStats,
    customWeightsDraft,
    customWeightsApplied,
    setCustomWeightsDraft,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    pollingMessage,
    runSolve,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  if (!event) return null;

  const { warmth: warmthWeight, family: familyWeight, vip: vipWeight } =
    customWeightsDraft;

  const totalGuests =
    constraintStats?.totalGuests ??
    event.parties.reduce((s, p) => s + p.size, 0);
  const candidates = activeJob ? Object.values(activeJob.candidates) : [];
  const {
    rawTotal,
    normWarmth,
    normFamily,
    normVip,
    pctWarmth,
    pctFamily,
    pctVip,
  } = normalizeWeights(warmthWeight, familyWeight, vipWeight);

  const handleSolveWithWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawTotal <= 0) return;
    await runSolve({
      warmth: normWarmth,
      family: normFamily,
      vip: normVip,
    });
  };

  const rawCustomLine = activeJob?.explanations.find((line) =>
    line.startsWith("Weights applied:")
  );
  const hasCustomWeightsApplied = Boolean(
    customWeightsApplied ||
      (rawCustomLine &&
        !rawCustomLine.includes("Warmth 40% / Family 40% / VIP 20%"))
  );

  const gridColsClass =
    candidates.length === 1
      ? "grid-cols-1 max-w-xl"
      : candidates.length === 2
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 md:grid-cols-3";

  return (
    <div className="flex flex-col">
      <div className="border-b border-[var(--border-subtle)] bg-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824]">
            Strategy Lab &amp; AWS Step Functions Telemetry
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-0.5 max-w-2xl">
            Compare multi-strategy OR-Tools candidate plans, tune custom priority
            weights, and inspect AWS Step Functions pipeline timings.
          </p>
        </div>
        {selectedTableId && (
          <Link
            href={`/?table=${encodeURIComponent(selectedTableId)}`}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da]"
          >
            <span>Inspect {selectedTableId} on Hall</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="p-4 sm:p-6 space-y-5">
        {/* Candidate Comparison Strip */}
        {candidates.length > 0 ? (
          <div className={`grid ${gridColsClass} gap-4`}>
            {candidates.map((plan) => {
              const meta = STRATEGY_META[plan.strategy];
              const isSelected = selectedStrategy === plan.strategy;
              const rows = [
                {
                  label: "Elders in Warm Zone",
                  val: plan.metrics.eldersInWarmZonePct,
                  bar: "bg-[#c27d18]",
                },
                {
                  label: "Wheelchair Compliance",
                  val: plan.metrics.wheelchairCompliancePct,
                  bar: "bg-[#047857]",
                },
                {
                  label: "Feuds Separated",
                  val: plan.metrics.feudsSeparatedPct,
                  bar: "bg-[#0d2824]",
                },
                {
                  label: "Family Cohesion",
                  val: plan.metrics.familyCohesionPct,
                  bar: "bg-[#294c7a]",
                },
              ];

              return (
                <div
                  key={plan.strategy}
                  className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-4 transition-colors ${
                    isSelected
                      ? "border-[#0d2824] ring-1 ring-[#0d2824]"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 text-[10px] font-semibold text-[#8a5105] mb-1.5">
                          {plan.strategy === "BALANCED" && hasCustomWeightsApplied
                            ? "Custom Weights Applied"
                            : meta?.badge ?? plan.strategy}
                        </span>
                        <h2 className="text-sm font-bold text-[#0d2824]">
                          {meta?.title ?? plan.strategy}
                        </h2>
                        <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                          {meta?.subtitle}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] text-[var(--ink-secondary)]">
                          Score
                        </div>
                        <div className="font-mono tabular-nums text-xl font-bold text-[#0d2824]">
                          {plan.score}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 tabular-nums">
                      {rows.map((row) => (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--ink-secondary)]">
                              {row.label}
                            </span>
                            <span className="font-mono font-semibold text-[#0d2824]">
                              {row.val}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#ece6da] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${row.bar}`}
                              style={{ width: `${Math.min(100, row.val)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedStrategy(plan.strategy)}
                    className={`tactile-btn w-full rounded-lg px-3 py-2 text-xs font-semibold ${
                      isSelected
                        ? "bg-[#0d2824] text-[#e3b65b]"
                        : "border border-[var(--border-subtle)] bg-[#f8f5ee] text-[#0d2824] hover:bg-[#ece6da]"
                    }`}
                  >
                    {isSelected ? "Active on Hall Preview" : "Preview This Plan"}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-6 text-center text-xs text-[var(--ink-secondary)]">
            No candidate plans yet. Tune custom weights below or click{" "}
            <strong>Run Initial Solve</strong> above to generate plans.
          </div>
        )}

        {/* Custom Weights + Pipeline + Floorplan */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleSolveWithWeights}
              className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#c27d18]" />
                <h2 className="text-sm font-bold text-[#0d2824]">
                  Custom Objective Weights (<code>POST /solve</code>)
                </h2>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Pick a preset or tune weights to launch a fresh Step Functions
                solve job.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {WEIGHT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setCustomWeightsDraft({
                        warmth: preset.w,
                        family: preset.f,
                        vip: preset.v,
                      })
                    }
                    className="tactile-btn rounded-full border border-[var(--border-subtle)] bg-[#f8f5ee] px-2.5 py-1 text-[11px] font-medium text-[#0d2824] hover:bg-[#fef5e2] hover:border-[#c27d18]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 text-xs tabular-nums">
                <div>
                  <div className="flex justify-between mb-1">
                    <label
                      htmlFor="weight-warmth"
                      className="font-medium text-[var(--ink-primary)]"
                    >
                      Elder Warmth &amp; Anti-Draught
                    </label>
                    <span className="font-mono font-semibold text-[#8a5105]">
                      {pctWarmth}%
                    </span>
                  </div>
                  <input
                    id="weight-warmth"
                    type="range"
                    min={0}
                    max={100}
                    value={warmthWeight}
                    onChange={(e) =>
                      setCustomWeightsDraft({
                        ...customWeightsDraft,
                        warmth: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#c27d18]"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <label
                      htmlFor="weight-family"
                      className="font-medium text-[var(--ink-primary)]"
                    >
                      Family &amp; Group Cohesion
                    </label>
                    <span className="font-mono font-semibold text-[#294c7a]">
                      {pctFamily}%
                    </span>
                  </div>
                  <input
                    id="weight-family"
                    type="range"
                    min={0}
                    max={100}
                    value={familyWeight}
                    onChange={(e) =>
                      setCustomWeightsDraft({
                        ...customWeightsDraft,
                        family: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#294c7a]"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <label
                      htmlFor="weight-vip"
                      className="font-medium text-[var(--ink-primary)]"
                    >
                      VIP Stage Proximity
                    </label>
                    <span className="font-mono font-semibold text-[#8e2638]">
                      {pctVip}%
                    </span>
                  </div>
                  <input
                    id="weight-vip"
                    type="range"
                    min={0}
                    max={100}
                    value={vipWeight}
                    onChange={(e) =>
                      setCustomWeightsDraft({
                        ...customWeightsDraft,
                        vip: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#8e2638]"
                  />
                </div>
              </div>

              {rawTotal === 0 && (
                <p className="text-[11px] text-[#b91c1c] font-medium">
                  Set at least one objective weight above 0%.
                </p>
              )}

              <button
                type="submit"
                disabled={isPolling || rawTotal === 0}
                className="tactile-btn w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
              >
                {isPolling ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e3b65b]" />
                ) : (
                  <Play className="h-3.5 w-3.5 text-[#e3b65b]" />
                )}
                Fresh Solve with Custom Weights
              </button>
            </form>

            {/* AWS Step Functions Claim-Check Pipeline */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Workflow className="h-4 w-4 text-[#047857]" />
                <h2 className="text-sm font-bold text-[#0d2824]">
                  AWS Step Functions Pipeline
                </h2>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden text-xs tabular-nums">
                {[
                  {
                    name: "1. API Gateway → Claim-Check Start",
                    sub: "202 Accepted · passes lightweight { eventId, jobId, mode }",
                    ms: null,
                    icon: Activity,
                  },
                  {
                    name: "2. Validate Lambda (Python 3.12)",
                    sub: `Loads ${totalGuests}-guest payload from DynamoDB ShaadiEvents`,
                    ms: activeJob?.timingsMs.validate,
                    icon: CheckCircle2,
                  },
                  {
                    name:
                      activeJob?.mode === "LATE_RSVP"
                        ? "3. OR-Tools CP-SAT Late-RSVP Repair"
                        : "3. OR-Tools CP-SAT Multi-Solve Lambda",
                    sub:
                      activeJob?.mode === "LATE_RSVP"
                        ? "Runs FAST_LOCAL_PATCH with FULL_MIN_DISRUPTION escalation"
                        : "Parallel WARMTH_FIRST, FAMILY_FIRST & BALANCED runs",
                    ms: activeJob?.timingsMs.solve,
                    icon: Cpu,
                  },
                  {
                    name: "4. Evaluate & Persist to DynamoDB",
                    sub: "Stores candidates & changeDiff in SeatingJobs",
                    ms: activeJob?.timingsMs.evaluate,
                    icon: Database,
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.name}
                      className="bg-[#fffdf9] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <Icon className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0d2824] truncate">
                            {step.name}
                          </div>
                          <div className="text-[11px] text-[var(--ink-secondary)]">
                            {step.sub}
                          </div>
                        </div>
                      </div>
                      {typeof step.ms === "number" && (
                        <span className="font-mono text-[11px] font-semibold text-[#0d2824] shrink-0">
                          {step.ms}ms
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeJob && activeJob.explanations.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                  <div className="text-xs font-semibold text-[#0d2824]">
                    Job Explanations
                  </div>
                  <ul className="space-y-1 text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {activeJob.explanations.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="xl:col-span-7">
            <BanquetFloorplan
              event={event}
              assignments={activePlan?.assignments ?? {}}
              lens={lens}
              onLensChange={setLens}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              changeDiff={
                activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null
              }
              addedPartyIds={
                activeJob?.mode === "LATE_RSVP" ? lastAddedPartyIds : []
              }
              isSolving={isPolling}
              solvingMessage={pollingMessage}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
