import ArtBlurOverlay from '@/components/ui/ArtBlurOverlay';
import ArtButton from '@/components/ui/ArtButton';

type Props = {
  onRestart: () => void;
};

export default function DeathOverlay({ onRestart }: Props) {
  return (
    <ArtBlurOverlay color="danger">
      <h2 className="text-3xl font-bold text-(--art-accent)">You didn&apos;t make it</h2>
      <ArtButton variant="default" color="danger" size="lg" autoFocus onClick={onRestart}>
        Restart
      </ArtButton>
    </ArtBlurOverlay>
  );
}
