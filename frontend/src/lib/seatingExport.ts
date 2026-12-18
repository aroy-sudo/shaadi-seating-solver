import type { CandidatePlan, ShaadiEvent } from "./contracts";
import { exportSeatingCsv } from "./seatingUtils";

export function downloadSeatingCsv(
  event: ShaadiEvent,
  plan: CandidatePlan,
  strategy: string
): void {
  const csv = exportSeatingCsv(event, plan);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${event.eventId}-${strategy.toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
