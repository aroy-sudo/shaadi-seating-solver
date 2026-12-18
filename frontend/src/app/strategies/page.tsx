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
import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  BanquetFloorplan,
  type FloorplanLens,
} from "@/components/BanquetFloorplan";
import { LiveStrategiesView } from "@/components/resolver/LiveStrategiesView";
import { useResolver } from "@/context/ResolverProvider";
import { useShaadi } from "@/context/ShaadiProvider";
import { STRATEGY_META } from "@/lib/theme";

const WEIGHT_PRESETS = [
  { label: "Elders Warmest", w: 75, f: 20, v: 5 },
  { label: "Balanced Mix", w: 40, f: 40, v: 20 },
  { label: "Keep Families Together", w: 20, f: 75, v: 5 },
  { label: "VIP Front Row", w: 25, f: 25, v: 50 },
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
  const { workspaceMode } = useResolver();
  if (workspaceMode === "live") {
    return <LiveStrategiesView />;
  }
  return <ShowcaseStrategiesPage />;
}

function ShowcaseStrategiesPage() {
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

  const totalMs = Math.max(1, activeJob?.timingsMs.total ?? 1);

  return (
    <div className="flex flex-col">
      <div className="border-b border-[var(--border-subtle)] bg-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824]">
            Seating Trade-offs &amp; AWS Solver Pipeline
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5 max-w-2xl">
            Compare how each priority trades elder heater comfort against keeping families together, or run AWS Step Functions with custom weights.
          </p>
        </div>
        {selectedTableId && (
          <Link
            href={`/?table=${encodeURIComponent(selectedTableId)}`}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da]"
          >
            <span>Inspect {selectedTableId} in Seat View</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="p-4 sm:p-5 space-y-4 max-w-[1600px] w-full mx-auto">
        {/* Visual Comparison Strip */}
        {candidates.length > 0 ? (
          <div className={`grid ${gridColsClass} gap-4`}>
            {candidates.map((plan) => {
              const meta = STRATEGY_META[plan.strategy];
              const isSelected = selectedStrategy === plan.strategy;
              const rows = [
                {
                  label: "Elders Near Heaters",
                  val: plan.metrics.eldersInWarmZonePct,
                  bar: "bg-[#c27d18]",
                },
                {
                  label: "Wheelchairs",
                  val: plan.metrics.wheelchairCompliancePct,
                  bar: "bg-[#047857]",
                },
                {
                  label: "Rivalries Apart",
                  val: plan.metrics.feudsSeparatedPct,
                  bar: "bg-[#0d2824]",
                },
                {
                  label: "Families Grouped",
                  val: plan.metrics.familyCohesionPct,
                  bar: "bg-[#294c7a]",
                },
              ];

              return (
                <div
                  key={plan.strategy}
                  className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                    isSelected
                      ? "border-[#0d2824] ring-1 ring-[#0d2824]"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 text-[10px] font-semibold text-[#8a5105] mb-1">
                          {plan.strategy === "BALANCED" && hasCustomWeightsApplied
                            ? "Custom Weights Active"
                            : meta?.badge ?? plan.strategy}
                        </span>
                        <h2 className="text-sm font-bold text-[#0d2824]">
                          {meta?.title ?? plan.strategy}
                        </h2>
                        <p className="text-[11.5px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                          {meta?.subtitle}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10.5px] text-[var(--ink-secondary)]">
                          Overall
                        </div>
                        <div className="font-mono tabular-nums text-xl font-bold text-[#0d2824]">
                          <AnimatedNumber value={plan.score} decimals={1} />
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
                              <AnimatedNumber value={row.val} suffix="%" />
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#ece6da] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${row.bar}`}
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
                    {isSelected ? "Shown on Map Below" : "Preview on Map"}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-6 text-center text-xs text-[var(--ink-secondary)]">
            No plans computed yet — click <strong>Run Initial Solve</strong> or tune custom priorities below.
          </div>
        )}

        {/* Custom Priority Weights + Visual AWS Step Functions Pipeline + Live Map */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleSolveWithWeights}
              className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#c27d18]" />
                  <h2 className="text-sm font-bold text-[#0d2824]">
                    Tune Custom Priorities
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
                  {pctWarmth}% / {pctFamily}% / {pctVip}%
                </span>
              </div>

              {/* Live Stacked Visual Allocation Bar */}
              <div
                aria-hidden="true"
                className="h-2.5 w-full rounded-full bg-[#ece6da] overflow-hidden flex"
              >
                <div
                  className="h-full bg-[#c27d18] transition-all duration-150"
                  style={{ width: `${pctWarmth}%` }}
                />
                <div
                  className="h-full bg-[#294c7a] transition-all duration-150"
                  style={{ width: `${pctFamily}%` }}
                />
                <div
                  className="h-full bg-[#8e2638] transition-all duration-150"
                  style={{ width: `${pctVip}%` }}
                />
              </div>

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

              <div className="space-y-2.5 text-xs tabular-nums">
                <div>
                  <div className="flex justify-between mb-1">
                    <label
                      htmlFor="weight-warmth"
                      className="font-medium text-[var(--ink-primary)]"
                    >
                      Heated Seats for Elders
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
                      Keep Families Together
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
                      Front-Row VIP Stage View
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
                  Set at least one priority above 0%.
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
                Re-Solve Hall with Custom Mix
              </button>
            </form>

            {/* Visual Connected AWS Step Functions Workflow */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Workflow className="h-4 w-4 text-[#047857]" />
                  <h2 className="text-sm font-bold text-[#0d2824]">
                    AWS Step Functions Pipeline
                  </h2>
                </div>
                {activeJob && (
                  <span className="font-mono text-[11px] font-bold text-[#047857] bg-[#e8f7f0] border border-[#a7e2c8] rounded-full px-2 py-0.5">
                    {(activeJob.timingsMs.total / 1000).toFixed(2)}s total
                  </span>
                )}
              </div>

              <div className="space-y-2 text-xs tabular-nums">
                {[
                  {
                    name: "1. API Gateway → Start Workflow",
                    sub: "202 Accepted claim-check trigger (tiny IDs, not 400 guests)",
                    ms: null,
                    icon: Activity,
                  },
                  {
                    name: "2. Validate Lambda",
                    sub: `Loads ${totalGuests} guests & rules from DynamoDB`,
                    ms: activeJob?.timingsMs.validate,
                    icon: CheckCircle2,
                  },
                  {
                    name:
                      activeJob?.mode === "LATE_RSVP"
                        ? "3. OR-Tools Quick Repair Lambda"
                        : "3. OR-Tools Multi-Strategy Lambda",
                    sub:
                      activeJob?.mode === "LATE_RSVP"
                        ? "Tries Quick Swap first, escalates only if >4 tables move"
                        : "Solves Warmth, Families & Balanced mix in parallel",
                    ms: activeJob?.timingsMs.solve,
                    icon: Cpu,
                  },
                  {
                    name: "4. Score & Save to DynamoDB",
                    sub: "Persists feasible layouts & move diffs for the UI",
                    ms: activeJob?.timingsMs.evaluate,
                    icon: Database,
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  const pctBar =
                    typeof step.ms === "number"
                      ? Math.max(4, Math.round((step.ms / totalMs) * 100))
                      : 0;
                  return (
                    <div
                      key={step.name}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isPolling
                                ? "text-[#c27d18] animate-pulse"
                                : "text-[#047857]"
                            }`}
                          />
                          <span className="font-semibold text-[#0d2824] truncate">
                            {step.name}
                          </span>
                        </div>
                        {typeof step.ms === "number" && (
                          <span className="font-mono text-[11px] font-bold text-[#0d2824] shrink-0">
                            {step.ms}ms
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--ink-secondary)] pl-6">
                        {step.sub}
                      </p>
                      {typeof step.ms === "number" && (
                        <div className="ml-6 h-1 rounded-full bg-[#ece6da] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#047857] transition-all duration-300"
                            style={{ width: `${pctBar}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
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
