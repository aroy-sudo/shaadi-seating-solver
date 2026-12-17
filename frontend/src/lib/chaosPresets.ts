import type {
  Party,
  RsvpPatchRequest,
  SeatingJob,
  ShaadiEvent,
} from "./contracts";
import { resolveCandidatePlan } from "./seatingUtils";

export interface ChaosPreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  buildPayload: (
    event: ShaadiEvent,
    activeJob: SeatingJob,
    preferredStrategy?: string
  ) => RsvpPatchRequest;
}

export function nextPartyId(event: ShaadiEvent, offset: number = 0): string {
  const maxNum = event.parties.reduce((max, p) => {
    const match = /^P(\d+)$/.exec(p.partyId);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 105);
  return `P${maxNum + 1 + offset}`;
}

function findNonAccessibleSeatedParties(
  event: ShaadiEvent,
  activeJob: SeatingJob,
  preferredStrategy?: string
): { nonAccessible: Party[]; assignments: Record<string, string> } {
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const plan = resolveCandidatePlan(activeJob, preferredStrategy);
  const assignments = plan?.assignments ?? {};
  const nonAccessible = event.parties.filter((p) => {
    if (p.wheelchairs > 0 || p.pinnedTableId) return false;
    const tid = assignments[p.partyId];
    const table = tid ? tablesById.get(tid) : undefined;
    return Boolean(table && !table.wheelchairAccessible);
  });
  return { nonAccessible, assignments };
}

export const CHAOS_PRESETS: ChaosPreset[] = [
  {
    id: "chacha-late-feud",
    title: "Chacha's +4 Late Guests + Uncle Feud",
    subtitle:
      "Adds 4 extended-family guests (1 elder) at the last minute plus a newly discovered feud with a VIP table.",
    badge: "FAST_LOCAL_PATCH",
    buildPayload: (event, activeJob) => {
      const newId = nextPartyId(event);
      const conflictTarget =
        event.parties.find((p) => p.vip && p.pinnedTableId)?.partyId ??
        event.parties.find((p) => p.vip)?.partyId ??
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
      "Upgrades an already-seated non-accessible party to require 1 Wheelchair Buffer (+1 wide-aisle seat), sparking clean swaps.",
    badge: "2-Table Swap Proof",
    buildPayload: (event, activeJob, preferredStrategy) => {
      const { nonAccessible } = findNonAccessibleSeatedParties(
        event,
        activeJob,
        preferredStrategy
      );
      const target =
        nonAccessible[0] ??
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
      "Drops 4 late parties (+16 guests, 1 Wheelchair Buffer) and cross-table feuds to trigger FULL_MIN_DISRUPTION escalation.",
    badge: "Escalation Test",
    buildPayload: (event, activeJob, preferredStrategy) => {
      const id1 = nextPartyId(event, 0);
      const id2 = nextPartyId(event, 1);
      const id3 = nextPartyId(event, 2);
      const id4 = nextPartyId(event, 3);
      const { nonAccessible, assignments } = findNonAccessibleSeatedParties(
        event,
        activeJob,
        preferredStrategy
      );
      const nonAccessibleTargets = nonAccessible.slice(0, 3);

      // Force same-table roommates into new feuds so multiple tables reshuffle and trigger >4 moves
      const tableOccupants = new Map<string, string[]>();
      for (const p of event.parties) {
        if (p.pinnedTableId) continue;
        const tid = assignments[p.partyId];
        if (!tid) continue;
        const list = tableOccupants.get(tid) ?? [];
        list.push(p.partyId);
        tableOccupants.set(tid, list);
      }
      const sameTableFeuds: [string, string][] = [];
      for (const members of tableOccupants.values()) {
        if (members.length >= 2 && sameTableFeuds.length < 4) {
          sameTableFeuds.push([members[0], members[1]]);
        }
      }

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
            size: 4,
            elders: 0,
            wheelchairs: 0,
            group: "GROOM_FRIENDS",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
          {
            partyId: id4,
            name: "Pune Cousins Carpool",
            size: 4,
            elders: 0,
            wheelchairs: 0,
            group: "BRIDE_FRIENDS",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
        updatedParties: nonAccessibleTargets.map((p) => ({
          partyId: p.partyId,
          wheelchairs: 1,
        })),
        newConflicts: sameTableFeuds,
      };
    },
  },
];
