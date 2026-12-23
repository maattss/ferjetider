import type { JSX } from "react";
import { useEffect } from "react";
import type { TravelDirectionConfig } from "@/config/routes";
import { DeparturePanel } from "@/components/DeparturePanel";
import { TripPlan } from "@/components/TripPlan";
import { useChosenFerry } from "@/hooks/useChosenFerry";
import { useDepartures } from "@/hooks/useDepartures";
import { useDriveMinutes } from "@/hooks/useDriveMinutes";
import { upcomingDepartures } from "@/lib/departures";
import {
  BOARDING_MARGIN_MS,
  departureId,
  nextSailing,
  planConnection,
  stillOnTheWay,
  tripEndMs,
} from "@/lib/trip";
import type { Departure } from "@/types/departures";

/**
 * How far back the first leg lists sailings that already left: the longest
 * crossing plus the drive, with room to spare. Older ones cannot change the plan.
 */
const EARLIER_MINUTES = 180;
/** Lets a picked second ferry survive a delay announced after it was picked. */
const PICK_GRACE_MS = 60 * 60_000;

interface TripViewProps {
  travelDirection: TravelDirectionConfig;
  now: Date;
  onUpdated?: (panelKey: string, updatedAt: string | null) => void;
}

export function TripView({
  travelDirection,
  now,
  onUpdated,
}: TripViewProps): JSX.Element {
  const [firstRoute, secondRoute] = travelDirection.routes;

  const firstQuery = useDepartures({
    routeKey: firstRoute.routeKey,
    directionKey: firstRoute.directionKey,
    // Three hours back at 15-minute headways, plus enough still to come for
    // the stored copy to last through a long stretch without coverage.
    limit: 30,
    back: EARLIER_MINUTES,
  });
  // The connection is often 3 hours out, more if a later first ferry is
  // chosen; at daytime 15-minute headways that is well past a dozen sailings.
  const secondQuery = useDepartures({
    routeKey: secondRoute.routeKey,
    directionKey: secondRoute.directionKey,
    limit: 30,
  });

  const firstUpdatedAt = firstQuery.data?.updatedAt ?? null;
  const secondUpdatedAt = secondQuery.data?.updatedAt ?? null;
  useEffect(() => {
    onUpdated?.(`${firstRoute.routeKey}-${firstRoute.directionKey}`, firstUpdatedAt);
  }, [onUpdated, firstRoute, firstUpdatedAt]);
  useEffect(() => {
    onUpdated?.(`${secondRoute.routeKey}-${secondRoute.directionKey}`, secondUpdatedAt);
  }, [onUpdated, secondRoute, secondUpdatedAt]);

  const { chosen, choose } = useChosenFerry(travelDirection.key, now);
  const { chosen: chosenSecond, choose: chooseSecond } = useChosenFerry(
    travelDirection.key,
    now,
    "second",
  );
  const { chosen: planned, choose: rememberPlanned } = useChosenFerry(
    travelDirection.key,
    now,
    "planned",
  );
  const { driveMinutes, changeDriveMinutes } = useDriveMinutes();
  const driveMs = driveMinutes * 60_000;

  const allFirstDepartures = firstQuery.data?.departures ?? [];
  const firstDepartures = upcomingDepartures(allFirstDepartures, now);
  // Sailings that left, for a driver who opens the page once already on board.
  const earlierDepartures = allFirstDepartures.filter(
    (d) => !firstDepartures.includes(d) && stillOnTheWay(d, now, driveMs),
  );
  const allSecondDepartures = secondQuery.data?.departures ?? [];
  const secondDepartures = upcomingDepartures(allSecondDepartures, now);

  // Prefer the live copy of the chosen sailing so a new delay shows up; once it
  // drops out of the feed the stored copy carries the plan.
  const liveChosen = chosen
    ? allFirstDepartures.find((d) => departureId(d) === departureId(chosen))
    : undefined;
  const chosenStillSails = chosen !== null && !(liveChosen?.cancelled ?? false);
  const first: Departure | undefined = chosenStillSails
    ? (liveChosen ?? chosen)
    : nextSailing(firstDepartures, now);

  const chosenSecondId = chosenSecond ? departureId(chosenSecond) : null;
  const connection = first
    ? planConnection(first, secondDepartures, driveMs, chosenSecondId)
    : null;
  // A pick that was cancelled or fell out of reach no longer carries the plan.
  const pickedId =
    connection?.second && departureId(connection.second) === chosenSecondId
      ? chosenSecondId
      : null;

  // Once the planned second ferry sails, the driver is taken to be on it until
  // they pick another. The feed drops it, so the stored copy carries it then.
  const livePlanned = planned
    ? (allSecondDepartures.find((d) => departureId(d) === departureId(planned)) ?? planned)
    : null;
  const aboard =
    chosenStillSails &&
    livePlanned !== null &&
    !livePlanned.cancelled &&
    new Date(livePlanned.departureTimeIso).getTime() <= now.getTime() &&
    (chosenSecondId === null || chosenSecondId === departureId(livePlanned))
      ? livePlanned
      : null;

  const second = aboard ?? connection?.second ?? null;
  const isPlanStored =
    planned !== null &&
    second !== null &&
    departureId(planned) === departureId(second) &&
    planned.departureTimeIso === second.departureTimeIso;
  // Keeps the stored trip in step with the plan, so it lasts to the end of the
  // drive even if the page is closed when the second ferry sails.
  useEffect(() => {
    if (!chosenStillSails || !first || !second || isPlanStored) {
      return;
    }
    const endMs = tripEndMs(second, travelDirection.destination.driveMinutes);
    rememberPlanned(second, endMs);
    choose(first, endMs);
  }, [chosenStillSails, first, second, isPlanStored, travelDirection, rememberPlanned, choose]);

  /** Keeps the first ferry until the end of the trip, however long the wait. */
  const keepFirst = (departure: Departure, drive: number, secondId: string | null) => {
    const plan = planConnection(departure, secondDepartures, drive, secondId);
    const atQuayMs =
      plan?.atSecondQuayMs ?? new Date(departure.arrivalTimeIso).getTime() + drive;
    const endMs = plan?.second
      ? tripEndMs(plan.second, travelDirection.destination.driveMinutes)
      : 0;
    choose(departure, Math.max(atQuayMs + BOARDING_MARGIN_MS, endMs));
  };

  const handleSelect = (departure: Departure) => {
    // Another first ferry is another trip; start from the suggestion again.
    chooseSecond(null);
    rememberPlanned(null);
    if (chosen && departureId(chosen) === departureId(departure)) {
      choose(null);
      return;
    }
    keepFirst(departure, driveMs, null);
  };

  const handlePick = (departure: Departure | null) => {
    if (departure) {
      const sailsMs = new Date(departure.departureTimeIso).getTime();
      chooseSecond(departure, sailsMs + PICK_GRACE_MS);
    } else {
      chooseSecond(null);
    }
    if (chosenStillSails && first) {
      keepFirst(first, driveMs, departure ? departureId(departure) : null);
    }
  };

  const handleDriveChange = (minutes: number) => {
    const next = changeDriveMinutes(minutes);
    if (chosenStillSails && first) {
      keepFirst(first, next * 60_000, chosenSecondId);
    }
  };

  return (
    <div className="board">
      <DeparturePanel
        key={travelDirection.key}
        route={firstRoute}
        query={firstQuery}
        departures={firstDepartures}
        earlier={earlierDepartures}
        now={now}
        target={first}
        chosenId={chosenStillSails && first ? departureId(first) : null}
        onSelect={handleSelect}
        onReset={chosenStillSails && first ? () => handleSelect(first) : undefined}
        isLegDone={aboard !== null}
      />
      <TripPlan
        route={secondRoute}
        destination={travelDirection.destination}
        query={secondQuery}
        departures={secondDepartures}
        connection={connection}
        aboard={aboard}
        now={now}
        driveMinutes={driveMinutes}
        onDriveChange={handleDriveChange}
        pickedId={pickedId}
        onPick={handlePick}
      />
    </div>
  );
}
