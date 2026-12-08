'use client';

import { useEffect, useRef, useState } from 'react';
import type { LevelDef } from '@/models/game.models';
import type { EndlessRequest, EndlessResponse } from '@/workers/endless.worker';

/** Endless level for seed + depth (null while generating); the next depth is prepared in the background. */
export function useEndlessLevel(seed: number, depth: number): LevelDef | null {
  const workerRef = useRef<Worker | null>(null);
  const requested = useRef(new Set<number>());
  const [levels, setLevels] = useState<Record<number, LevelDef>>({});

  useEffect(() => {
    const worker = new Worker(new URL('../workers/endless.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.addEventListener('message', (e: MessageEvent<EndlessResponse>) => {
      if (e.data.seed === seed) setLevels((prev) => ({ ...prev, [e.data.depth]: e.data.level }));
    });
    workerRef.current = worker;
    const pending = requested.current;
    return () => {
      worker.terminate();
      workerRef.current = null;
      pending.clear();
    };
  }, [seed]);

  useEffect(() => {
    for (const d of [depth, depth + 1]) {
      if (requested.current.has(d)) continue;
      requested.current.add(d);
      const request: EndlessRequest = { seed, depth: d };
      workerRef.current?.postMessage(request);
    }
  }, [seed, depth]);

  return levels[depth] ?? null;
}
