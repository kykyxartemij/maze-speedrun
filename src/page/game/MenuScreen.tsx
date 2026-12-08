import ArtButton from '@/components/ui/ArtButton';
import { GAME_TITLE } from '@/lib/constants';
import MenuBackdrop from './MenuBackdrop';

type Props = {
  onPlay: () => void;
  onEndless: () => void;
};

export default function MenuScreen({ onPlay, onEndless }: Props) {
  return (
    <section className="flex min-h-screen flex-col items-center justify-center gap-6">
      <MenuBackdrop />
      <h1 className="relative text-4xl font-bold">{GAME_TITLE}</h1>
      <div className="relative flex w-56 flex-col gap-3">
        <ArtButton
          variant="default"
          color="primary"
          size="lg"
          className="justify-center"
          onClick={onPlay}
        >
          Play
        </ArtButton>
        <ArtButton size="lg" className="justify-center" onClick={onEndless}>
          Endless
        </ArtButton>
      </div>
    </section>
  );
}
