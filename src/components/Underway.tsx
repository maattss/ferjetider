import type { JSX, ReactNode } from "react";
import { CrossingTrack } from "@/components/Ferry";
import type { Departure } from "@/types/departures";

/** On board: how long until the ferry lands, and where it is on the way. */
export function Underway({
  departure,
  now,
  landedLabel,
  note,
  action,
}: {
  departure: Departure;
  now: Date;
  /** Takes the countdown's place once the ferry has landed. */
  landedLabel: string;
  note: ReactNode;
  action?: ReactNode;
}): JSX.Element {
  const start = new Date(departure.departureTimeIso).getTime();
  const end = new Date(departure.arrivalTimeIso).getTime();
  const leftMs = end - now.getTime();

  return (
    <div className="hero underway">
      <div className="hero-figure">
        {leftMs > 0 ? (
          <>
            <span className="hero-num tabular">{Math.ceil(leftMs / 60_000)}</span>
            <span className="hero-unit">min igjen</span>
          </>
        ) : (
          <span className="hero-num">{landedLabel}</span>
        )}
      </div>
      <div className="hero-sub">
        <span className="hero-note">{note}</span>
        {action}
      </div>
      <CrossingTrack progress={end > start ? (now.getTime() - start) / (end - start) : 1} />
    </div>
  );
}
