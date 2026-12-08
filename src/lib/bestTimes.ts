export type BestTimes = Readonly<Record<string, number>>;

const STORAGE_KEY = 'maze-speedrun.best-times';
const listeners = new Set<() => void>();
let cache: BestTimes | null = null;

export const EMPTY_BEST_TIMES: BestTimes = {};

export function getBestTimes(): BestTimes {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as BestTimes;
  } catch {
    cache = EMPTY_BEST_TIMES;
  }
  return cache;
}

export function subscribeBestTimes(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saves the time if it beats the stored best. Returns true on a new best. */
export function recordBestTime(levelId: string, ms: number): boolean {
  const all = getBestTimes();
  const prev = all[levelId];
  if (prev !== undefined && prev <= ms) return false;

  cache = { ...all, [levelId]: ms };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Storage blocked (private mode, some iframes): best still holds for this session.
  }
  listeners.forEach((l) => l());
  return true;
}
