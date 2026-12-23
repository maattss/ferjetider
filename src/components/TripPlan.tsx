import type { JSX } from "react";
import { CardHead, LoadError } from "@/components/CardParts";
import { DepartureList } from "@/components/DepartureList";
import { MinusIcon, PlusIcon } from "@/components/Icons";
import { Underway } from "@/components/Underway";
import type { TravelDirectionConfig, TravelDirectionRoute } from "@/config/routes";
import type { UseDeparturesResult } from "@/hooks/useDepartures";
import {
  DRIVE_STEP_MINUTES,
  MAX_DRIVE_MINUTES,
  MIN_DRIVE_MINUTES,
} from "@/hooks/useDriveMinutes";
import { DELAY_THRESHOLD_MINUTES } from "@/lib/departures";
import {
  connectionOptions,
  connectionVerdict,
  departureId,
  hasLanded,
  tripEndMs,
  type ConnectionOption,
  type ConnectionVerdict,
  type TripConnection,
} from "@/lib/trip";
import { formatOsloTime } from "@/lib/time";
import type { Departure } from "@/types/departures";

const LIST_ROWS = 5;

const VERDICT_LABEL: Record<ConnectionVerdict, string> = {
  makes: "du rekker",
  tight: "knapt",
  maybe: "usikkert",
};

interface TripPlanProps {
  route: TravelDirectionRoute;
  destination: TravelDirectionConfig["destination"];
  query: UseDeparturesResult;
  departures: Departure[];
  connection: TripConnection | null;
  /** The second ferry, once it has sailed with the driver on it. */
  aboard: Departure | null;
  now: Date;
  driveMinutes: number;
  onDriveChange: (minutes: number) => void;
  /** The second ferry the driver picked, when it is still an option. */
  pickedId: string | null;
  onPick: (departure: Departure | null) => void;
}

function marginLabel(marginMs: number): string {
  const minutes = Math.floor(marginMs / 60_000);
  return minutes >= 0 ? `${minutes} min margin` : `${-minutes} min for sent`;
}

/**
 * When you reach the city: that is the time you came for. When the ferry lands
 * only matters while you are on it.
 */
function ArrivalNote({
  departure,
  route,
  destination,
  showQuay = false,
}: {
  departure: Departure;
  route: TravelDirectionRoute;
  destination: TravelDirectionConfig["destination"];
  showQuay?: boolean;
}): JSX.Element {
  return (
    <>
      <span className="arrival-end">
        {destination.label} ca.{" "}
        <span className="tabular">{formatOsloTime(tripEndMs(departure, destination.driveMinutes))}</span>
      </span>
      {showQuay && (
        <span className="arrival-quay">
          {route.toLabel} ca.{" "}
          <span className="tabular">{formatOsloTime(departure.arrivalTimeIso)}</span>
        </span>
      )}
    </>
  );
}

/** The whole plan rests on this number, so the driver can set their own. */
function DriveTime({
  minutes,
  quayTime,
  onChange,
}: {
  minutes: number;
  quayTime: string;
  onChange: (minutes: number) => void;
}): JSX.Element {
  return (
    <div className="drive">
      <div className="drive-text">
        <span className="drive-label">Kjøretid</span>
        <span className="drive-quay">
          på kaia ca. <span className="tabular strong">{quayTime}</span>
        </span>
      </div>
      <div className="stepper" role="group" aria-label="Kjøretid mellom ferjene">
        <button
          type="button"
          aria-label={`${DRIVE_STEP_MINUTES} min kortere kjøretid`}
          disabled={minutes <= MIN_DRIVE_MINUTES}
          onClick={() => onChange(minutes - DRIVE_STEP_MINUTES)}
        >
          <MinusIcon size={22} />
        </button>
        <output className="tabular">{minutes} min</output>
        <button
          type="button"
          aria-label={`${DRIVE_STEP_MINUTES} min lengre kjøretid`}
          disabled={minutes >= MAX_DRIVE_MINUTES}
          onClick={() => onChange(minutes + DRIVE_STEP_MINUTES)}
        >
          <PlusIcon size={22} />
        </button>
      </div>
    </div>
  );
}

function OptionRow({
  option: { departure, marginMs, verdict },
  isPicked,
  onPick,
}: {
  option: ConnectionOption;
  isPicked: boolean;
  onPick: (departure: Departure | null) => void;
}): JSX.Element {
  const content = (
    <>
      <span className="row-mark" aria-hidden="true" />
      <span className="row-time tabular">{departure.displayTime}</span>
      <span className="row-tags">
        {departure.cancelled ? (
          <span className="tag err">Innstilt</span>
        ) : (
          <>
            <span className={`tag ${verdict}`}>{VERDICT_LABEL[verdict]}</span>
            {departure.delayMinutes >= DELAY_THRESHOLD_MINUTES && (
              <span className="tag warn">+{departure.delayMinutes} min</span>
            )}
            {!departure.realtime && <span className="tag plain option-source">rutetid</span>}
          </>
        )}
      </span>
      <span className="row-in tabular">{departure.cancelled ? "" : marginLabel(marginMs)}</span>
    </>
  );

  return (
    <li className={isPicked ? "is-chosen" : undefined}>
      {departure.cancelled ? (
        <div className="row cancelled">{content}</div>
      ) : (
        <button
          type="button"
          className={`row selectable ${isPicked ? "chosen" : ""}`}
          aria-pressed={isPicked}
          onClick={() => onPick(isPicked ? null : departure)}
        >
          {content}
        </button>
      )}
    </li>
  );
}

/**
 * The second leg, answered as "which ferry do I make?". The estimate can be
 * off, so the sailings just before the suggested one are offered too.
 */
export function TripPlan({
  route,
  destination,
  query,
  departures,
  connection,
  aboard,
  now,
  driveMinutes,
  onDriveChange,
  pickedId,
  onPick,
}: TripPlanProps): JSX.Element {
  const head = <CardHead route={route} step="Andre ferje" query={query} />;
  const hasFailed = query.error !== null && query.data === null && !query.isLoading;

  if (aboard) {
    return (
      <section className="card">
        {head}
        <Underway
          departure={aboard}
          now={now}
          landedLabel="Underveis"
          note={
            <ArrivalNote
              departure={aboard}
              route={route}
              destination={destination}
              showQuay={!hasLanded(aboard, now)}
            />
          }
        />
        {/* The plan assumes you made it; these are for when you did not. */}
        <p className="drive">Tok du en annen? Velg den her.</p>
        <DepartureList
          departures={departures
            .filter((d) => departureId(d) !== departureId(aboard))
            .slice(0, LIST_ROWS)}
          isLoading={query.isLoading}
          now={now}
          onSelect={onPick}
        />
      </section>
    );
  }

  // No first ferry to plan from yet: show the plain timetable instead.
  if (!connection) {
    return (
      <section className="card">
        {head}
        {hasFailed ? (
          <LoadError query={query} />
        ) : (
          <DepartureList
            departures={departures.slice(0, LIST_ROWS)}
            isLoading={query.isLoading}
            now={now}
          />
        )}
      </section>
    );
  }

  const { second, atSecondQuayMs, marginMs } = connection;
  const quayTime = formatOsloTime(atSecondQuayMs);
  const options = connectionOptions(atSecondQuayMs, departures).slice(0, LIST_ROWS);
  const verdict = marginMs === null ? null : connectionVerdict(marginMs);

  return (
    <section className="card">
      {head}
      {second && marginMs !== null && verdict ? (
        <div className={`hero ${verdict}`}>
          <div className="hero-figure">
            <span className="hero-num tabular">{second.displayTime}</span>
            <span className="hero-unit">{VERDICT_LABEL[verdict]}</span>
          </div>
          <div className="hero-sub">
            <span className="hero-note">
              <ArrivalNote departure={second} route={route} destination={destination} />
            </span>
            {pickedId && (
              <button
                type="button"
                className="pill-button"
                onClick={() => onPick(null)}
              >
                Bruk forslag
              </button>
            )}
          </div>
        </div>
      ) : hasFailed ? (
        <LoadError query={query} />
      ) : (
        <div className="hero">
          <div className="hero-sub">
            {query.isLoading ? "Henter avganger…" : `Ingen kjente avganger etter ${quayTime}`}
          </div>
        </div>
      )}
      <DriveTime minutes={driveMinutes} quayTime={quayTime} onChange={onDriveChange} />
      {options.length > 0 && (
        <ol className="rows">
          {options.map((option) => {
            const id = departureId(option.departure);
            return (
              <OptionRow key={id} option={option} isPicked={id === pickedId} onPick={onPick} />
            );
          })}
        </ol>
      )}
    </section>
  );
}
