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

export default function StrategiesPage() {
  const {
    event,
    activeJob,
    activePlan,
    lastAddedPartyIds,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runSolve,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  const [warmthWeight, setWarmthWeight] = useState(40);
  const [familyWeight, setFamilyWeight] = useState(40);
  const [vipWeight, setVipWeight] = useState(20);

  if (!event) return null;

  const totalGuests = event.parties.reduce((s, p) => s + p.size, 0);
  const candidates = activeJob ? Object.values(activeJob.candidates) : [];
  const rawTotal = warmthWeight + familyWeight + vipWeight;

  const normWarmth =
    rawTotal > 0 ? Number((warmthWeight / rawTotal).toFixed(3)) : 0;
  const normFamily =
    rawTotal > 0 ? Number((familyWeight / rawTotal).toFixed(3)) : 0;
  const normVip =
    rawTotal > 0 ? Number((vipWeight / rawTotal).toFixed(3)) : 0;

  const pctWarmth =
    rawTotal > 0 ? Math.round((warmthWeight / rawTotal) * 100) : 0;
  const pctFamily =
    rawTotal > 0 ? Math.round((familyWeight / rawTotal) * 100) : 0;
  const pctVip = rawTotal > 0 ? Math.max(0, 100 - pctWarmth - pctFamily) : 0;

  const handleSolveWithWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawTotal <= 0) return;
    await runSolve({
      warmth: normWarmth,
      family: normFamily,
      vip: normVip,
    });
  };

  const gridColsClass =
    candidates.length === 2
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 md:grid-cols-3";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-stone-900">
            Strategy Lab &amp; AWS Step Functions Telemetry
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 max-w-2xl">
            Compare competing multi-strategy OR-Tools candidate plans, tune
            custom priority weights, and inspect AWS Step Functions pipeline
            timings.
          </p>
        </div>
        {selectedTableId && (
          <Link
            href={`/?table=${encodeURIComponent(selectedTableId)}`}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <span>Inspect {selectedTableId} on Hall</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Section 1: Side-by-Side Candidate Comparison Cards */}
      {candidates.length > 0 ? (
        <div className={`grid ${gridColsClass} gap-4`}>
          {candidates.map((plan) => {
            const meta = STRATEGY_META[plan.strategy];
            const isSelected = selectedStrategy === plan.strategy;
            const rows = [
              {
                label: "Elders in Warm Zone",
                val: plan.metrics.eldersInWarmZonePct,
                bar: "bg-amber-500",
              },
              {
                label: "Wheelchair Compliance",
                val: plan.metrics.wheelchairCompliancePct,
                bar: "bg-emerald-600",
              },
              {
                label: "Feuds Separated",
                val: plan.metrics.feudsSeparatedPct,
                bar: "bg-stone-800",
              },
              {
                label: "Family Cohesion",
                val: plan.metrics.familyCohesionPct,
                bar: "bg-sky-600",
              },
            ];

            return (
              <div
                key={plan.strategy}
                className={`rounded-2xl border bg-white p-4 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? "border-stone-900 ring-2 ring-stone-900/10"
                    : "border-[var(--border-subtle)]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 mb-1">
                        {meta?.badge ?? plan.strategy}
                      </span>
                      <h2 className="text-sm font-bold text-stone-900">
                        {meta?.title ?? plan.strategy}
                      </h2>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {meta?.subtitle}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-stone-500">Score</div>
                      <div className="font-mono tabular-nums text-xl font-bold text-stone-900">
                        {plan.score}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 tabular-nums">
                    {rows.map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-stone-600">{row.label}</span>
                          <span className="font-mono font-semibold text-stone-900">
                            {row.val}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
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
                  className={`tactile-btn w-full rounded-xl px-3 py-2 text-xs font-semibold ${
                    isSelected
                      ? "bg-stone-900 text-white"
                      : "border border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  {isSelected ? "Active on Hall Preview" : "Preview This Plan"}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 text-center text-xs text-stone-500">
          No candidate plans yet. Tune custom weights below or click{" "}
          <strong>Run Initial Solve</strong> above to generate multi-strategy
          plans.
        </div>
      )}

      {/* Section 2: Custom Weights + AWS Pipeline Left, Live Floorplan Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleSolveWithWeights}
            className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-stone-900">
                Custom Objective Weights (<code>POST /solve</code>)
              </h2>
            </div>
            <p className="text-xs text-stone-600">
              Pick a preset or drag sliders to prioritize soft goals and launch
              a fresh Step Functions solve job.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {WEIGHT_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setWarmthWeight(preset.w);
                    setFamilyWeight(preset.f);
                    setVipWeight(preset.v);
                  }}
                  className="tactile-btn rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-amber-50 hover:border-amber-300"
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
                    className="font-medium text-stone-700"
                  >
                    Elder Warmth &amp; Anti-Draught
                  </label>
                  <span className="font-mono font-semibold text-amber-700">
                    {pctWarmth}%
                  </span>
                </div>
                <input
                  id="weight-warmth"
                  type="range"
                  min={0}
                  max={100}
                  value={warmthWeight}
                  onChange={(e) => setWarmthWeight(Number(e.target.value))}
                  className="w-full accent-amber-600"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label
                    htmlFor="weight-family"
                    className="font-medium text-stone-700"
                  >
                    Family &amp; Group Cohesion
                  </label>
                  <span className="font-mono font-semibold text-sky-700">
                    {pctFamily}%
                  </span>
                </div>
                <input
                  id="weight-family"
                  type="range"
                  min={0}
                  max={100}
                  value={familyWeight}
                  onChange={(e) => setFamilyWeight(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label
                    htmlFor="weight-vip"
                    className="font-medium text-stone-700"
                  >
                    VIP Stage Proximity
                  </label>
                  <span className="font-mono font-semibold text-rose-700">
                    {pctVip}%
                  </span>
                </div>
                <input
                  id="weight-vip"
                  type="range"
                  min={0}
                  max={100}
                  value={vipWeight}
                  onChange={(e) => setVipWeight(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>

            {rawTotal === 0 && (
              <p className="text-[11px] text-rose-700 font-medium">
                Set at least one objective weight above 0%.
              </p>
            )}

            <button
              type="submit"
              disabled={isPolling || rawTotal === 0}
              className="tactile-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isPolling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Fresh Solve with Custom Weights
            </button>
          </form>

          {/* AWS Step Functions Claim-Check Pipeline Visualizer */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Workflow className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-stone-900">
                AWS Step Functions Pipeline
              </h2>
            </div>

            <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 overflow-hidden text-xs tabular-nums">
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
                    className="bg-white px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Icon className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 truncate">
                          {step.name}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {step.sub}
                        </div>
                      </div>
                    </div>
                    {typeof step.ms === "number" && (
                      <span className="font-mono text-[11px] font-semibold text-stone-800 shrink-0">
                        {step.ms}ms
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {activeJob && activeJob.explanations.length > 0 && (
              <div className="pt-2 border-t border-stone-200/80 space-y-1">
                <div className="text-xs font-semibold text-stone-700">
                  Job explanations
                </div>
                <ul className="space-y-1 text-xs text-stone-600 leading-relaxed">
                  {activeJob.explanations.map((line, i) => (
                    <li key={i}>• {line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Floorplan Preview */}
        <div className="lg:col-span-7">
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
          />
        </div>
      </div>
    </div>
  );
}
