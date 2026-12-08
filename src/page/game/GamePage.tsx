'use client';

import { useState } from 'react';
import { useGetSeedHash } from '@/hooks/seedHash.hooks';
import { createEndlessSeed } from '@/lib/endless';
import { setSeedHash } from '@/lib/seedHash';
import { LEVEL_SLOTS } from '@/lib/levels';
import CampaignScreen from './CampaignScreen';
import EndlessScreen from './EndlessScreen';
import MenuScreen from './MenuScreen';

// itch.io serves a single index.html.
export default function GamePage() {
  const [slotNumber, setSlotNumber] = useState<number | null>(null);
  const endlessSeed = useGetSeedHash();
  const toMenu = () => {
    setSlotNumber(null);
    setSeedHash(null);
  };
  const toEndless = () => setSeedHash(createEndlessSeed());

  if (endlessSeed !== null) {
    return <EndlessScreen key={endlessSeed} seed={endlessSeed} onBack={toMenu} />;
  }
  const slot = LEVEL_SLOTS.find((s) => s.number === slotNumber);
  if (!slot?.level) {
    return <MenuScreen onPlay={() => setSlotNumber(LEVEL_SLOTS[0].number)} onEndless={toEndless} />;
  }
  return (
    <CampaignScreen
      slotNumber={slot.number}
      level={slot.level}
      onSelect={setSlotNumber}
      onBack={toMenu}
      onEndless={toEndless}
    />
  );
}
