import type { JSX } from "react";
import { useRef } from "react";
import type { TravelDirectionRoute } from "@/config/routes";
import type { UseDeparturesResult } from "@/hooks/useDepartures";
import { formatOsloTime } from "@/lib/time";
import type { ServiceAlert } from "@/types/departures";
import { AlertIcon, ArrowRightIcon } from "@/components/Icons";

/** Live data is the normal case, so only say something when it is not. */
function DataStatus({ query }: { query: UseDeparturesResult }): JSX.Element | null {
  // A cached copy also shows for a moment on every normal load; it is only
  // worth a warning once fetching live data has failed.
  if (query.error === null) {
    return null;
  }
  if (query.data !== null) {
    return (
      <span className="data-status warn tabular">
        Lagret {formatOsloTime(query.data.updatedAt)}
      </span>
    );
  }
  return query.isLoading ? null : <span className="data-status err">Ingen kontakt</span>;
}

export function CardHead({
  route,
  step,
  query,
}: {
  route: TravelDirectionRoute;
  /** Where this leg sits in the trip, e.g. "Første ferje". */
  step: string;
  query: UseDeparturesResult;
}): JSX.Element {
  const alerts = query.data?.alerts ?? [];
  return (
    <header className="card-head">
      <div className="card-title">
        <p className="card-step">
          {step}
          <DataStatus query={query} />
        </p>
        <h2 className="card-route">
          {/* Real spaces, so a narrow head can wrap after the arrow. */}
          {route.fromLabel}{" "}
          <span className="route-arrow">
            <ArrowRightIcon size={20} />
          </span>
          <span className="sr-only">til</span> {route.toLabel}
        </h2>
      </div>
      <div className="card-actions">
        <AlertInfo alerts={alerts} />
      </div>
    </header>
  );
}

/**
 * A small pill in the card head rather than a banner, so an alert never
 * pushes the departures down; the message opens in a dialog on tap.
 */
function AlertInfo({ alerts }: { alerts: ReadonlyArray<ServiceAlert | string> }): JSX.Element | null {
  const dialogRef = useRef<HTMLDialogElement>(null);
  if (alerts.length === 0) {
    return null;
  }
  const items = alerts.map((raw) => {
    const alert = typeof raw === "string" ? { summary: raw, description: null } : raw;
    // Entur's stock headline says nothing the dialog's title does not.
    return alert.description && alert.summary === "Trafikkmelding"
      ? { summary: null, description: alert.description }
      : alert;
  });

  return (
    <>
      <button
        type="button"
        className="pill-button info-pill"
        onClick={() => dialogRef.current?.showModal()}
      >
        <AlertIcon size={20} />
        <span className="info-label">Trafikkinfo</span>
        {items.length > 1 && <span className="tabular">{items.length}</span>}
      </button>
      <dialog
        ref={dialogRef}
        className="info-dialog"
        aria-label="Trafikkinfo"
        // A tap on the backdrop lands on the dialog element itself.
        onClick={(event) => event.target === event.currentTarget && dialogRef.current?.close()}
      >
        <h3>Trafikkinfo</h3>
        <ul>
          {items.map((alert) => (
            <li key={`${alert.summary ?? ""}-${alert.description ?? ""}`}>
              {alert.summary && <strong>{alert.summary}</strong>}
              {alert.description && <p>{alert.description}</p>}
            </li>
          ))}
        </ul>
        <form method="dialog">
          <button type="submit" className="pill-button">
            Lukk
          </button>
        </form>
      </dialog>
    </>
  );
}

export function LoadError({ query }: { query: UseDeparturesResult }): JSX.Element {
  return (
    <div className="load-error">
      <p>{query.error}</p>
      <button
        type="button"
        className="pill-button"
        onClick={() => void query.refetch()}
        disabled={query.isFetching}
      >
        {query.isFetching ? "Prøver…" : "Prøv igjen"}
      </button>
    </div>
  );
}
