import ArtButton from '@/components/ui/ArtButton';

type Props = {
  onClick: () => void;
};

export default function MenuButton({ onClick }: Props) {
  return (
    <ArtButton size="sm" variant="outlined" title="Main menu (Esc)" onClick={onClick}>
      ← Menu
    </ArtButton>
  );
}
