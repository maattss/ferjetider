import type { JSX } from "react";
import { useState, type ReactNode } from "react";
import { CardHead, LoadError } from "@/components/CardParts";
import { CrossingTrack } from "@/components/Ferry";
import { DepartureList } from "@/components/DepartureList";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/Icons";
import type { TravelDirectionRoute } from "@/config/routes";
import type { UseDeparturesResult } from "@/hooks/useDepartures";
import { countdownParts, DELAY_THRESHOLD_MINUTES } from "@/lib/departures";
import { formatOsloTime } from "@/lib/time";
import { departureId } from "@/lib/trip";
import type { Departure } from "@/types/departures";

const LIST_ROWS = 5;
/** Rows kept above the gap when the chosen sailing is far down. */
const LEAD_ROWS = 2;
/** Earlier sailings revealed per tap, leaving the next one in view at first. */
const EARLIER_STEP = LIST_ROWS - 1;

interface DeparturePanelProps {
  route: TravelDirectionRoute;
  query: UseDeparturesResult;
  departures: Departure[];
  /** Sailings that already left but can still carry the plan, oldest first. */
  earlier: Departure[];
  now: Date;
  /** The ferry the plan is built on: the one picked, else the next one. */
  target: Departure | undefined;
  chosenId: string | null;
  onSelect: (departure: Departure) => void;
  onReset?: () => void;
}

function crossingProgress(departure: Departure, now: Date): number {
  const start = new Date(departure.departureTimeIso).getTime();
  const end = new Date(departure.arrivalTimeIso).getTime();
  return end > start ? (now.getTime() - start) / (end - start) : 1;
}

function Countdown({
  target,
  now,
  action,
}: {
  target: Departure;
  now: Date;
  action?: ReactNode;
}): JSX.Element {
  const diffMs = new Date(target.departureTimeIso).getTime() - now.getTime();
  const { minutes, seconds } = countdownParts(diffMs);
  const hours = Math.floor(minutes / 60);
  const isDelayed = target.delayMinutes >= DELAY_THRESHOLD_MINUTES;

  return (
    <div className={`hero ${diffMs < 90_000 ? "imminent" : ""}`}>
      <div className="hero-figure">
        <span className="hero-num tabular">
          {hours > 0 ? (
            <>
              {hours}
              <span className="hero-unit">t</span> {String(minutes % 60).padStart(2, "0")}
            </>
          ) : (
            minutes
          )}
        </span>
        <span className="hero-unit">min</span>
        {hours === 0 && minutes < 10 && (
          <span className="hero-secs tabular">:{String(seconds).padStart(2, "0")}</span>
        )}
      </div>
      <div className="hero-sub">
        <span className="hero-note">
          går <span className="tabular strong">{target.displayTime}</span>
          {isDelayed && (
            <span className="warn-text">
              {" "}
              · {target.delayMinutes} min forsinket (rute {formatOsloTime(target.aimedDepartureTimeIso)})
            </span>
          )}
          {!target.realtime && <span className="tag plain"> rutetid</span>}
        </span>
        {action}
      </div>
    </div>
  );
}

/** On board: how long until the ferry lands. After that, the drive is on. */
function Underway({
  target,
  now,
  action,
}: {
  target: Departure;
  now: Date;
  action?: ReactNode;
}): JSX.Element {
  const leftMs = new Date(target.arrivalTimeIso).getTime() - now.getTime();
  return (
    <div className="hero underway">
      <div className="hero-figure">
        {leftMs > 0 ? (
          <>
            <span className="hero-num tabular">{Math.ceil(leftMs / 60_000)}</span>
            <span className="hero-unit">min igjen</span>
          </>
        ) : (
          <span className="hero-num">Underveis</span>
        )}
      </div>
      <div className="hero-sub">
        <span className="hero-note">
          gikk <span className="tabular">{target.displayTime}</span> · fremme ca.{" "}
          <span className="tabular strong">{formatOsloTime(target.arrivalTimeIso)}</span>
        </span>
        {action}
      </div>
      <CrossingTrack progress={crossingProgress(target, now)} />
    </div>
  );
}

export function DeparturePanel({
  route,
  query,
  departures,
  earlier,
  now,
  target,
  chosenId,
  onSelect,
  onReset,
}: DeparturePanelProps): JSX.Element {
  const { error, isLoading } = query;
  // How many earlier sailings are paged in above the next one; 0 is the
  // default view. Clamped since earlier ones age out while browsing.
  const [earlierShown, setEarlierShown] = useState(0);
  const shown = Math.min(earlierShown, earlier.length);
  const targetSailed =
    target !== undefined && new Date(target.departureTimeIso).getTime() < now.getTime();

  // Keep the chosen sailing on screen without listing every sailing before
  // it: with 15-minute headways it can be a dozen rows down.
  const markedIndex = chosenId
    ? departures.findIndex((d) => departureId(d) === chosenId)
    : -1;
  const isFarDown = shown === 0 && markedIndex >= LIST_ROWS;
  const rows =
    shown > 0
      ? [...earlier.slice(earlier.length - shown), ...departures].slice(0, LIST_ROWS)
      : isFarDown
        ? [...departures.slice(0, LEAD_ROWS), ...departures.slice(markedIndex, markedIndex + 2)]
        : departures.slice(0, LIST_ROWS);
  const gap = isFarDown ? { afterIndex: LEAD_ROWS - 1, skipped: markedIndex - LEAD_ROWS } : null;

  const reset = onReset && (
    <button type="button" className="pill-button" onClick={onReset}>
      Nullstill
    </button>
  );

  return (
    <section className="card">
      <CardHead
        route={route}
        step="Første ferje"
        query={query}
      />

      {target && !targetSailed ? (
        <Countdown target={target} now={now} action={reset} />
      ) : target ? (
        <Underway target={target} now={now} action={reset} />
      ) : error !== null && !isLoading ? (
        <LoadError query={query} />
      ) : (
        <div className="hero">
          <div className="hero-sub">
            {isLoading
              ? "Henter avganger…"
              : departures.length > 0
                ? "Alle kjente avganger er innstilt"
                : "Ingen planlagte avganger"}
          </div>
        </div>
      )}

      {(earlier.length > 0 || shown > 0) && (
        <div className="list-nav">
          <button
            type="button"
            className="list-nav-button"
            disabled={shown >= earlier.length}
            onClick={() => setEarlierShown(Math.min(earlier.length, shown + EARLIER_STEP))}
          >
            <ChevronUpIcon />
            Tidligere
          </button>
          {shown > 0 && (
            <button
              type="button"
              className="list-nav-button"
              onClick={() => setEarlierShown(0)}
            >
              Neste ferje
              <ChevronDownIcon />
            </button>
          )}
        </div>
      )}

      <DepartureList
        departures={rows}
        isLoading={isLoading && !target}
        now={now}
        chosenId={chosenId}
        onSelect={onSelect}
        gap={gap}
      />
    </section>
  );
}
