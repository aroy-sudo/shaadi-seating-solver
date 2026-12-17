"use client";

import React, { useState } from "react";
import {
  Activity,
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

export default function StrategiesPage() {
  const {
    event,
    activeJob,
    activePlan,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runSolve,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  // Raw weight sliders (normalized on submit)
  const [warmthWeight, setWarmthWeight] = useState(40);
  const [familyWeight, setFamilyWeight] = useState(40);
  const [vipWeight, setVipWeight] = useState(20);

  if (!event) return null;

  const candidates = activeJob ? Object.values(activeJob.candidates) : [];
  const rawTotal = warmthWeight + familyWeight + vipWeight;
  const normWarmth =
    rawTotal === 0 ? 0.34 : Number((warmthWeight / rawTotal).toFixed(2));
  const normFamily =
    rawTotal === 0 ? 0.33 : Number((familyWeight / rawTotal).toFixed(2));
  const normVip =
    rawTotal === 0
      ? 0.33
      : Math.max(0, Number((1 - normWarmth - normFamily).toFixed(2)));

  const handleSolveWithWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSolve({
      warmth: normWarmth,
      family: normFamily,
      vip: Math.max(0, normVip),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-stone-900">
          Strategy Lab &amp; AWS Step Functions Telemetry
        </h1>
        <p className="text-xs sm:text-sm text-stone-600">
          Compare competing multi-strategy OR-Tools candidate plans, tune custom
          priority weights, and inspect AWS Step Functions pipeline timings.
        </p>
      </div>

      {/* Section 1: Side-by-Side Candidate Comparison Cards */}
      {candidates.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                className={`rounded-2xl border bg-white p-4 shadow-sm flex flex-col justify-between gap-4 transition-all ${
                  isSelected
                    ? "border-stone-900 ring-2 ring-stone-900/10"
                    : "border-stone-200"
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
                      <div className="text-[10px] uppercase text-stone-500">
                        Score
                      </div>
                      <div className="font-mono text-xl font-bold text-stone-900">
                        {plan.score}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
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
                            className={`h-full rounded-full ${row.bar}`}
                            style={{ width: `${Math.min(100, row.val)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStrategy(plan.strategy)}
                  className={`w-full rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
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
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
          No candidate plans yet. Use custom weights below or click{" "}
          <strong>Run Initial Solve</strong> above to generate multi-strategy
          plans.
        </div>
      )}

      {/* Section 2: Custom Weights + AWS Pipeline Left, Live Floorplan Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* Custom Solver Weights */}
          <form
            onSubmit={handleSolveWithWeights}
            className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-stone-900">
                Custom Objective Weights (<code>POST /solve</code>)
              </h2>
            </div>
            <p className="text-xs text-stone-600">
              Tune relative soft-goal priorities and launch a new Step Functions
              solve job.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-medium text-stone-700">
                    Elder Warmth &amp; Anti-Draught
                  </span>
                  <span className="font-mono font-semibold text-amber-700">
                    {Math.round(normWarmth * 100)}%
                  </span>
                </div>
                <input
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
                  <span className="font-medium text-stone-700">
                    Family &amp; Group Cohesion
                  </span>
                  <span className="font-mono font-semibold text-sky-700">
                    {Math.round(normFamily * 100)}%
                  </span>
                </div>
                <input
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
                  <span className="font-medium text-stone-700">
                    VIP Stage Proximity
                  </span>
                  <span className="font-mono font-semibold text-rose-700">
                    {Math.max(0, Math.round(normVip * 100))}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vipWeight}
                  onChange={(e) => setVipWeight(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isPolling}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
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
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Workflow className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-stone-900">
                AWS Step Functions Pipeline
              </h2>
            </div>

            <div className="space-y-2 text-xs">
              {[
                {
                  name: "1. API Gateway → Claim-Check Start",
                  sub: "202 Accepted · passes lightweight { eventId, jobId, mode }",
                  ms: null,
                  icon: Activity,
                },
                {
                  name: "2. Validate Lambda (Python 3.12)",
                  sub: "Loads 400-guest payload from DynamoDB ShaadiEvents",
                  ms: activeJob?.timingsMs.validate,
                  icon: CheckCircle2,
                },
                {
                  name: "3. OR-Tools CP-SAT Multi-Solve Lambda",
                  sub: "Parallel WARMTH_FIRST, FAMILY_FIRST & BALANCED runs",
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
                    className="rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2 flex items-center justify-between gap-2"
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
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Job Explanations
                </div>
                <ul className="space-y-1 text-xs text-stone-700">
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
            changeDiff={activeJob?.changeDiff}
          />
        </div>
      </div>
    </div>
  );
}
