import type { RsvpPatchRequest, SeatingJob, ShaadiEvent } from "./contracts";

export interface ChaosPreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  buildPayload: (event: ShaadiEvent, activeJob: SeatingJob) => RsvpPatchRequest;
}

export function nextPartyId(event: ShaadiEvent, offset: number = 0): string {
  const maxNum = event.parties.reduce((max, p) => {
    const match = /^P(\d+)$/.exec(p.partyId);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 105);
  return `P${maxNum + 1 + offset}`;
}

export const CHAOS_PRESETS: ChaosPreset[] = [
  {
    id: "chacha-late-feud",
    title: "Chacha's +4 Late Guests + Uncle Feud",
    subtitle:
      "Adds 4 extended-family guests (1 elder) at the last minute plus a newly discovered feud with Bride's Parents.",
    badge: "FAST_LOCAL_PATCH",
    buildPayload: (event, activeJob) => {
      const newId = nextPartyId(event);
      const conflictTarget =
        event.parties.find((p) => p.partyId === "P004")?.partyId ??
        event.parties[0]?.partyId;
      return {
        baseJobId: activeJob.jobId,
        addedParties: [
          {
            partyId: newId,
            name: "Chacha's Late Guests",
            size: 4,
            elders: 1,
            wheelchairs: 0,
            group: "GROOM_EXTENDED",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
        newConflicts: conflictTarget ? [[conflictTarget, newId]] : [],
      };
    },
  },
  {
    id: "sudden-wheelchair",
    title: "Sudden Wheelchair Need",
    subtitle:
      "Upgrades an already-seated non-accessible party to require 1 wheelchair (+1 wide-aisle buffer seat).",
    badge: "Accessibility Relocation",
    buildPayload: (event, activeJob) => {
      const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
      const activePlan =
        activeJob.candidates[activeJob.selectedStrategy] ??
        Object.values(activeJob.candidates)[0];
      const assignments = activePlan?.assignments ?? {};

      const target =
        event.parties.find((p) => {
          if (p.wheelchairs > 0 || p.pinnedTableId) return false;
          const tid = assignments[p.partyId];
          const table = tid ? tablesById.get(tid) : undefined;
          return Boolean(table && !table.wheelchairAccessible);
        }) ??
        event.parties.find((p) => p.wheelchairs === 0 && !p.pinnedTableId) ??
        event.parties[0];

      return {
        baseJobId: activeJob.jobId,
        updatedParties: [
          {
            partyId: target.partyId,
            wheelchairs: 1,
          },
        ],
      };
    },
  },
  {
    id: "multi-family-escalation",
    title: "Multi-Family Overflow Escalation",
    subtitle:
      "Drops 3 late parties (+11 guests, 1 wheelchair) and 2 conflicting feuds at once to trigger Step Functions escalation.",
    badge: "Escalation Test",
    buildPayload: (event, activeJob) => {
      const id1 = nextPartyId(event, 0);
      const id2 = nextPartyId(event, 1);
      const id3 = nextPartyId(event, 2);
      const pA =
        event.parties.find((p) => p.partyId === "P010")?.partyId ??
        event.parties[0]?.partyId;
      const pB =
        event.parties.find((p) => p.partyId === "P020")?.partyId ??
        event.parties[1]?.partyId;

      return {
        baseJobId: activeJob.jobId,
        addedParties: [
          {
            partyId: id1,
            name: "Bhopal Mausi & Kids",
            size: 4,
            elders: 1,
            wheelchairs: 0,
            group: "BRIDE_EXTENDED",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
          {
            partyId: id2,
            name: "Dadi's College Friends",
            size: 4,
            elders: 2,
            wheelchairs: 1,
            group: "VIP_FAMILY",
            vip: true,
            mustAvoid: [],
            pinnedTableId: null,
          },
          {
            partyId: id3,
            name: "Bangalore Tech Squad",
            size: 3,
            elders: 0,
            wheelchairs: 0,
            group: "GROOM_FRIENDS",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
        newConflicts: [
          ...(pA ? ([[pA, id1]] as [string, string][]) : []),
          ...(pB ? ([[pB, id3]] as [string, string][]) : []),
        ],
      };
    },
  },
];
