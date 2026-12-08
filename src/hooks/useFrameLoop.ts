'use client';

import { useEffect, useEffectEvent } from 'react';
import { MAX_FRAME_DT } from '@/lib/constants';

/** Calls onFrame(dt seconds, now ms) every animation frame while active. */
export function useFrameLoop(active: boolean, onFrame: (dt: number, now: number) => void) {
  const frame = useEffectEvent(onFrame);

  useEffect(() => {
    if (!active) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame(Math.min((now - last) / 1000, MAX_FRAME_DT), now);
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);
}
