"use client";

import React from "react";
import type {
  ResolverEventView,
  SeatingPlanView,
  WalkInView,
} from "@/lib/resolverTypes";

interface GroupChatPdfSheetProps {
  event: ResolverEventView | null;
  plan: SeatingPlanView | null;
  lastWalkIn: WalkInView | null;
}

export function GroupChatPdfSheet({
  event,
  plan,
  lastWalkIn,
}: GroupChatPdfSheetProps) {
  if (!event || !plan) return null;

  const kpi = plan.explainability;

  return (
    <section
      aria-label="Printable Wedding Seating Plan PDF"
      className="hidden print:block w-full bg-white text-[#131a18] p-2 space-y-4"
    >
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-[#0d2824] pb-3">
        <div>
          <h1 className="text-xl font-bold text-[#0d2824]">{event.name}</h1>
          <p className="text-xs text-[#535c57] mt-0.5">
            Revised Seating Plan · Plan v{plan.version} ({plan.status}) · Ready to share in wedding group chat
          </p>
        </div>
        <div className="text-right text-[11px] text-[#535c57] tabular-nums">
          <div>
            Guests Seated: <strong className="text-[#0d2824]">{kpi.total_confirmed_guests}</strong>
          </div>
          <div>
            Conflicts: <strong className="text-[#047857]">{kpi.conflict_violations}</strong> ·
            Families Together:{" "}
            <strong className="text-[#0d2824]">{kpi.families_kept_together_pct}%</strong>
          </div>
          <div>
            Wheelchairs: <strong className="text-[#047857]">{kpi.wheelchair_compliance_pct}%</strong>{" "}
            · VIP Stage View:{" "}
            <strong className="text-[#0d2824]">{kpi.vip_unobstructed_stage_pct}%</strong>
          </div>
        </div>
      </div>

      {/* Latest Walk-In Highlight Banner */}
      {lastWalkIn && (
        <div className="rounded-lg border border-[#047857] bg-[#ecfdf5] px-3 py-2 text-xs">
          <div className="font-bold text-[#047857]">
            Latest Update: {lastWalkIn.full_name} → Table {lastWalkIn.assigned_table_code} (Chair #
            {lastWalkIn.seat_index})
          </div>
          <div className="text-[11px] text-[#065f46] mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              Displaced guests: <strong>{lastWalkIn.displaced_guests}</strong>
            </span>
            {lastWalkIn.is_wheelchair && (
              <span>
                <strong>Paraplegic / Wheelchair</strong> (WC Clear · 2 slots)
              </span>
            )}
            {typeof lastWalkIn.age === "number" && (
              <span>
                Age <strong>{lastWalkIn.age}</strong>
                {lastWalkIn.is_elderly ? " (Elder Quiet Zone)" : ""}
              </span>
            )}
            {lastWalkIn.avoided_guest_names &&
              lastWalkIn.avoided_guest_names.length > 0 && (
                <span>
                  Kept apart from:{" "}
                  <strong>{lastWalkIn.avoided_guest_names.join(", ")}</strong>
                </span>
              )}
          </div>
          {lastWalkIn.description && (
            <div className="text-[10.5px] italic text-[#065f46] mt-0.5">
              Note: {lastWalkIn.description}
            </div>
          )}
        </div>
      )}

      {/* Table-by-Table Card Grid */}
      <div className="grid grid-cols-3 gap-3">
        {plan.tables.map((tbl) => (
          <div
            key={tbl.table_id}
            className="break-inside-avoid rounded-lg border border-[#c5baa8] p-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between border-b border-[#dcd4c6] pb-1 mb-1.5">
              <div className="font-bold text-[#0d2824]">
                Table {tbl.table_code}
              </div>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="font-mono text-[#535c57]">
                  {tbl.used_seat_weight}/{tbl.capacity}
                </span>
                {tbl.wheelchair_accessible && (
                  <span className="rounded bg-[#e8f7f0] px-1.5 py-0.5 font-semibold text-[#047857]">
                    WC
                  </span>
                )}
              </div>
            </div>

            {tbl.guests.length === 0 ? (
              <div className="text-[10.5px] italic text-[#535c57]">
                Open buffer seats
              </div>
            ) : (
              <ul className="space-y-1">
                {tbl.guests.map((g) => {
                  const isNewWalkIn = g.rsvp_status === "WALK_IN";
                  return (
                    <li
                      key={g.guest_id}
                      className={`flex items-start justify-between gap-1 rounded px-1 py-0.5 ${
                        isNewWalkIn ? "bg-[#fef5e2] font-semibold" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[#131a18]">
                          #{g.seat_index} {g.full_name}
                        </div>
                        <div className="text-[9.5px] text-[#535c57] truncate">
                          {g.family_name ?? "Guest"}
                          {g.side ? ` · ${g.side}` : ""}
                          {typeof g.age === "number" ? ` · Age ${g.age}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end gap-0.5 shrink-0 text-[9px]">
                        {isNewWalkIn && (
                          <span className="rounded bg-[#c27d18] px-1 py-0.5 font-bold text-white">
                            NEW
                          </span>
                        )}
                        {g.is_wheelchair && (
                          <span className="rounded bg-[#047857] px-1 py-0.5 font-semibold text-white">
                            WC
                          </span>
                        )}
                        {g.is_elderly && (
                          <span className="rounded bg-[#ece6da] px-1 py-0.5 font-semibold text-[#0d2824]">
                            Elder
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-[#dcd4c6] pt-2 text-[10px] text-[#535c57] flex items-center justify-between">
        <span>Generated by Shaadi Seating Studio (Conflict-Free Seating Plan)</span>
        <span>Save as PDF from Print dialog to share directly on WhatsApp / group chat</span>
      </div>
    </section>
  );
}
