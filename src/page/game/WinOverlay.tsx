import ArtBlurOverlay from '@/components/ui/ArtBlurOverlay';
import ArtButton from '@/components/ui/ArtButton';
import { formatTime } from '@/lib/formatTime';

type Props = {
  timeMs: number;
  isNewBest: boolean;
  onNext: (() => void) | null;
  onMenu: () => void;
  /** offers Endless*/
  onFinish?: () => void;
};

export default function WinOverlay({ timeMs, isNewBest, onNext, onMenu, onFinish }: Props) {
  if (!onNext && onFinish) {
    return (
      <ArtBlurOverlay color="success">
        <h2 className="text-3xl font-bold">All levels done!</h2>
        <p className="text-2xl tabular-nums text-(--art-accent)">{formatTime(timeMs)}</p>
        <p className="text-lg">Wanna try Endless?</p>
        <div className="flex gap-3">
          <ArtButton variant="default" color="success" size="lg" autoFocus onClick={onFinish}>
            Endless
          </ArtButton>
          <ArtButton size="lg" onClick={onMenu}>
            Menu
          </ArtButton>
        </div>
      </ArtBlurOverlay>
    );
  }
  return (
    <ArtBlurOverlay color="success">
      <h2 className="text-3xl font-bold">{isNewBest ? 'New best!' : 'Congrats!'}</h2>
      <p className="text-2xl tabular-nums text-(--art-accent)">{formatTime(timeMs)}</p>
      {onNext ? (
        <ArtButton variant="default" color="success" size="lg" autoFocus onClick={onNext}>
          Next level
        </ArtButton>
      ) : (
        <ArtButton variant="default" color="success" size="lg" autoFocus onClick={onMenu}>
          Menu
        </ArtButton>
      )}
    </ArtBlurOverlay>
  );
}
