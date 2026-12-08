// Endless run lives in the URL hash (#647424/13 = seed/level): itch.io serves one index.html in an iframe, so paths can't carry it.

const SEED_PATTERN = /^#(\d{1,9})(?:\/(\d{1,4}))?$/;

function matchHash() {
  return typeof window === 'undefined' ? null : SEED_PATTERN.exec(window.location.hash);
}

/** Seed from the URL hash, or null when there is none (menu, campaign, prerender). */
export function getSeedHash(): number | null {
  const match = matchHash();
  return match ? Number(match[1]) : null;
}

/** Endless level from the URL hash; 1 when the hash has only a seed. */
export function getDepthHash(): number {
  const depth = Number(matchHash()?.[2] ?? 1);
  return Math.max(depth, 1);
}

export function subscribeSeedHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** Writes seed and level (or clears them) without a history entry, then tells subscribers. */
export function setSeedHash(seed: number | null, depth = 1) {
  const { pathname, search } = window.location;
  window.history.replaceState(
    null,
    '',
    seed === null ? `${pathname}${search}` : `#${seed}/${depth}`
  );
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
