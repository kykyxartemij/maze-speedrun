import ArtButton from '@/components/ui/ArtButton';
import { LEVEL_SLOTS } from '@/lib/levels';

type Props = {
  current: number;
  onSelect: (slotNumber: number) => void;
};

export default function LevelNav({ current, onSelect }: Props) {
  return (
    <nav className="flex flex-wrap gap-2">
      {LEVEL_SLOTS.map(({ number, level }) => (
        <ArtButton
          key={number}
          size="sm"
          variant={number === current ? 'default' : 'outlined'}
          color={number === current ? 'primary' : undefined}
          disabled={!level}
          aria-current={number === current ? 'page' : undefined}
          onClick={() => onSelect(number)}
        >
          {number}. {level?.name ?? 'Soon'}
        </ArtButton>
      ))}
    </nav>
  );
}
