'use client';

import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import { normalize } from '@/lib/physics';
import type { Direction, Vec } from '@/models/game.models';

const DIRECTION_BY_KEY: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

type GameKeyHandlers = {
  onRestart: () => void;
  onBack: () => void;
  onConfirm: () => void;
  /** Ctrl+Enter */
  onSkip: () => void;
};

export function useGameKeys(handlers: GameKeyHandlers) {
  const heldRef = useRef(new Set<Direction>());

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const dir = DIRECTION_BY_KEY[e.code];
    if (dir) heldRef.current.add(dir);
    else if (e.code === 'KeyR' && !e.repeat) handlers.onRestart();
    else if (e.code === 'Escape') handlers.onBack();
    else if (e.code === 'Enter' && e.ctrlKey && !e.repeat) handlers.onSkip();
    else if (e.code === 'Enter' && !e.repeat) handlers.onConfirm();
    else return;
    // Arrows would scroll the itch.io page
    e.preventDefault();
  });

  useEffect(() => {
    const held = heldRef.current;
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = DIRECTION_BY_KEY[e.code];
      if (dir) held.delete(dir);
    };
    // without this the player keeps walking.
    const onBlur = () => held.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const getMoveInput = useCallback((): Vec => {
    const held = heldRef.current;
    return normalize({
      x: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
      y: (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
    });
  }, []);

  return { getMoveInput };
}
