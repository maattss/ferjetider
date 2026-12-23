import type { Departure } from "@/types/departures";

/** Be in the queue this long before the second ferry sails. */
export const BOARDING_MARGIN_MS = 5 * 60_000;
/** Below this much slack the plan flags the connection as tight. */
export const TIGHT_MARGIN_MS = 12 * 60_000;

/**
 * How far before the estimated arrival a sailing is still offered. Ferries run
 * late and drives go faster than estimated, so these are "maybe", not "no".
 */
export const MAYBE_WINDOW_MS = 30 * 60_000;

/** Whether you make a sailing: comfortably, barely, or only if things go well. */
export type ConnectionVerdict = "makes" | "tight" | "maybe";

export interface ConnectionOption {
  departure: Departure;
  /** Slack at the quay; negative when you arrive after it should have left. */
  marginMs: number;
  verdict: ConnectionVerdict;
}

export interface TripConnection {
  first: Departure;
  /** When the first ferry lands on the far side. */
  firstArrivalMs: number;
  /** When you reach the second ferry's quay after driving. */
  atSecondQuayMs: number;
  /** The picked sailing, else the first one you make; null when none is known. */
  second: Departure | null;
  /** Slack between reaching the quay and the second ferry sailing. */
  marginMs: number | null;
}

function time(iso: string): number {
  return new Date(iso).getTime();
}

/** The aimed time is stable across delay updates, so it identifies a sailing. */
export function departureId(departure: Departure): string {
  return departure.aimedDepartureTimeIso;
}

export function hasLanded(departure: Departure, now: Date): boolean {
  return time(departure.arrivalTimeIso) <= now.getTime();
}

/** When you reach the city at the end, after the drive from the second ferry. */
export function tripEndMs(second: Departure, driveMinutes: number): number {
  return time(second.arrivalTimeIso) + driveMinutes * 60_000;
}

/**
 * The next ferry you can still board. A sailing that just left stays in the
 * list for a moment, but someone on the quay needs the one after it.
 */
export function nextSailing(departures: Departure[], now: Date): Departure | undefined {
  return departures.find(
    (departure) => !departure.cancelled && time(departure.departureTimeIso) >= now.getTime(),
  );
}

/**
 * Whether a sailing that already left can still carry the plan: until you
 * should have reached the second quay, picking it says which ferry you make.
 */
export function stillOnTheWay(departure: Departure, now: Date, driveMs: number): boolean {
  const arrivalMs = time(departure.arrivalTimeIso);
  return !Number.isNaN(arrivalMs) && arrivalMs + driveMs + BOARDING_MARGIN_MS > now.getTime();
}

export function connectionVerdict(marginMs: number): ConnectionVerdict {
  if (marginMs < BOARDING_MARGIN_MS) {
    return "maybe";
  }
  return marginMs < TIGHT_MARGIN_MS ? "tight" : "makes";
}

/** Second-leg sailings worth considering, from the ones you might just make. */
export function connectionOptions(
  atSecondQuayMs: number,
  secondDepartures: Departure[],
): ConnectionOption[] {
  return secondDepartures
    .map((departure) => {
      const marginMs = time(departure.departureTimeIso) - atSecondQuayMs;
      return { departure, marginMs, verdict: connectionVerdict(marginMs) };
    })
    .filter((option) => option.marginMs >= -MAYBE_WINDOW_MS);
}

/** `pickedId` overrides the suggested second ferry while it is still an option. */
export function planConnection(
  first: Departure,
  secondDepartures: Departure[],
  driveMs: number,
  pickedId: string | null = null,
): TripConnection | null {
  const firstArrivalMs = time(first.arrivalTimeIso);
  if (Number.isNaN(firstArrivalMs)) {
    return null;
  }

  const atSecondQuayMs = firstArrivalMs + driveMs;
  const options = connectionOptions(atSecondQuayMs, secondDepartures).filter(
    (option) => !option.departure.cancelled,
  );
  const option =
    options.find(({ departure }) => departureId(departure) === pickedId) ??
    options.find(({ verdict }) => verdict !== "maybe");

  return {
    first,
    firstArrivalMs,
    atSecondQuayMs,
    second: option?.departure ?? null,
    marginMs: option?.marginMs ?? null,
  };
}
