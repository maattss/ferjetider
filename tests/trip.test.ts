import { describe, expect, it } from "vitest";
import { connectionOptions, nextSailing, planConnection, stillOnTheWay } from "../src/lib/trip";
import type { Departure } from "../src/types/departures";

const MIN = 60_000;
const DRIVE_MS = 90 * MIN;

function departure(depart: string, arrive: string, cancelled = false): Departure {
  const day = "2026-02-22T";
  return {
    departureTimeIso: `${day}${depart}:00.000Z`,
    aimedDepartureTimeIso: `${day}${depart}:00.000Z`,
    arrivalTimeIso: `${day}${arrive}:00.000Z`,
    delayMinutes: 0,
    cancelled,
    displayTime: depart,
    minutesUntil: 0,
    destination: "X",
    quay: "1",
    realtime: true,
  };
}

describe("planConnection", () => {
  // 10:00 Mortavika, lands 10:28, at Sandvikvåg 11:58.
  const first = departure("10:00", "10:28");

  it("picks the first sailing with boarding margin", () => {
    const plan = planConnection(
      first,
      [departure("11:45", "12:30"), departure("12:01", "12:46"), departure("12:15", "13:00")],
      DRIVE_MS,
    );
    // 12:01 leaves only 3 minutes after arriving: too tight to count.
    expect(plan?.second?.displayTime).toBe("12:15");
    expect(plan?.marginMs).toBe(17 * MIN);
  });

  it("skips cancelled sailings", () => {
    const plan = planConnection(
      first,
      [departure("12:15", "13:00", true), departure("12:55", "13:40")],
      DRIVE_MS,
    );
    expect(plan?.second?.displayTime).toBe("12:55");
  });

  it("reports when nothing known leaves late enough", () => {
    const plan = planConnection(first, [departure("11:25", "12:10")], DRIVE_MS);
    expect(plan?.second).toBeNull();
    expect(plan?.marginMs).toBeNull();
  });
});

describe("connectionOptions", () => {
  const atQuay = new Date("2026-02-22T12:00:00.000Z").getTime();

  it("grades sailings around the arrival and drops the hopeless ones", () => {
    const options = connectionOptions(atQuay, [
      departure("11:29", "12:14"),
      departure("11:30", "12:15"),
      departure("12:04", "12:49"),
      departure("12:05", "12:50"),
      departure("12:12", "12:57"),
    ]);
    expect(options.map((o) => [o.departure.displayTime, o.verdict])).toEqual([
      ["11:30", "maybe"],
      ["12:04", "maybe"],
      ["12:05", "tight"],
      ["12:12", "makes"],
    ]);
  });
});

describe("stillOnTheWay", () => {
  // Lands 10:28; at the second quay 11:58, boarding margin until 12:03.
  const sailed = departure("10:00", "10:28");

  it("keeps a sailing that left until you should be at the second quay", () => {
    expect(stillOnTheWay(sailed, new Date("2026-02-22T12:00:00.000Z"), DRIVE_MS)).toBe(true);
  });

  it("drops it once that is past", () => {
    expect(stillOnTheWay(sailed, new Date("2026-02-22T12:04:00.000Z"), DRIVE_MS)).toBe(false);
  });
});

describe("nextSailing", () => {
  it("skips cancelled departures", () => {
    expect(
      nextSailing(
        [departure("10:00", "10:28", true), departure("10:20", "10:48")],
        new Date("2026-02-22T09:50:00.000Z"),
      )?.displayTime,
    ).toBe("10:20");
  });

  it("skips a ferry that has just left", () => {
    expect(
      nextSailing(
        [departure("10:00", "10:28"), departure("10:20", "10:48")],
        new Date("2026-02-22T10:00:30.000Z"),
      )?.displayTime,
    ).toBe("10:20");
  });
});
