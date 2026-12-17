"use client";

import React, { useMemo } from "react";
import type { CandidatePlan, ShaadiEvent } from "@/lib/contracts";
import { partySeatCost } from "@/lib/seatingUtils";
import { buildTableSummaries } from "@/lib/theme";

export function PrintableTableCards({
  event,
  plan,
  strategy,
}: {
  event: ShaadiEvent;
  plan: CandidatePlan | null;
  strategy: string;
}) {
  const summaries = useMemo(() => {
    if (!plan) return [];
    const map = buildTableSummaries(
      event.tables,
      event.parties,
      plan.assignments
    );
    return event.tables.map((t) => map.get(t.tableId)!).filter(Boolean);
  }, [event, plan]);

  if (!plan) return null;

  return (
    <div className="hidden print:block p-6 space-y-4">
      <h1 className="text-xl font-bold">
        {event.name} — Coordinator Seating Cards ({strategy})
      </h1>
      <div className="grid grid-cols-3 gap-3">
        {summaries.map((s) => (
          <div
            key={s.table.tableId}
            className="border border-stone-300 rounded-lg p-2.5 text-xs break-inside-avoid"
          >
            <div className="flex justify-between font-bold border-b border-stone-200 pb-1 mb-1">
              <span>
                {s.table.label} ({s.table.tableId})
              </span>
              <span>
                {s.seatsUsed}/{s.table.capacity}
              </span>
            </div>
            <ul className="space-y-0.5 text-[11px]">
              {s.parties.map((p) => (
                <li key={p.partyId}>
                  • {p.name} ({partySeatCost(p)}s)
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
