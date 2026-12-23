import { useCallback, useEffect, useState } from "react";
import type { TravelDirectionKey } from "@/config/routes";
import { readStorage, writeStorage } from "@/lib/storage";
import type { Departure } from "@/types/departures";

interface ChosenEnvelope {
  departure: Departure;
  expiresAtMs: number;
}

/** "planned" is the second ferry the plan last showed, picked or suggested. */
type Leg = "first" | "second" | "planned";

const KEY_NAMES: Record<Leg, string> = {
  first: "chosen",
  second: "chosenSecond",
  planned: "plannedSecond",
};

function storageKey(travelDirection: TravelDirectionKey, leg: Leg): string {
  return `ferjetider:${KEY_NAMES[leg]}:${travelDirection}`;
}

function load(key: string): ChosenEnvelope | null {
  const raw = readStorage(key);
  if (!raw) {
    return null;
  }
  try {
    const envelope = JSON.parse(raw) as ChosenEnvelope;
    if (!envelope.departure?.aimedDepartureTimeIso || !(envelope.expiresAtMs > Date.now())) {
      return null;
    }
    return envelope;
  } catch {
    return null;
  }
}

/**
 * The ferry the driver tapped on one leg. The first leg's is kept (and persisted, so a reload in the
 * car does not lose it) after that ferry sails, until they should have reached
 * the end of the trip.
 */
export function useChosenFerry(
  travelDirection: TravelDirectionKey,
  now: Date,
  leg: Leg = "first",
) {
  const key = storageKey(travelDirection, leg);
  const [chosen, setChosen] = useState<ChosenEnvelope | null>(() => load(key));

  const choose = useCallback(
    (departure: Departure | null, expiresAtMs = 0) => {
      const next = departure ? { departure, expiresAtMs } : null;
      setChosen(next);
      writeStorage(key, next ? JSON.stringify(next) : null);
    },
    [key],
  );

  const expired = chosen !== null && chosen.expiresAtMs <= now.getTime();

  // The expired choice is already hidden below; only storage needs clearing,
  // so a reload does not find it either.
  useEffect(() => {
    if (expired) {
      writeStorage(key, null);
    }
  }, [expired, key]);

  return { chosen: expired ? null : (chosen?.departure ?? null), choose };
}
