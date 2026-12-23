const OSLO_LOCALE = "nb-NO";
const OSLO_TIMEZONE = "Europe/Oslo";

export function formatOsloTime(input: string | number | Date): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }

  return new Intl.DateTimeFormat(OSLO_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: OSLO_TIMEZONE,
  }).format(date);
}

/** Whole minutes left, rounded down like the big countdown so the two agree. */
export function minutesUntilDeparture(
  departureIso: string,
  now: Date = new Date(),
): number {
  const departureDate = new Date(departureIso);
  if (Number.isNaN(departureDate.getTime())) {
    return 0;
  }

  return Math.max(0, Math.floor((departureDate.getTime() - now.getTime()) / 60000));
}

export function formatRelativeLabel(minutesUntil: number): string {
  if (minutesUntil <= 0) {
    return "nå";
  }

  if (minutesUntil >= 60) {
    const hours = Math.floor(minutesUntil / 60);
    const mins = minutesUntil % 60;
    return `${hours}t ${String(mins).padStart(2, "0")}m`;
  }

  return `${minutesUntil} min`;
}
