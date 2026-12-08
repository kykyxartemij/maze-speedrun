'use client';

import { useEffect, useRef } from 'react';
import { formatTime } from '@/lib/formatTime';

type Props = {
  startedAt: number | null;
  finishedAt: number | null;
};

/** Live run timer. Writes the DOM per frame instead of setState: no 60/s re-renders. */
export default function RunTimer({ startedAt, finishedAt }: Props) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (startedAt === null || finishedAt !== null) {
      el.textContent = formatTime(startedAt === null ? 0 : finishedAt! - startedAt);
      return;
    }
    let frame = 0;
    const tick = () => {
      el.textContent = formatTime(performance.now() - startedAt);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [startedAt, finishedAt]);

  return <span ref={ref} />;
}
