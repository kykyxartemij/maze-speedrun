'use client';

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { STAGE_PX } from '@/lib/constants';

const STAGE_STYLE: CSSProperties = { width: STAGE_PX.width, height: STAGE_PX.height };
const INNER_STYLE: CSSProperties = { width: STAGE_PX.width, transformOrigin: 'top left' };
const PAGE_MARGIN_PX = 24;
const MAX_SCALE = 2;
// Share of the window the frame may fill; full fit felt cramped.
const FIT_SHARE = 0.9;

/** Scale that fits the frame's natural size into the window, both ways. */
function useFitScale(ref: React.RefObject<HTMLDivElement | null>) {
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const height = el.offsetHeight;
      const scale = Math.min(
        ((window.innerWidth - PAGE_MARGIN_PX * 2) / STAGE_PX.width) * FIT_SHARE,
        ((window.innerHeight - PAGE_MARGIN_PX * 2) / height) * FIT_SHARE,
        MAX_SCALE
      );
      setFit({ scale, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [ref]);

  return fit;
}

/** Page column every play screen shares: same layout on every level, scaled to fill the window. */
export function GameFrame({ children }: { children: ReactNode }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const { scale, height } = useFitScale(innerRef);
  const outerStyle = useMemo<CSSProperties>(
    () => ({ width: STAGE_PX.width * scale, height: height * scale }),
    [scale, height]
  );
  const innerStyle = useMemo<CSSProperties>(
    () => ({ ...INNER_STYLE, transform: `scale(${scale})` }),
    [scale]
  );

  return (
    <main className="flex min-h-screen items-center justify-center">
      <div style={outerStyle}>
        <div ref={innerRef} style={innerStyle} className="flex flex-col gap-4">
          {children}
        </div>
      </div>
    </main>
  );
}

/** Fixed box the maze centers in; overlays cover the whole box. */
export function GameStage({ children }: { children: ReactNode }) {
  return (
    <div
      style={STAGE_STYLE}
      className="relative flex items-center justify-center overflow-hidden rounded-lg bg-(--surface)"
    >
      {children}
    </div>
  );
}
