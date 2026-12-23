import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TripView } from "../src/components/TripView";
import { TRAVEL_DIRECTION_MAP } from "../src/config/routes";
import { buildCacheKey, saveDeparturesToCache } from "../src/lib/storage";
import type { Departure } from "../src/types/departures";
import { MIN, NOW, freezeClock, okResponse, payload, sailing } from "./helpers";

const MOT_BERGEN = TRAVEL_DIRECTION_MAP.mot_bergen;
const CHOSEN_KEY = "ferjetider:chosen:mot_bergen";

/** First leg Mortavika→Arsvågen (28 min), then 100 min drive, then Sandvikvåg→Halhjem. */
function serve(first: Departure[], second: Departure[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const direction = new URL(url, "http://x").searchParams.get("direction");
      return direction === "mortavika_to_arsvagen"
        ? okResponse(payload("arsvagen_mortavika", "mortavika_to_arsvagen", first))
        : okResponse(payload("halhjem_sandvikvag", "sandvikvag_to_halhjem", second));
    }),
  );
}

function renderTrip(now: Date = NOW) {
  return render(<TripView travelDirection={MOT_BERGEN} now={now} />);
}

describe("TripView", () => {
  beforeEach(() => {
    window.localStorage.clear();
    freezeClock();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("plans from the next ferry to the first second ferry with boarding margin", async () => {
    // Lands at 38, reaches Sandvikvåg at 138. 140 leaves too little margin.
    serve(
      [sailing(10, { label: "10:10" }), sailing(25, { label: "10:25" })],
      [
        sailing(140, { crossing: 45, label: "12:20" }),
        sailing(150, { crossing: 45, label: "12:30" }),
        sailing(180, { crossing: 45, label: "13:00" }),
      ],
    );

    renderTrip();

    expect(await screen.findByText("du rekker", { selector: ".hero-unit" })).toBeInTheDocument();
    expect(screen.getByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.getByText("12 min margin")).toBeInTheDocument();
    // Lands at 195, 14:15 in Oslo, then 25 minutes to Bergen.
    expect(screen.queryByText(/^Halhjem ca/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Bergen ca/)).toHaveTextContent("Bergen ca. 14:40");
  });

  it("counts down to the next ferry, not one that just left unpicked", async () => {
    serve([sailing(-0.5, { label: "09:59" }), sailing(12, { label: "10:12" })], []);

    renderTrip();

    expect(await screen.findByText("12", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.queryByText("Fremme")).not.toBeInTheDocument();
    expect(screen.queryByText("min igjen")).not.toBeInTheDocument();
  });

  it("flags stored data only once fetching has failed", async () => {
    saveDeparturesToCache(
      buildCacheKey("arsvagen_mortavika", "mortavika_to_arsvagen"),
      payload("arsvagen_mortavika", "mortavika_to_arsvagen", [sailing(10)]),
    );
    let fail: (reason: Error) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; })),
    );

    renderTrip();
    expect(screen.queryByText(/^Lagret/)).not.toBeInTheDocument();

    // Both legs share the stub, so fail every pending request via a refetch.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    fail(new TypeError("offline"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByText("Lagret 11:00")).toBeInTheDocument();
  });

  it("re-plans from a tapped later ferry and can reset", async () => {
    serve(
      [sailing(10, { label: "10:10" }), sailing(40, { label: "10:40" })],
      [
        sailing(150, { crossing: 45, label: "12:30" }),
        sailing(200, { crossing: 45, label: "13:20" }),
      ],
    );

    renderTrip();
    fireEvent.click(await screen.findByRole("button", { name: /10:40/ }));

    // Lands at 68, at the quay at 168: the 12:30 is gone, the 13:20 is next.
    expect(await screen.findByText("13:20", { selector: ".hero-num" })).toBeInTheDocument();
    expect(window.localStorage.getItem(CHOSEN_KEY)).toContain(sailing(40).aimedDepartureTimeIso);

    fireEvent.click(screen.getByRole("button", { name: "Nullstill" }));
    expect(await screen.findByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();
  });

  it("offers the sailing before the suggested one, and plans from it when picked", async () => {
    // Lands at 38, reaches Sandvikvåg at 138.
    serve(
      [sailing(10, { label: "10:10" })],
      [
        sailing(100, { crossing: 45, label: "11:40" }),
        sailing(130, { crossing: 45, label: "12:10" }),
        sailing(150, { crossing: 45, label: "12:30" }),
      ],
    );

    const { unmount } = renderTrip();

    const early = await screen.findByRole("button", { name: /12:10/ });
    expect(early).toHaveTextContent("usikkert");
    expect(early).toHaveTextContent("8 min for sent");
    // Far too early to be worth offering.
    expect(screen.queryByText("11:40")).not.toBeInTheDocument();

    fireEvent.click(early);
    expect(screen.getByText("12:10", { selector: ".hero-num" })).toBeInTheDocument();

    // A reload in the car keeps the pick.
    unmount();
    renderTrip();
    expect(await screen.findByText("12:10", { selector: ".hero-num" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bruk forslag" }));
    expect(screen.getByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();
  });

  it("falls back to the suggestion when the picked second ferry is cancelled", async () => {
    const picked = sailing(170, { crossing: 45, label: "12:50" });
    window.localStorage.setItem(
      "ferjetider:chosenSecond:mot_bergen",
      JSON.stringify({ departure: picked, expiresAtMs: NOW.getTime() + 300 * MIN }),
    );
    serve(
      [sailing(10, { label: "10:10" })],
      [sailing(150, { crossing: 45, label: "12:30" }), { ...picked, cancelled: true }],
    );

    renderTrip();

    expect(await screen.findByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bruk forslag" })).not.toBeInTheDocument();
  });

  it("re-plans from the driver's own driving time and remembers it", async () => {
    serve(
      [sailing(10, { label: "10:10" })],
      [
        sailing(135, { crossing: 45, label: "12:15" }),
        sailing(150, { crossing: 45, label: "12:30" }),
      ],
    );

    renderTrip();
    expect(await screen.findByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();

    // 90 minutes instead of 100: at the quay at 128, in time for the 12:15.
    const shorter = screen.getByRole("button", { name: "5 min kortere kjøretid" });
    fireEvent.click(shorter);
    fireEvent.click(shorter);
    expect(screen.getByText("12:15", { selector: ".hero-num" })).toBeInTheDocument();
    expect(window.localStorage.getItem("ferjetider:driveMinutes")).toBe("90");
  });

  it("keeps the picked first ferry to the end of the trip", async () => {
    // At the quay at 168, with a long wait for the next sailing.
    serve([sailing(40, { label: "10:40" })], [sailing(240, { crossing: 45, label: "14:00" })]);

    renderTrip();
    fireEvent.click(await screen.findByRole("button", { name: /10:40/ }));

    const stored = JSON.parse(window.localStorage.getItem(CHOSEN_KEY) ?? "{}");
    // Lands at 285, then 25 minutes to Bergen.
    expect(stored.expiresAtMs).toBe(NOW.getTime() + 310 * MIN);
  });

  describe("on the second ferry", () => {
    const suggested = sailing(150, { crossing: 45, label: "12:30" });
    const later = sailing(170, { crossing: 45, label: "12:50" });

    /** Picks the 10:10, leaves the page, and opens it again `minutes` later. */
    async function reopenAfter(minutes: number) {
      serve([sailing(10, { label: "10:10" })], [suggested, later]);
      const { unmount } = renderTrip();
      fireEvent.click(await screen.findByRole("button", { name: /10:10/ }));
      unmount();

      const then = new Date(NOW.getTime() + minutes * MIN);
      vi.setSystemTime(then);
      // The feed has dropped the ferry that sailed.
      serve([], [later]);
      return renderTrip(then);
    }

    it("counts down to landing and keeps the arrival in the city", async () => {
      await reopenAfter(160);

      expect(await screen.findByText("35", { selector: ".hero-num" })).toBeInTheDocument();
      expect(screen.getByText(/^Bergen ca/)).toHaveTextContent("Bergen ca. 14:40");
      expect(screen.getByText(/^Halhjem ca/)).toHaveTextContent("Halhjem ca. 14:15");
      expect(screen.queryByText(/fremme ca/)).not.toBeInTheDocument();
      expect(screen.getByText("Fremme")).toBeInTheDocument();
    });

    it("drops the landing time once ashore, but not the arrival in the city", async () => {
      await reopenAfter(200);

      expect(await screen.findByText(/^Bergen ca/)).toHaveTextContent("Bergen ca. 14:40");
      expect(screen.queryByText(/^Halhjem ca/)).not.toBeInTheDocument();
    });

    it("moves on to another ferry when the driver missed it", async () => {
      await reopenAfter(160);

      fireEvent.click(await screen.findByRole("button", { name: /12:50/ }));
      expect(screen.getByText("12:50", { selector: ".hero-num" })).toBeInTheDocument();
      expect(screen.getByText(/^Bergen ca/)).toHaveTextContent("Bergen ca. 15:00");
    });

    it("lets the trip go once you should be there", async () => {
      await reopenAfter(221);

      await waitFor(() => expect(screen.getByText("Ingen planlagte avganger")).toBeInTheDocument());
      expect(screen.queryByText(/^Bergen ca/)).not.toBeInTheDocument();
    });
  });

  it("drops a chosen ferry that has since been cancelled", async () => {
    const chosen = sailing(40, { label: "10:40" });
    window.localStorage.setItem(
      CHOSEN_KEY,
      JSON.stringify({ departure: chosen, expiresAtMs: NOW.getTime() + 300 * MIN }),
    );
    serve(
      [sailing(10, { label: "10:10" }), { ...chosen, cancelled: true }],
      [sailing(150, { crossing: 45, label: "12:30" }), sailing(200, { crossing: 45, label: "13:20" })],
    );

    renderTrip();

    expect(await screen.findByText("12:30", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nullstill" })).not.toBeInTheDocument();
  });

  it("keeps planning from a chosen ferry that has left the feed", async () => {
    // Sailed 20 minutes ago and is still crossing; the feed no longer lists it.
    const chosen = sailing(-20, { label: "09:40" });
    window.localStorage.setItem(
      CHOSEN_KEY,
      JSON.stringify({ departure: chosen, expiresAtMs: NOW.getTime() + 300 * MIN }),
    );
    serve(
      [sailing(10, { label: "10:10" })],
      // Lands at 8, at the quay at 108.
      [sailing(120, { crossing: 45, label: "12:00" }), sailing(150, { crossing: 45, label: "12:30" })],
    );

    renderTrip();

    expect(await screen.findByText("min igjen")).toBeInTheDocument();
    expect(screen.getByText("8", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.getByText("12:00", { selector: ".hero-num" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nullstill" })).toBeInTheDocument();
  });

  it("says so once the chosen ferry has landed, before the second one sails", async () => {
    const chosen = sailing(-40, { label: "09:20" });
    window.localStorage.setItem(
      CHOSEN_KEY,
      JSON.stringify({ departure: chosen, expiresAtMs: NOW.getTime() + 300 * MIN }),
    );
    serve([sailing(10, { label: "10:10" })], [sailing(120, { crossing: 45, label: "12:00" })]);

    renderTrip();

    expect(await screen.findByText("Fremme")).toBeInTheDocument();
    expect(screen.queryByText("min igjen")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "100 % av overfarten" })).toBeInTheDocument();
  });

  it("says so when no known second ferry leaves late enough", async () => {
    serve([sailing(10, { label: "10:10" })], [sailing(60, { crossing: 45, label: "11:00" })]);

    renderTrip();

    await waitFor(() =>
      expect(screen.getByText(/Ingen kjente avganger etter/)).toBeInTheDocument(),
    );
  });
});
