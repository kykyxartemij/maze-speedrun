'use client';

import { useMemo, useRef, useState } from 'react';
import { playEventSound } from '@/audio/sfx';
import ArtButton from '@/components/ui/ArtButton';
import MazeCanvas from '@/components/MazeCanvas';
import RunTimer from '@/components/RunTimer';
import { useFrameLoop } from '@/hooks/useFrameLoop';
import { useGameKeys } from '@/hooks/useGameKeys';
import { formatTime } from '@/lib/formatTime';
import { parseLevel } from '@/lib/maze';
import { createRun, isRunOver, stepRun } from '@/lib/run';
import { getRunEvents } from '@/lib/runEvents';
import type { LevelDef, Run } from '@/models/game.models';
import ControlsHint from './ControlsHint';
import DeathOverlay from './DeathOverlay';
import { GameStage } from './GameFrame';
import WinOverlay from './WinOverlay';

type Props = {
  level: LevelDef;
  best: number | undefined;
  onWin: (timeMs: number) => boolean;
  onNext: (() => void) | null;
  /** Last level only */
  onFinish?: () => void;
  onBack: () => void;
};

export default function LevelScreen({ level, best, onWin, onNext, onBack, onFinish }: Props) {
  const maze = useMemo(() => parseLevel(level), [level]);
  const [run, setRun] = useState(() => createRun(maze, level));
  const runRef = useRef<Run>(run);
  const [isNewBest, setIsNewBest] = useState(false);

  const restart = () => {
    runRef.current = createRun(maze, level);
    setRun(runRef.current);
    setIsNewBest(false);
  };

  const skip = () => onNext?.();

  const { getMoveInput } = useGameKeys({
    onRestart: restart,
    onBack,
    onConfirm: () => {
      if (run.status === 'won') (onNext ?? onFinish ?? onBack)();
      if (run.status === 'dead') restart();
    },
    onSkip: skip,
  });

  useFrameLoop(!isRunOver(run), (dt, now) => {
    const prev = runRef.current;
    const stepped = stepRun(maze, level, prev, getMoveInput(), dt, now);
    runRef.current = stepped;
    getRunEvents(prev, stepped).forEach(playEventSound);
    if (stepped.status === prev.status) return;
    if (stepped.status === 'won') setIsNewBest(onWin(stepped.finishedAt! - stepped.startedAt!));
    setRun(stepped);
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="grid grid-cols-3 items-center tabular-nums">
        <span className="flex items-center gap-2">
          <span className="font-semibold">{level.name}</span>
          {onNext && (
            <ArtButton size="sm" variant="ghost" title="Skip level (Ctrl+Enter)" onClick={skip}>
              Skip
            </ArtButton>
          )}
        </span>
        <span className="text-center">
          <RunTimer startedAt={run.startedAt} finishedAt={run.finishedAt} />
        </span>
        <span className="text-right text-(--text-muted)">
          {best === undefined ? '-' : formatTime(best)}
        </span>
      </div>

      <GameStage>
        <MazeCanvas maze={maze} level={level} runRef={runRef} />
        {run.status === 'won' && (
          <WinOverlay
            timeMs={run.finishedAt! - run.startedAt!}
            isNewBest={isNewBest}
            onNext={onNext}
            onMenu={onBack}
            onFinish={onFinish}
          />
        )}
        {run.status === 'dead' && <DeathOverlay onRestart={restart} />}
      </GameStage>
      <ControlsHint />
    </section>
  );
}
