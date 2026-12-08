'use client';

import { useGetBestTimes } from '@/hooks/bestTimes.hooks';
import { recordBestTime } from '@/lib/bestTimes';
import { getNextPlayableSlot } from '@/lib/levels';
import type { LevelDef } from '@/models/game.models';
import { GameFrame } from './GameFrame';
import LevelNav from './LevelNav';
import LevelScreen from './LevelScreen';
import MenuButton from './MenuButton';

type Props = {
  slotNumber: number;
  level: LevelDef;
  onSelect: (slotNumber: number) => void;
  onBack: () => void;
  onEndless: () => void;
};

export default function CampaignScreen({ slotNumber, level, onSelect, onBack, onEndless }: Props) {
  const best = useGetBestTimes()[level.id];
  const next = getNextPlayableSlot(slotNumber);

  return (
    <GameFrame>
      <div className="flex items-start gap-4">
        <MenuButton onClick={onBack} />
        <LevelNav current={slotNumber} onSelect={onSelect} />
      </div>
      <LevelScreen
        key={level.id}
        level={level}
        best={best}
        onWin={(ms) => !level.tutorial && recordBestTime(level.id, ms)}
        onNext={next ? () => onSelect(next.number) : null}
        onBack={onBack}
        onFinish={next ? undefined : onEndless}
      />
    </GameFrame>
  );
}
