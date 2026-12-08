'use client';

import { useState } from 'react';
import { useGetDepthHash } from '@/hooks/seedHash.hooks';
import { useEndlessLevel } from '@/hooks/useEndlessLevel';
import { formatTime } from '@/lib/formatTime';
import { setSeedHash } from '@/lib/seedHash';
import { GameFrame, GameStage } from './GameFrame';
import LevelScreen from './LevelScreen';
import MenuButton from './MenuButton';

type Props = {
  seed: number;
  onBack: () => void;
};

export default function EndlessScreen({ seed, onBack }: Props) {
  const depth = useGetDepthHash();
  const [totalMs, setTotalMs] = useState(0);
  const level = useEndlessLevel(seed, depth);

  const addWin = (ms: number) => {
    setTotalMs((t) => t + ms);
    return false;
  };

  return (
    <GameFrame>
      <div className="flex items-center justify-between gap-6 text-sm tabular-nums text-(--text-muted)">
        <MenuButton onClick={onBack} />
        <span>
          Endless · seed {seed} · level {depth}
        </span>
        <span>Total {formatTime(totalMs)}</span>
      </div>
      {level ? (
        <LevelScreen
          key={depth}
          level={level}
          best={undefined}
          onWin={addWin}
          onNext={() => setSeedHash(seed, depth + 1)}
          onBack={onBack}
        />
      ) : (
        <GameStage>
          <p className="text-(--text-muted)">Building level {depth}…</p>
        </GameStage>
      )}
    </GameFrame>
  );
}
