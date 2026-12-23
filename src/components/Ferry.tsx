import type { JSX } from "react";

/**
 * The ferry, 90 wide, from its funnel at y=-3 down to the keel at y=26. Alike
 * at both ends, as the ferries on these crossings are: they never turn around.
 */
function FerryShape(): JSX.Element {
  return (
    <>
      <path d="M 0 17 L 7 26 L 83 26 L 90 17 Z" fill="var(--ink-3)" />
      <rect x="9" y="10" width="72" height="7" fill="var(--ink)" />
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} x={13.75 + i * 6.5} y="12" width="4" height="3" fill="var(--bg)" />
      ))}
      <rect x="22" y="4" width="46" height="6" fill="var(--ink-2)" />
      <rect x="42" y="-3" width="6" height="7" fill="var(--blue)" />
    </>
  );
}

const WAVE_WIDTH = 19;

/** Drifts by exactly one wave, so the loop has no seam. */
function Water({ waves }: { waves: number }): JSX.Element {
  const width = waves * WAVE_WIDTH;
  const surface = `M 0 3 ${"q 4.75 -2.5 9.5 0 t 9.5 0 ".repeat(waves)}`;
  return (
    <svg className="ferry-water" width={width} height="10" viewBox={`0 0 ${width} 10`}>
      {/* Filled below the surface, so the hull sits in the water. */}
      <path d={`${surface} V 10 H 0 Z`} fill="var(--water-bed)" />
      <path d={surface} fill="none" stroke="var(--water)" strokeWidth="1.25" />
    </svg>
  );
}

/**
 * The brand mark: a small ferry shuttling across a fjord, stern wave behind
 * it. The moving parts are HTML boxes with only transform and opacity
 * animated, so the compositor can run them without repainting.
 */
export function FerryMark(): JSX.Element {
  return (
    <span className="ferry-mark" aria-hidden="true">
      <span className="ferry-mark-sail">
        <span className="ferry-wake ferry-wake-out" />
        <span className="ferry-wake ferry-wake-back" />
        <svg className="ferry-bob" width="45" height="16" viewBox="0 -5 90 32">
          <FerryShape />
        </svg>
      </span>
      <Water waves={8} />
    </span>
  );
}

/** Enough for the widest card; the rest is cut off. */
const CROSSING_WAVES = 40;

/** Where the ferry is on its crossing right now: the brand mark's ferry and water, card wide. */
export function CrossingTrack({
  progress,
}: {
  /** 0 at the departure quay, 1 at the arrival quay. */
  progress: number;
}): JSX.Element {
  const done = Math.max(0, Math.min(1, progress));
  // The ferry is 60 wide and stays inside the card; the sailed part ends under its middle.
  const left = `calc((100% - 60px) * ${done})`;
  return (
    <div className="crossing" role="img" aria-label={`${Math.round(done * 100)} % av overfarten`}>
      <div className="crossing-ferry" style={{ left }}>
        {done < 1 && <span className="ferry-wake crossing-wake" />}
        <svg className="ferry-bob" width="60" height="21" viewBox="0 -5 90 32">
          <FerryShape />
        </svg>
      </div>
      <div className="crossing-water">
        <Water waves={CROSSING_WAVES} />
      </div>
      <div className="crossing-water crossing-done" style={{ width: `calc(${left} + 30px)` }}>
        <Water waves={CROSSING_WAVES} />
      </div>
    </div>
  );
}
