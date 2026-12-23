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

/** One wave is 19 wide; the water drifts by exactly that, so the loop has no seam. */
const WAVES = `M 0 3 ${"q 4.75 -2.5 9.5 0 t 9.5 0 ".repeat(8)}`;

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
      <span className="ferry-water">
        <svg width="152" height="10" viewBox="0 0 152 10">
          {/* Filled below the surface, so the hull sits in the water. */}
          <path d={`${WAVES} V 10 H 0 Z`} fill="var(--bg)" />
          <path d={WAVES} fill="none" stroke="var(--water)" strokeWidth="1.25" />
        </svg>
      </span>
    </span>
  );
}

/** Where the ferry is on its crossing right now, from departure to arrival. */
export function CrossingTrack({
  fromLabel,
  toLabel,
  progress,
}: {
  fromLabel: string;
  toLabel: string;
  /** 0 at the departure quay, 1 at the arrival quay. */
  progress: number;
}): JSX.Element {
  const pct = Math.max(0, Math.min(1, progress)) * 100;
  return (
    <div className="crossing" aria-label={`${Math.round(pct)} % av overfarten`}>
      <div className="crossing-track">
        <div className="crossing-done" style={{ width: `${pct}%` }} />
        <svg
          className="crossing-ferry ferry-bob"
          style={{ left: `calc((100% - 60px) * ${pct / 100})` }}
          width="60"
          height="22"
          viewBox="0 -4 90 34"
          aria-hidden="true"
        >
          <FerryShape />
        </svg>
      </div>
      <div className="crossing-quays">
        <span>{fromLabel}</span>
        <span>{toLabel}</span>
      </div>
    </div>
  );
}
