import { useCallback, useState } from "react";
import { DRIVE_BETWEEN_SAMBAND_MINUTES } from "@/config/routes";
import { readStorage, writeStorage } from "@/lib/storage";

export const DRIVE_STEP_MINUTES = 5;
export const MIN_DRIVE_MINUTES = 80;
export const MAX_DRIVE_MINUTES = 180;

const STORAGE_KEY = "ferjetider:driveMinutes";

function clamp(minutes: number): number {
  return Math.max(MIN_DRIVE_MINUTES, Math.min(MAX_DRIVE_MINUTES, minutes));
}

function load(): number {
  const stored = Number.parseInt(readStorage(STORAGE_KEY) ?? "", 10);
  return Number.isNaN(stored) ? DRIVE_BETWEEN_SAMBAND_MINUTES : clamp(stored);
}

/** The drive between the two sambands, as this driver has set it. */
export function useDriveMinutes() {
  const [driveMinutes, setDriveMinutes] = useState(load);

  const changeDriveMinutes = useCallback((minutes: number) => {
    const next = clamp(minutes);
    setDriveMinutes(next);
    writeStorage(STORAGE_KEY, String(next));
    return next;
  }, []);

  return { driveMinutes, changeDriveMinutes };
}
